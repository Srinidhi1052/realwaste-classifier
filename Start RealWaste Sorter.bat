@echo off
REM One-click launcher for Windows: sets up the environment on first run, then starts the app.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_app.ps1"
pause
