param(
    [ValidateSet('install', 'dev', 'build', 'serve')]
    [string]$Task = 'serve',
    [ValidateRange(1024,65535)]
    [int]$Port = 5173
)

$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $index = Join-Path $PSScriptRoot 'dist/index.html'
    $needsBuild = -not (Test-Path -LiteralPath $index)
    if ($Task -eq 'serve' -and -not $needsBuild) {
        $builtAt = (Get-Item -LiteralPath $index).LastWriteTimeUtc
        $inputs = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -File -Recurse)
        $inputs += @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'public') -File -Recurse -ErrorAction SilentlyContinue)
        $inputs += @(Get-ChildItem -LiteralPath $PSScriptRoot -File | Where-Object { $_.Name -match '^(package.*\.json|.*config.*|index\.html)$' })
        $needsBuild = @($inputs | Where-Object { $_.LastWriteTimeUtc -gt $builtAt }).Count -gt 0
    }
    if ($Task -ne 'serve' -or $needsBuild) {
        $npm = Get-Command npm.cmd -ErrorAction Stop
        if ($Task -eq 'install' -or -not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules/.bin/vite.cmd'))) {
            & $npm.Source ci
            if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
        }
    }
    if ($Task -eq 'install') {
        return
    } elseif ($Task -eq 'serve') {
        if ($needsBuild) {
            & $npm.Source run build
            if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
        }
        $python = Get-Command python -ErrorAction Stop
        Write-Host "Serving the built dashboard at http://127.0.0.1:$Port (API on port 8000)."
        & $python.Source -m http.server $Port --bind 127.0.0.1 --directory (Join-Path $PSScriptRoot 'dist')
    } else {
        & $npm.Source run $Task
    }
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
