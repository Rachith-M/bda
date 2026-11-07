"""Nationwide search candidates, independent of the fixed research-index basket."""
from __future__ import annotations

import csv
import io
import json
import re
import unicodedata
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal
from functools import lru_cache
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo

from app.config import ROOT, HORIZONS
from app.index import _daily_offers
from app.models import FlightObservation, ObservationStatus

DIRECTORY_PATH = ROOT / "configs" / "domestic-airports.json"
ALIASES = {"new delhi": "delhi", "bangalore": "bengaluru", "bombay": "mumbai", "calcutta": "kolkata",
           "cochin": "kochi", "calicut": "kozhikode", "trivandrum": "thiruvananthapuram", "poona": "pune",
           "allahabad": "prayagraj", "mangalore": "mangaluru", "belgaum": "belagavi"}
CARRIERS = {"6E": "IndiGo", "AI": "Air India", "IX": "Air India Express", "QP": "Akasa Air", "SG": "SpiceJet", "S5": "Star Air"}


def normalize(value: str) -> str:
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower().strip()
    for alias, name in ALIASES.items():
        text = re.sub(r"\b" + re.escape(alias) + r"\b", name, text)
    return re.sub("[^a-z0-9]+", " ", text).strip()


@lru_cache(maxsize=1)
def directory() -> dict:
    payload = json.loads(DIRECTORY_PATH.read_text(encoding="utf-8"))
    airports = payload["airports"]
    codes = [a["code"] for a in airports]
    if payload.get("schema_version") != 1 or len(codes) != len(set(codes)) or len(codes) < 2:
        raise ValueError("Invalid domestic airport directory")
    for airport in airports:
        if not re.fullmatch("[A-Z]{3}", airport["code"]) or not airport["city"] or not airport["name"]:
            raise ValueError("Invalid airport identity")
        if not (-90 <= airport["latitude"] <= 90 and -180 <= airport["longitude"] <= 180):
            raise ValueError("Invalid airport location")
    return payload


def airport_map() -> dict[str, dict]:
    return {a["code"]: a for a in directory()["airports"]}


def known_route(code: str) -> bool:
    parts = code.split("-")
    airports = airport_map()
    return len(parts) == 2 and parts[0] != parts[1] and all(p in airports for p in parts)


def catalog_config() -> dict:
    data = directory()
    count = len(data["airports"])
    return {**{k: v for k, v in data.items() if k != "airports"}, "airports": data["airports"],
            "airport_count": count, "candidate_pairs": count*(count-1), "search_cells": count*(count-1)*len(HORIZONS), "horizons": HORIZONS}


def airport_matches(airport: dict, query: str) -> bool:
    text = normalize(f"{airport['code']} {airport['city']} {airport['name']}")
    return all(term in text for term in normalize(query).split())


