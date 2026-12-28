import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app import archive, collect
from app.models import FlightObservation, ObservationStatus as Status
from app.scrapers.base import AirfareScraper
from app.store import ObservationStore


STAMP = datetime(2026, 10, 28, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


class ScriptedScraper(AirfareScraper):
    source_id = "google-flights"
    parser_version = "test-1"

    def __init__(self, outcomes):
        self.outcomes = iter(outcomes)
        self.requests = []

    async def collect(self, request):
        self.requests.append(request)
        status = next(self.outcomes)
        if status is None:
            return []
        return [FlightObservation(
            source_id=self.source_id, parser_version=self.parser_version,
            observed_at=request.observed_at, origin=request.origin, destination=request.destination,
            departure_date=request.departure_date,
            horizon_days=(request.departure_date-request.observed_at.date()).days,
            airline="TEST" if status == Status.LIVE else "UNAVAILABLE",
            total_fare=Decimal("5000") if status == Status.LIVE else None, status=status,
        )]


@pytest.fixture
def isolated_grid(tmp_path, monkeypatch):
    clock = {"now": STAMP}
    waits = []

    class Clock:
        @staticmethod
        def now(tz):
            return clock["now"]

    async def sleep(seconds):
        waits.append(seconds)
        clock["now"] += timedelta(seconds=seconds)

    routes = ({"origin": "DEL", "destination": "BOM"},)
    monkeypatch.setattr(collect, "datetime", Clock)
    monkeypatch.setattr(collect.asyncio, "sleep", sleep)
    monkeypatch.setattr(collect, "ROUTES", routes)
    monkeypatch.setattr(collect, "HORIZONS", (1, 7))
    monkeypatch.setattr(archive, "ROUTES", routes)
    monkeypatch.setattr(archive, "HORIZONS", (1, 7))
    path = tmp_path / "isolated.sqlite3"
    monkeypatch.setattr(collect, "db_path", lambda: path)
    return ObservationStore(path), waits, clock


def run(scraper, **kwargs):
    return asyncio.run(collect.collect_full_grid(scraper, **kwargs))


def test_missing_recovery_preserves_attempt_and_skips_live_cells(isolated_grid, tmp_path):
    store, waits, _ = isolated_grid
    scraper = ScriptedScraper([Status.MISSING, Status.LIVE, Status.LIVE])
    assert run(scraper, retry_missing=True) == 3
    assert [r.departure_date.day for r in scraper.requests] == [29, 4, 29]
    assert waits == [4, 60, 4]
    records = store.list_observations()
    assert sorted(r.status for r in records) == [Status.LIVE, Status.LIVE, Status.MISSING]
    assert next(r for r in records if r.status == Status.MISSING).total_fare is None
    assert archive.grid_summary(records) == (2, 2, 0)
    exported = archive.export_day(store, tmp_path / "archives", STAMP.date())
    assert len(archive.load_archive(exported)) == 3
    assert "LIVE, MISSING" in archive.grid_report(records, STAMP.date())
    assert run(ScriptedScraper([]), retry_missing=True) == 0


def test_persistent_missing_is_bounded_across_reruns(isolated_grid):
    store, _, _ = isolated_grid
    scraper = ScriptedScraper([Status.MISSING] * 4)
    assert run(scraper, retry_missing=True) == 4
    assert len(scraper.requests) == 4
    assert archive.grid_summary(store.list_observations()) == (2, 0, 0)
    assert run(ScriptedScraper([]), retry_missing=True) == 0


def test_a_run_with_no_fares_at_all_is_a_source_failure(isolated_grid, monkeypatch):
    store, _, _ = isolated_grid
    monkeypatch.setattr(collect, "ROUTES", tuple({"origin": "DEL", "destination": code} for code in ("BOM", "BLR", "CCU")))
    monkeypatch.setattr(collect, "HORIZONS", (1, 7, 15, 30, 45))
    assert run(ScriptedScraper([Status.MISSING] * 30), retry_missing=True) == 30
    assert {r.status for r in store.list_observations()} == {Status.SOURCE_UNAVAILABLE}
    assert all(r.total_fare is None for r in store.list_observations())


def test_a_run_that_recovers_late_keeps_its_fares_and_gaps(isolated_grid, monkeypatch):
    store, _, _ = isolated_grid
    monkeypatch.setattr(collect, "ROUTES", tuple({"origin": "DEL", "destination": code} for code in ("BOM", "BLR", "CCU")))
    monkeypatch.setattr(collect, "HORIZONS", (1, 7, 15, 30, 45))
    assert run(ScriptedScraper([Status.MISSING] * 18 + [Status.LIVE] * 12), retry_missing=True) == 30
    statuses = [r.status for r in store.list_observations()]
    assert statuses.count(Status.LIVE) == 12 and statuses.count(Status.MISSING) == 18


def test_an_interrupted_run_keeps_attempts_already_made(isolated_grid):
    store, _, _ = isolated_grid

    class Breaks(ScriptedScraper):
        async def collect(self, request):
            if self.requests:
                raise KeyboardInterrupt
            return await super().collect(request)

    with pytest.raises(KeyboardInterrupt):
        run(Breaks([Status.MISSING]))
    assert [r.status for r in store.list_observations()] == [Status.MISSING]


def test_recovery_is_opt_in_and_can_resume_an_initial_attempt(isolated_grid):
    store, waits, _ = isolated_grid
    assert run(ScriptedScraper([Status.MISSING, Status.LIVE])) == 2
    retry = ScriptedScraper([Status.LIVE])
    assert run(retry, retry_missing=True) == 1
    assert len(retry.requests) == 1
    assert 56 in waits  # Restored MISSING attempts also receive a full cooldown.
    assert archive.grid_summary(store.list_observations()) == (2, 2, 0)


@pytest.mark.parametrize("status", [Status.ACCESS_RESTRICTED, Status.SOURCE_UNAVAILABLE, Status.PARSER_ERROR])
def test_errors_are_not_retried_and_remain_failures(isolated_grid, status):
    store, waits, _ = isolated_grid
    scraper = ScriptedScraper([status, Status.MISSING])
    assert run(scraper, retry_missing=True) == 2
    assert len(scraper.requests) == 2
    assert waits == [4]
    assert archive.grid_summary(store.list_observations()) == (2, 0, 1)
    # An explicit rerun also leaves the errored cell alone.
    retry = ScriptedScraper([Status.LIVE])
    assert run(retry, retry_missing=True) == 1
    assert retry.requests[0].departure_date == STAMP.date() + timedelta(days=7)
    assert archive.grid_summary(store.list_observations()) == (2, 1, 1)


def test_two_consecutive_errors_stop_the_grid(isolated_grid, monkeypatch):
    monkeypatch.setattr(collect, "HORIZONS", (1, 7, 15))
    scraper = ScriptedScraper([Status.SOURCE_UNAVAILABLE, Status.PARSER_ERROR])
    assert run(scraper, retry_missing=True) == 2
    assert len(scraper.requests) == 2


def test_empty_adapter_result_is_preserved_as_parser_failure(isolated_grid):
    store, _, _ = isolated_grid
    assert run(ScriptedScraper([None, Status.LIVE]), retry_missing=True) == 2
    assert archive.grid_summary(store.list_observations()) == (2, 1, 1)


def test_retry_does_not_cross_observation_day(isolated_grid):
    store, _, clock = isolated_grid
    clock["now"] = STAMP.replace(hour=23, minute=59, second=30)
    scraper = ScriptedScraper([Status.MISSING, Status.LIVE])
    assert run(scraper, retry_missing=True) == 2
    assert {r.observed_at.date() for r in store.list_observations()} == {STAMP.date()}


def test_pacing_does_not_timestamp_a_next_day_request_as_yesterday(isolated_grid):
    store, _, clock = isolated_grid
    clock["now"] = STAMP.replace(hour=23, minute=59, second=58)
    scraper = ScriptedScraper([Status.LIVE])
    assert run(scraper, retry_missing=True) == 1
    assert len(store.list_observations()) == 1


def test_pinned_workflow_day_is_checked_before_any_request(isolated_grid):
    store, _, _ = isolated_grid
    scraper = ScriptedScraper([])
    with pytest.raises(ValueError, match="observation date"):
        run(scraper, observation_date=STAMP.date()+timedelta(days=1))
    assert not scraper.requests and store.count() == 0


@pytest.mark.parametrize("interval,delay", [(-1, 60), (float("nan"), 60), (4, -1), (4, float("inf"))])
def test_invalid_pacing_is_rejected_before_collection(isolated_grid, interval, delay):
    with pytest.raises(ValueError):
        run(ScriptedScraper([]), interval_seconds=interval, retry_delay_seconds=delay)


def test_check_writes_summary_before_failing_incomplete_grid(isolated_grid, tmp_path, monkeypatch):
    store, _, _ = isolated_grid
    run(ScriptedScraper([Status.MISSING, Status.LIVE]))
    directory = tmp_path / "archives"
    archive.export_day(store, directory, STAMP.date())
    summary = tmp_path / "summary.md"
    monkeypatch.setattr("sys.argv", ["archive", "check", "--directory", str(directory),
        "--db", str(store.path), "--date", "2026-10-28", "--summary-file", str(summary)])
    with pytest.raises(SystemExit) as error:
        archive.main()
    assert error.value.code == 1
    assert "1/2 cells with live fares" in summary.read_text(encoding="utf-8")
    assert "| DEL-BOM | T+1 | MISSING |" in summary.read_text(encoding="utf-8")


def test_report_marks_unattempted_cells(isolated_grid):
    assert "NOT_ATTEMPTED" in archive.grid_report([], STAMP.date())


@pytest.mark.parametrize("gap", [Status.MISSING, Status.SOLD_OUT])
def test_operational_check_warns_without_certifying_partial_coverage(isolated_grid, tmp_path, monkeypatch, capsys, gap):
    store, _, _ = isolated_grid
    run(ScriptedScraper([gap, Status.LIVE]))
    before = store.list_observations()
    directory = tmp_path / "archives"
    archive.export_day(store, directory, STAMP.date())
    summary = tmp_path / "summary.md"
    monkeypatch.setattr("sys.argv", ["archive", "check", "--allow-missing", "--directory", str(directory),
        "--db", str(store.path), "--date", "2026-10-28", "--summary-file", str(summary)])
    archive.main()
    assert "::warning title=Partial airfare coverage::1/2" in capsys.readouterr().out
    assert "**PARTIAL**" in summary.read_text()
    assert archive.collection_health(before) == "partial"
    assert store.list_observations() == before


@pytest.mark.parametrize("outcomes", [
    [Status.MISSING, Status.MISSING], [Status.LIVE],
    [Status.LIVE, Status.PARSER_ERROR], [Status.LIVE, Status.SOURCE_UNAVAILABLE],
    [Status.LIVE, Status.ACCESS_RESTRICTED], [Status.LIVE, Status.INVALID],
    [Status.LIVE, Status.OUTLIER], [Status.LIVE, Status.STALE],
])
def test_allow_missing_cannot_hide_outages_errors_or_unattempted_cells(isolated_grid, tmp_path, monkeypatch, outcomes):
    store, _, _ = isolated_grid
    records = []
    for horizon, status in zip((1, 7), outcomes):
        records.append(FlightObservation(source_id="google-flights", parser_version="test-1", observed_at=STAMP,
            origin="DEL", destination="BOM", departure_date=STAMP.date()+timedelta(days=horizon), horizon_days=horizon,
            airline="TEST", total_fare=Decimal("5000") if status == Status.LIVE else None, status=status))
    store.insert_many(records)
    directory = tmp_path / "archives"
    archive.export_day(store, directory, STAMP.date())
    monkeypatch.setattr("sys.argv", ["archive", "check", "--allow-missing", "--directory", str(directory),
        "--db", str(store.path), "--date", "2026-10-28"])
    with pytest.raises(SystemExit) as error:
        archive.main()
    assert error.value.code == 1
    assert archive.collection_health(records) == "failed"


def test_complete_grid_passes_strict_check(isolated_grid, tmp_path, monkeypatch, capsys):
    store, _, _ = isolated_grid
    run(ScriptedScraper([Status.LIVE, Status.LIVE]))
    directory = tmp_path / "archives"
    archive.export_day(store, directory, STAMP.date())
    monkeypatch.setattr("sys.argv", ["archive", "check", "--directory", str(directory),
        "--db", str(store.path), "--date", "2026-10-28"])
    archive.main()
    assert "::warning" not in capsys.readouterr().out
    assert archive.collection_health(store.list_observations()) == "complete"


def test_each_source_keeps_its_own_archive(isolated_grid, tmp_path):
    store, _, _ = isolated_grid
    run(ScriptedScraper([Status.LIVE, Status.LIVE]))
    other = store.list_observations()[0].model_copy(update={"source_id": "serpapi-google-flights"})
    store.insert_many([other])
    main = archive.export_day(store, tmp_path / "index", STAMP.date())
    second = archive.export_day(store, tmp_path / "second", STAMP.date(), "serpapi-google-flights")
    assert len(archive.load_archive(main)) == 2
    assert archive.load_archive(second, "serpapi-google-flights") == [other]
    with pytest.raises(ValueError, match="source"):
        archive.load_archive(second)


def test_serpapi_step_cannot_endanger_the_index_archive_or_leak_its_key():
    from app.config import ROOT
    import yaml
    text = (ROOT / ".github/workflows/daily-fares.yml").read_text()
    steps = yaml.safe_load(text)["jobs"]["collect"]["steps"]
    ids = [s.get("id") for s in steps]
    assert ids.index("save") < ids.index("serpapi") < ids.index("serpapi_save")
    for name in ("serpapi", "serpapi_save"):
        assert steps[ids.index(name)]["continue-on-error"] is True
    assert "app.refresh --scheduled" in steps[ids.index("serpapi")]["run"]
    # Two accepted names for one key, and no other step may read a secret.
    env = steps[ids.index("serpapi")]["env"]
    assert env == {"SERPAPI_API_KEY": "${{ secrets.SERPAPI_API_KEY || secrets.SERP_API_KEY }}"}
    assert text.count("secrets.") == env["SERPAPI_API_KEY"].count("secrets.") == 2


def test_data_workflows_only_collect_on_main_and_discovery_requires_opt_in():
    from app.config import ROOT
    import yaml
    workflow = yaml.safe_load((ROOT / ".github/workflows/daily-fares.yml").read_text())
    triggers = workflow.get("on", workflow.get(True))
    assert triggers["push"]["branches"] == ["main"]
    # A backup start covers skipped days; one concurrency group keeps the runs apart.
    assert len(triggers["schedule"]) == 2 and workflow["concurrency"]["cancel-in-progress"] is False
    assert triggers["workflow_dispatch"]["inputs"]["discover_domestic"]["default"] is False
    job = workflow["jobs"]["collect"]
    assert "refs/heads/main" in job["if"]
    steps = {s["id"]: s for s in job["steps"] if "id" in s}
    assert "--retry-missing" in steps["collect"]["run"]
    assert "workflow_dispatch" in steps["plan"]["if"] and "inputs.discover_domestic" in steps["plan"]["if"]
    assert "!cancelled()" in steps["archive"]["if"]
    report = job["steps"][-1]["run"]
    assert "--allow-missing" in report and "--summary-file" in report
    # An outage of the earlier source warns; it must not hide a failure of the current one.
    check, _, failures = report.partition("if [")
    assert "|| echo \"::warning" in check and "exit 1" not in check and failures.count("exit 1") == 3
    for outcome in ("collect", "archive", "save", "serpapi", "serpapi_save"):
        assert f"steps.{outcome}.outcome" in report
