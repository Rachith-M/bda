@echo off
rem Fetch live fares now. Add --full for every booking window.
cd /d "%~dp0"
set "PY=.run\runtime-py312\Scripts\python.exe"
if not exist "%PY%" set "PY=.venv\Scripts\python.exe"
"%PY%" -m app.refresh %*
