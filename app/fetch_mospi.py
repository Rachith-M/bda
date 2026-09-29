"""Refresh the separately stored official airfare CPI benchmark."""

from __future__ import annotations

import os
import json
import subprocess
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

from app.benchmark import DATA_PATH, SOURCE_URL, parse_payload


def fetch(destination: Path = DATA_PATH) -> int:
    request = Request(SOURCE_URL, headers={"Accept": "application/json", "User-Agent": "AirfareIndexResearch/0.1"})
    try:
        with urlopen(request, timeout=30) as response:
            raw = response.read()
    except URLError as exc:
        if "UNSAFE_LEGACY_RENEGOTIATION_DISABLED" not in str(exc):
            raise
        result = subprocess.run(
            ["curl", "--fail", "--silent", "--show-error", "--max-time", "30", SOURCE_URL],
            check=True, capture_output=True,
        )
        raw = result.stdout
    points = parse_payload(json.loads(raw))
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    try:
        temporary.write_bytes(raw)
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)
    return len(points)


if __name__ == "__main__":
    count = fetch()
    print(f"Preserved {count} official MoSPI monthly airfare CPI records at {DATA_PATH}")
