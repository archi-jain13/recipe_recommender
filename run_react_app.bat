@echo off
echo ========================================================
echo   Starting FlavorCraft (React + FastAPI) Web App
echo ========================================================
echo.
cd /d "%~dp0"
echo Starting FastAPI backend serving chic React frontend...
echo Opening http://127.0.0.1:8000 in your browser...
start http://127.0.0.1:8000
python server.py
pause