def search_domestic(observations: list[FlightObservation], *, horizon: int = 7, query: str = "", origin: str = "", destination: str = "",
                    max_fare: Decimal | None = None, airline: str = "ALL", availability: str = "all", sort: str = "route",
                    saved: list[str] | None = None, offset: int = 0, limit: int = 12, snapshot: date | None = None) -> dict:
    if horizon not in HORIZONS:
        raise ValueError("unsupported booking horizon")
    if availability not in {"all", "observed", "missing", "uncollected"} or sort not in {"route", "quote-asc", "fare-asc", "fare-desc"}:
        raise ValueError("unsupported discovery filter")
    if offset < 0 or not 1 <= limit <= 100 or max_fare is not None and (not max_fare.is_finite() or max_fare < 0):
        raise ValueError("invalid paging or fare budget")
    if any(not known_route(code) for code in saved or []):
        raise ValueError("saved route is outside the domestic directory")
    # Data mode is chosen before horizon/carrier filtering, as in the dashboard.
    if any(not item.is_demo for item in observations):
        observations = [item for item in observations if not item.is_demo]
    mode = "empty" if not observations else "demo" if observations[0].is_demo else "live"
    known = airport_map()
    scoped = [item for item in observations if item.horizon_days == horizon
              and item.origin in known and item.destination in known and item.origin != item.destination]
    latest = max((item.observed_at.date() for item in scoped), default=None)
    day = snapshot or latest
    if snapshot and snapshot > datetime.now(ZoneInfo("Asia/Kolkata")).date():
        raise ValueError("snapshot cannot be in the future")
    carrier_scoped = [item for item in scoped if airline == "ALL" or item.airline == airline]
    offers = _daily_offers([item for item in carrier_scoped if item.observed_at.date() == day], horizon)
    prices: dict[str, list[Decimal]] = defaultdict(list)
    carriers: dict[str, set[str]] = defaultdict(set)
    for item in offers:
        if item.total_fare is not None:
            code = f"{item.origin}-{item.destination}"
            prices[code].append(item.total_fare)
            carriers[code].add(item.airline)
    attempts: dict[str, set[str]] = defaultdict(set)
    last_attempt: dict[str, str] = {}
    for item in scoped:
        code = f"{item.origin}-{item.destination}"
        observed = item.observed_at.date().isoformat()
        last_attempt[code] = max(last_attempt.get(code, observed), observed)
        if item.observed_at.date() == day:
            attempts[code].add(item.status.value)
    airports = directory()["airports"]
    # Explicit direction takes precedence over unordered search words.
    directed = re.split(r"\s+to\s+|\s*[â†’â€“â€”>-]+\s*", re.sub(r"^from\s+", "", query.strip(), flags=re.I), flags=re.I)
    directional = len(directed) == 2 and all(s.strip() for s in directed)
    q_from = directed[0] if directional else re.sub(r"^from\s+", "", query, flags=re.I) if re.match(r"^from\s+", query, re.I) else ""
    q_to = directed[1] if directional else re.sub(r"^to\s+", "", query, flags=re.I) if re.match(r"^to\s+", query, re.I) else ""
    origins = [a for a in airports if airport_matches(a, origin) and airport_matches(a, q_from)]
    destinations = [a for a in airports if airport_matches(a, destination) and airport_matches(a, q_to)]
    terms = [] if directional or q_from or q_to else normalize(query).split()
    saved_set = None if saved is None else set(saved)
    rows = []
    for a in origins:
        for b in destinations:
            if a["code"] == b["code"]:
                continue
            code = f"{a['code']}-{b['code']}"
            if saved_set is not None and code not in saved_set:
                continue
            values = prices.get(code, [])
            carrier_set = sorted(carriers.get(code, set()))
            text = normalize(f"{a['code']} {b['code']} {a['city']} {b['city']} {a['name']} {b['name']} " + " ".join(f"{c} {CARRIERS.get(c,c)}" for c in carrier_set))
            if not all((any(c.upper() == term.upper() or normalize(c) == normalize(CARRIERS[term.upper()]) for c in carrier_set)
                        if term.upper() in CARRIERS else term in text) for term in terms):
                continue
            if airline != "ALL" and not values:
                continue
            low = min(values) if values else None
            state = "OBSERVED" if values else "NO_QUOTE" if code in attempts else "NOT_OBSERVED_ON_DATE" if code in last_attempt else "NOT_COLLECTED"
            if availability == "observed" and not values or availability == "missing" and values or availability == "uncollected" and state != "NOT_COLLECTED":
                continue
            if max_fare is not None and (low is None or low > max_fare):
                continue
            rows.append({"route": code, "origin": a["code"], "destination": b["code"], "origin_name": a["city"], "destination_name": b["city"],
                         "origin_airport": a["name"], "destination_airport": b["name"], "lowest_fare": float(low) if low is not None else None,
                         "fare": float(median(values)) if values else None, "index": None, "available": bool(values), "airlines": carrier_set,
                         "collection_state": state, "snapshot_date": day.isoformat() if day else None, "last_attempt_date": last_attempt.get(code),
                         "outcomes": sorted(attempts.get(code, set()))})
    def key(row):
        if sort == "quote-asc":
            return (row["lowest_fare"] is None, row["lowest_fare"] or 0, row["route"])
        if sort in {"fare-asc", "fare-desc"}:
            return (row["fare"] is None, (row["fare"] or 0)*(1 if sort == "fare-asc" else -1), row["route"])
        return (False, 0, row["route"])
    rows.sort(key=key)
    return {"items": rows[offset:offset+limit], "total": len(rows), "offset": offset, "limit": limit,
            "snapshot_date": day.isoformat() if day else None, "latest_date": latest.isoformat() if latest else None,
            "data_mode": mode, "horizon": horizon, "airline": airline,
            "available_airlines": sorted({item.airline for item in scoped if item.status == ObservationStatus.LIVE}),
            "_all_rows": rows}


def export_csv(rows: list[dict], *, horizon: int, mode: str, airline: str) -> str:
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["route", "origin_city", "destination_city", "lowest_quote_inr", "median_inr", "collection_state", "snapshot_date", "horizon_days", "airline_scope", "data_mode"])
    for r in rows:
        values = [r["route"], r["origin_name"], r["destination_name"], r["lowest_fare"], r["fare"], r["collection_state"], r["snapshot_date"], horizon, airline, mode]
        writer.writerow(["'"+v if isinstance(v,str) and re.match(r"^[=+@\-\t\r]",v) else v for v in values])
    return "\ufeff" + output.getvalue()
