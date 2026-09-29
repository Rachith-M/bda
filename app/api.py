from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from app.config import HORIZONS, ROUTES, db_path
from app.benchmark import read_benchmark
from app.index import build_dashboard
from app.store import ObservationStore

app = FastAPI(title="Airfare Price Index API", version="0.1.0")
origins = os.getenv("AIRFARE_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET"], allow_headers=["*"])


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "observations": ObservationStore(db_path()).count()}


@app.get("/api/config")
def config() -> dict:
    return {"horizons": HORIZONS, "routes": ROUTES}


@app.get("/api/benchmark/mospi-airfare")
def mospi_airfare_benchmark() -> dict:
    try:
        return read_benchmark()
    except (OSError, ValueError, KeyError, TypeError, OverflowError) as exc:
        raise HTTPException(status_code=503, detail="MoSPI benchmark is unavailable") from exc


@app.get("/api/dashboard")
def dashboard(horizon: int = Query(7), route: str = Query("ALL"), airline: str = Query("ALL")) -> dict:
    try:
        observations = ObservationStore(db_path()).list_observations()
        return build_dashboard(observations, horizon=horizon, route=route, airline=airline)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/observations")
def observations(horizon: int = Query(7), route: str | None = None, limit: int = Query(100, ge=1, le=1000)) -> dict:
    if horizon not in HORIZONS:
        raise HTTPException(status_code=422, detail="unsupported booking horizon")
    configured = {f"{r['origin']}-{r['destination']}" for r in ROUTES}
    if route is not None and route not in configured:
        raise HTTPException(status_code=422, detail="unsupported route")
    records = ObservationStore(db_path()).list_observations(horizon=horizon, route=route, limit=limit)
    modes = {record.is_demo for record in records}
    mode = "empty" if not modes else "demo" if modes == {True} else "live" if modes == {False} else "mixed"
    return {"data_mode": mode, "items": [r.model_dump(mode="json", exclude={"raw_payload"}) for r in records]}
