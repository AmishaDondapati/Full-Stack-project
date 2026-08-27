@echo off
title Recruitment - Backend (Port 5000)
echo ================================================
echo   Recruitment Backend - Port 5000
echo   http://localhost:5000
echo   http://localhost:5000/health
echo ================================================
echo.

set "NODE=%~dp0backend\node_modules\.bin\ts-node-dev.cmd"
cd /d "%~dp0backend"

"%NODE%" --respawn --transpile-only --exit-child src/server.ts

echo.
echo *** Backend stopped. See error above if crashed. ***
pause
