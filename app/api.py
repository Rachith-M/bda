from __future__ import annotations

import os
from datetime import date
from decimal import Decimal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import HORIZONS, ROUTES, db_path
from app.benchmark import read_benchmark
from app.index import build_dashboard, index_sources
from app.store import ObservationStore
from app.domestic import catalog_config, known_route, search_domestic, export_csv
from app.search import search_config, search_quotes
from app.insights import build_insights
from app.query import QueryEngine, schema as query_schema

app = FastAPI(title="Airfare Price Index API", version="0.1.0")
origins = os.getenv("AIRFARE_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(GZipMiddleware, minimum_size=2048)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["*"])


_engine = QueryEngine()
_insights: dict = {}


def _store_version():
    stat = db_path().stat()
    return (str(db_path()), stat.st_mtime_ns, stat.st_size)


class QueryRequest(BaseModel):
    sql: str = Field(min_length=1, max_length=8000)
    engine: str = "auto"
    limit: int = Field(200, ge=1, le=1000)


@app.get("/api/insights")
def insights() -> dict:
    try:
        version = _store_version()
        if _insights.get("version") != version:
            _insights.update(version=version, value=build_insights(ObservationStore(db_path()).list_observations()))
        return _insights["value"]
    except (OSError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=503, detail="Insights are unavailable") from exc


@app.get("/api/query/schema")
def query_tables() -> dict:
    return query_schema()


@app.post("/api/query")
def query(request: QueryRequest) -> dict:
    try:
        _engine.load(_store_version(), lambda: ObservationStore(db_path()).list_observations())
        return _engine.run(request.sql, engine=request.engine, limit=request.limit)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # Spark analysis errors arrive as engine-specific types.
        raise HTTPException(status_code=422, detail=str(exc).splitlines()[0][:300] or "The query failed") from exc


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


@app.get("/api/domestic/config")
def domestic_config() -> dict:
    try:
        return catalog_config()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Domestic airport directory is unavailable") from exc


@app.get("/api/domestic/routes")
def domestic_routes(
    horizon: int = Query(7), q: str = Query("", max_length=120), origin: str = Query("", max_length=100),
    destination: str = Query("", max_length=100), max_fare: Decimal | None = Query(None, ge=0, allow_inf_nan=False),
    airline: str = Query("ALL", max_length=100), availability: str = Query("all"), sort: str = Query("route"),
    saved: str | None = Query(None, max_length=4000), offset: int = Query(0, ge=0), limit: int = Query(12, ge=1, le=100),
    snapshot: date | None = None, export: bool = False,
):
    try:
        result = search_domestic(ObservationStore(db_path()).list_observations(), horizon=horizon, query=q,
            origin=origin, destination=destination, max_fare=max_fare, airline=airline, availability=availability,
            sort=sort, saved=None if saved is None else [code for code in saved.split(",") if code],
            offset=offset, limit=limit, snapshot=snapshot)
        all_rows = result.pop("_all_rows")
        if export:
            return Response(export_csv(all_rows, horizon=horizon, mode=result["data_mode"], airline=airline),
                            media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="domestic-route-search.csv"'})
        return result
    except (OSError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Domestic airport directory is unavailable") from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/dashboard")
def dashboard(horizon: int = Query(7), route: str = Query("ALL"), airline: str = Query("ALL"),
              source: str = Query("PRIMARY", max_length=100)) -> dict:
    try:
        observations = ObservationStore(db_path()).list_observations()
        sources = index_sources(observations)
        if source == "PRIMARY":  # Demo and uncatalogued stores have no index source and keep one pooled view.
            source = sources[0] if sources else None
        elif source not in sources:
            raise ValueError("no fares from this index source")
        return {**build_dashboard(observations, horizon=horizon, route=route, airline=airline, source=source),
                "index_sources": sources}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/search/config")
def fare_search_config() -> dict:
    return search_config(ObservationStore(db_path()).list_observations())


@app.get("/api/search/quotes")
def fare_search(route: str = Query(..., max_length=7), horizon: int = 7,
                snapshot: date | None = None, source: str = Query("ALL", max_length=100),
                airline: str = Query("ALL", max_length=100)) -> dict:
    try:
        return search_quotes(ObservationStore(db_path()).list_observations(), route=route,
                             horizon=horizon, snapshot=snapshot, source=source, airline=airline)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/observations")
def observations(horizon: int = Query(7), route: str | None = None, limit: int = Query(100, ge=1, le=1000), observed_date: date | None = None) -> dict:
    if horizon not in HORIZONS:
        raise HTTPException(status_code=422, detail="unsupported booking horizon")
    configured = {f"{r['origin']}-{r['destination']}" for r in ROUTES}
    if route is not None and route not in configured and not known_route(route):
        raise HTTPException(status_code=422, detail="unsupported route")
    records = ObservationStore(db_path()).list_observations(horizon=horizon, route=route, limit=limit,
                                                          observed_date=observed_date.isoformat() if observed_date else None)
    modes = {record.is_demo for record in records}
    mode = "empty" if not modes else "demo" if modes == {True} else "live" if modes == {False} else "mixed"
    return {"data_mode": mode, "items": [r.model_dump(mode="json", exclude={"raw_payload"}) for r in records]}
