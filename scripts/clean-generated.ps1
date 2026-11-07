param(
    [switch]$Apply,
    [switch]$RemoveFrontendDependencies,
    [switch]$RemoveBrokenEnvironments
)

# Deliberately excludes data/, .git/, raw source files and acquisition evidence.
$ErrorActionPreference = 'Stop'
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$prefix = $workspace + [IO.Path]::DirectorySeparatorChar
$candidates = @('.preview', '.pytest_cache',
    '.run/frontend-pytest-20261005', '.run/search-tests-initial', '.run/search-tests-v2', '.run/search-tests-v3')
if ($RemoveFrontendDependencies) { $candidates += 'frontend/node_modules' }
if ($RemoveBrokenEnvironments) {
    foreach ($relative in @('.venv', '.run/runtime-venv')) {
        $configuration = Join-Path $workspace "$relative/pyvenv.cfg"
        if (Test-Path -LiteralPath $configuration) {
            $line = Get-Content -LiteralPath $configuration | Where-Object { $_ -match '^home\s*=' } | Select-Object -First 1
            if ($line) {
                $base = ($line -split '=',2)[1].Trim()
                if (-not (Test-Path -LiteralPath (Join-Path $base 'python.exe'))) { $candidates += $relative }
            }
        }
    }
}
foreach ($area in @('app','tests')) {
    $base = Join-Path $workspace $area
    $candidates += @(Get-ChildItem -LiteralPath $base -Directory -Recurse -Force | Where-Object { $_.Name -eq '__pycache__' } | ForEach-Object { $_.FullName })
}
$processes = @(Get-CimInstance Win32_Process)
$targets = foreach ($candidate in $candidates) {
    $absolute = if ([IO.Path]::IsPathRooted($candidate)) { [IO.Path]::GetFullPath($candidate) } else { [IO.Path]::GetFullPath((Join-Path $workspace $candidate)) }
    if (-not $absolute.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) { throw "Target outside workspace: $absolute" }
    if (-not (Test-Path -LiteralPath $absolute)) { continue }
    $resolved = (Resolve-Path -LiteralPath $absolute).ProviderPath
    if (-not $resolved.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) { throw "Resolved target outside workspace: $resolved" }
    $item = Get-Item -LiteralPath $resolved -Force
    $children = @(Get-ChildItem -LiteralPath $resolved -Recurse -Force)
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or @($children | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count) {
        throw "Refusing a recursive delete containing filesystem links: $resolved"
    }
    if ($absolute -match 'node_modules$|[\\/]\.venv$|runtime-venv$|[\\/]\.preview$') {
        foreach ($process in $processes) {
            if (($process.ExecutablePath -and $process.ExecutablePath.StartsWith($absolute + '\',[StringComparison]::OrdinalIgnoreCase)) -or
                ($process.CommandLine -and $process.CommandLine.IndexOf($absolute,[StringComparison]::OrdinalIgnoreCase) -ge 0)) {
                throw "A process still uses $absolute (PID $($process.ProcessId)); stop it before cleanup."
            }
        }
    }
    $bytes = ($children | Where-Object { -not $_.PSIsContainer } | Measure-Object -Property Length -Sum).Sum
    [pscustomobject]@{Path=$resolved;Bytes=[long]$bytes}
}
$targets = @($targets | Sort-Object Path -Unique)
$targets | Select-Object @{Name='MiB';Expression={[math]::Round($_.Bytes/1MB,2)}},Path | Format-Table -AutoSize
if (-not $Apply) { Write-Host 'Preview only. Use -Apply to remove the listed generated files.'; return }
foreach ($target in $targets) { Remove-Item -LiteralPath $target.Path -Recurse -Force }
Write-Host ('Removed {0:N2} MiB of generated files.' -f (($targets | Measure-Object -Property Bytes -Sum).Sum/1MB))
