"""Serve the existing demo adapter in a disposable database for browser checks."""
import asyncio
import os
import sys
import tempfile
from pathlib import Path


def main() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    with tempfile.TemporaryDirectory(prefix="aerostat-browser-fixture-") as isolated:
        os.environ["AIRFARE_DB_PATH"] = str(Path(isolated) / "fixture.sqlite3")
        os.environ["AIRFARE_CORS_ORIGINS"] = "http://localhost:5174,http://127.0.0.1:5174"
        from app.seed_demo import seed
        import uvicorn
        asyncio.run(seed())
        uvicorn.run("app.api:app", host="127.0.0.1", port=8001, log_level="warning")


if __name__ == "__main__":
    main()
