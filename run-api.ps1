param(
    [string]$Database = 'data/live-observations.sqlite3',
    [ValidateRange(1024,65535)]
    [int]$Port = 8000
)

$ErrorActionPreference = 'Stop'
$runtime = $null
foreach ($relative in @('.run/runtime-py312/Scripts/python.exe', '.venv/Scripts/python.exe')) {
    $candidate = Join-Path $PSScriptRoot $relative
    if (Test-Path -LiteralPath $candidate) {
        try {
            & $candidate -c 'import fastapi, uvicorn, yaml, pydantic' 2>$null
            if ($LASTEXITCODE -eq 0) { $runtime = $candidate; break }
        } catch { continue }
    }
}
if (-not $runtime) {
    $target = Join-Path $PSScriptRoot '.venv'
    if (Test-Path -LiteralPath $target) { throw 'The existing .venv needs repair. See docs/WORKSPACE_SIZE.md.' }
    $python = Get-Command python -ErrorAction Stop
    & $python.Source -m venv $target
    if ($LASTEXITCODE -ne 0) { throw 'Could not create a Python environment.' }
    $runtime = Join-Path $target 'Scripts/python.exe'
    & $runtime -m pip install -e $PSScriptRoot
    if ($LASTEXITCODE -ne 0) { throw 'API dependency installation failed.' }
}
$env:AIRFARE_DB_PATH = if ([IO.Path]::IsPathRooted($Database)) { [IO.Path]::GetFullPath($Database) } else { Join-Path $PSScriptRoot $Database }
Push-Location $PSScriptRoot
try {
    & $runtime -m uvicorn app.api:app --host 127.0.0.1 --port $Port
    exit $LASTEXITCODE
} finally { Pop-Location }
