# Workspace size and lean local startup

On 7 November 2026 the workspace measured 1,204,498,207 bytes (1.12 GiB).
After cleanup it measured approximately 64.3 million bytes (61.3 MiB), a
94.7% reduction. The research data was a small part of the original size.

| Removed generated material | Size |
| --- | ---: |
| Broken `.venv`, including an unused local PySpark installation | 570.03 MiB |
| Broken `.run/runtime-venv` pointing to a removed Python 3.15 | 94.99 MiB |
| `.preview` screenshots, videos, temporary browser profiles and builds | 221.74 MiB |
| `frontend/node_modules`, including compiler, development server and test tools | 199.12 MiB |
| Isolated old test stores and Python/test caches | Approximately 1.5 MiB |

The single working Python 3.12 environment is retained under
`.run/runtime-py312`. The built dashboard is about 1.8 MiB and does not need
Node packages to run. Source, package locks, tests, Git history, databases,
canonical archives, acquisition evidence and the original airport CSV remain.
All 34 protected data/provenance files matched their pre-cleanup SHA-256 values;
SQLite integrity passed and all 8,171 observations remain present.

## Run the app

From the repository root, use two terminals:

```powershell
.\run-api.cmd
```

```powershell
.\frontend\run.cmd
```

Open `http://127.0.0.1:5173/?network=domestic#routes`.
The API uses the existing `data/live-observations.sqlite3` by default. It never
seeds or collects data during startup. `run-api.ps1` reuses a healthy local
environment or creates a minimal `.venv` when none exists. Source adapters and
Spark remain optional extras; they are not installed to view the dashboard.

The frontend's default `serve` command uses Python's standard local HTTP server
to serve `frontend/dist` on loopback. This is a local viewer, not a public
deployment server. It rebuilds if the bundle is missing or build inputs are
newer. Only rebuilding/development needs Node and `npm ci`. The command wrappers
execute these repository scripts with a per-process PowerShell policy, without
altering the machine's persistent policy.

## Develop or rebuild

```powershell
.\frontend\run.cmd dev
.\frontend\run.cmd build
```

Missing frontend development packages are restored automatically from
`package-lock.json`. Stop the local viewer before using the dev server on the
same port. `VITE_API_BASE_URL` is a build-time setting; changing it requires a
rebuild. The normal local bundle uses `http://127.0.0.1:8000`.

Python tests require the optional dev dependencies. Install only the extras
needed for a task, using the chosen environment's Python:

```powershell
.run\runtime-py312\Scripts\python.exe -m pip install -e ".[dev]"
```

Do not keep several version-specific environments that no longer run. A large
Spark installation is expected when explicitly using analytics, but is not
needed for the API or dashboard.

## Repeatable cleanup

Preview generated files eligible for removal:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\clean-generated.ps1
```

After stopping development/test processes, add `-Apply` to remove them. Add
`-RemoveFrontendDependencies` to discard reinstallable Node packages, or
`-RemoveBrokenEnvironments` to remove the two known legacy environments only
when their configured base interpreters are absent. Healthy environments are
retained. The script validates absolute paths within the workspace, refuses
filesystem links and checks for processes using the larger targets.

The cleanup never selects `data/`, `.git/`, raw airport metadata, acquisition
records, the working Python environment or the dashboard bundle. The complete
research databases are preserved; no historical observations were compacted,
rewritten, sampled or deleted to achieve this reduction.

## Verification

The frontend build passed before its development dependencies were removed.
Read-only browser inspection exercised the compiled dashboard, ten priced pairs,
BLR-DEL offer/window inspection and mobile rendering. The store count remained
8,171. After removal, HTTP checks cover the dashboard assets and API responses;
file hashes and SQLite integrity confirm preservation. Original audit evidence
is under `.run/cleanup-data-before.json` and `.run/cleanup-report.json`.
