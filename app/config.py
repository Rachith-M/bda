from __future__ import annotations

import os
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent
with (ROOT / "configs" / "routes.yaml").open(encoding="utf-8") as config_file:
    route_config = yaml.safe_load(config_file)
HORIZONS = tuple(route_config["horizons"])
ROUTES = tuple(route_config["routes"])
with (ROOT / "configs" / "index.yaml").open(encoding="utf-8") as config_file:
    index_config = yaml.safe_load(config_file)
PRIMARY_SOURCE = index_config["primary_source"]
INDEX_SERIES = {source: settings or {} for source, settings in index_config["series"].items()}


def db_path() -> Path:
    configured = Path(os.getenv("AIRFARE_DB_PATH", "airfare.sqlite3"))
    return configured if configured.is_absolute() else ROOT / configured
