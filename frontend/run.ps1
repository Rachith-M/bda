param(
    [ValidateSet('install', 'dev', 'build')]
    [string]$Task = 'dev'
)

$npm = Get-Command npm.cmd -ErrorAction Stop
Push-Location $PSScriptRoot
try {
    if ($Task -eq 'install') {
        & $npm.Source install
    } else {
        & $npm.Source run $Task
    }
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
