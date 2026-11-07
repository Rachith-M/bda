from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path
from typing import Iterable

from app.models import FlightObservation


class ObservationStore:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """CREATE TABLE IF NOT EXISTS observations (
                    id TEXT PRIMARY KEY,
                    observed_date TEXT NOT NULL,
                    route TEXT NOT NULL,
                    horizon_days INTEGER NOT NULL,
                    status TEXT NOT NULL,
                    is_demo INTEGER NOT NULL,
                    payload TEXT NOT NULL
                )"""
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_observations_date_horizon ON observations(observed_date, horizon_days)"
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.path)

    @staticmethod
    def observation_id(item: FlightObservation) -> str:
        fields = (
            item.source_id, item.observed_at.isoformat(), item.origin, item.destination,
            item.departure_date.isoformat(), item.airline, item.flight_number or "", item.fare_family,
        )
        # Keep every legacy ID stable, including when old archives are restored.
        if item.condition_key() != (None, None, None, "DISPLAYED_TOTAL"):
            import json
            fields += (json.dumps(item.condition_key(), ensure_ascii=False),)
        return hashlib.sha256("|".join(fields).encode()).hexdigest()

    def insert_many(self, observations: Iterable[FlightObservation]) -> int:
        rows = [
            (
                self.observation_id(item), item.observed_at.date().isoformat(),
                f"{item.origin}-{item.destination}", item.horizon_days,
                item.status.value, int(item.is_demo), item.model_dump_json(),
            )
            for item in observations
        ]
        if not rows:
            return 0
        with self._connect() as connection:
            before = connection.total_changes
            connection.executemany(
                "INSERT OR IGNORE INTO observations VALUES (?, ?, ?, ?, ?, ?, ?)", rows
            )
            return connection.total_changes - before

    def list_observations(
        self, *, horizon: int | None = None, route: str | None = None, limit: int | None = None, observed_date: str | None = None
    ) -> list[FlightObservation]:
        sql = "SELECT payload FROM observations WHERE 1=1"
        args: list[object] = []
        if horizon is not None:
            sql += " AND horizon_days = ?"
            args.append(horizon)
        if route is not None:
            sql += " AND route = ?"
            args.append(route)
        if observed_date is not None:
            sql += " AND observed_date = ?"
            args.append(observed_date)
        sql += " ORDER BY observed_date DESC, id"
        if limit is not None:
            sql += " LIMIT ?"
            args.append(limit)
        with self._connect() as connection:
            rows = connection.execute(sql, args).fetchall()
        return [FlightObservation.model_validate_json(row[0]) for row in rows]

    def count(self) -> int:
        with self._connect() as connection:
            return connection.execute("SELECT COUNT(*) FROM observations").fetchone()[0]
