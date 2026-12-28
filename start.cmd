@echo off
rem Start the Aerostat dashboard: the data service, then the site, then the browser.
rem Anything already running is reused. Close the two windows to stop them.
setlocal
cd /d "%~dp0"

echo Copying the latest fares from GitHub...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-data.ps1" -ImportOnly
if errorlevel 1 echo Could not update the fares. Showing the ones already saved.

netstat -ano | findstr /r /c:"127.0.0.1:8000 .*LISTENING" >nul
if errorlevel 1 (
    echo Starting the data service on port 8000...
    start "Aerostat data service" /min cmd /c ""%~dp0run-api.cmd""
) else (
    echo The data service is already running.
)

netstat -ano | findstr /r /c:"127.0.0.1:5173 .*LISTENING" >nul
if errorlevel 1 (
    echo Starting the website on port 5173...
    start "Aerostat website" /min cmd /c ""%~dp0frontend\run.cmd""
) else (
    echo The website is already running.
)

echo Waiting for the dashboard to answer...
powershell.exe -NoProfile -Command "$end=(Get-Date).AddMinutes(3); do { try { Invoke-WebRequest 'http://127.0.0.1:8000/api/dashboard?horizon=7' -UseBasicParsing -TimeoutSec 30 > $null; Invoke-WebRequest 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 5 > $null; exit 0 } catch { Start-Sleep 2 } } while ((Get-Date) -lt $end); exit 1"
if errorlevel 1 (
    echo The dashboard did not start. Check the two minimised windows for errors.
    pause
    exit /b 1
)
echo Opening http://127.0.0.1:5173/#routes
start "" "http://127.0.0.1:5173/#routes"
