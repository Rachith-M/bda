# Daily update: import hosted archives, refresh live fares once, compare the sources.
# Safe to run again on the same day: archives and today's refresh are not repeated.
# start.cmd runs this with -ImportOnly, which copies GitHub's fares and searches nothing.
param([switch]$ImportOnly)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$python = @('.run/runtime-py312/Scripts/python.exe', '.venv/Scripts/python.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $python) { throw 'Run run-api.ps1 once to prepare Python.' }
$db = 'data/live-observations.sqlite3'
$cache = '.run/hosted-archives'
$failed = $false

# Read archives from GitHub's main without changing the checked-out branch.
git fetch --quiet origin main
if ($LASTEXITCODE -eq 0) {
    if (Test-Path "$cache.zip") { Remove-Item "$cache.zip" }
    $folders = @(git ls-tree -d --name-only FETCH_HEAD data/live-archive data/live-archive-serpapi)
    git archive --format=zip -o "$cache.zip" FETCH_HEAD $folders
    if ($LASTEXITCODE -eq 0) {
        Expand-Archive "$cache.zip" $cache -Force
        & $python -m app.archive import --db $db --directory "$cache/data/live-archive"
        if ($LASTEXITCODE -eq 0 -and $folders -contains 'data/live-archive-serpapi') {
            & $python -m app.archive import --source serpapi-google-flights --db $db --directory "$cache/data/live-archive-serpapi"
        }
    }
}
if ($LASTEXITCODE -ne 0) { Write-Output 'Hosted archives were not updated.'; $failed = $true }

if ($ImportOnly) { if ($failed) { exit 1 }; exit 0 }

& $python -m app.refresh --db $db --once-daily
if ($LASTEXITCODE -ne 0) { $failed = $true }
& $python -m app.compare_sources --db $db
if ($LASTEXITCODE -ne 0) { $failed = $true }
if ($failed) { exit 1 }
