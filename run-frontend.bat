@echo off
title Recruitment - Frontend (Port 3000)
echo ================================================
echo   Recruitment Frontend - Port 3000
echo   http://localhost:3000
echo ================================================
echo.

set "VITE=%~dp0frontend\node_modules\.bin\vite.cmd"
cd /d "%~dp0frontend"

"%VITE%" --port 3000

echo.
echo *** Frontend stopped. See error above if crashed. ***
pause
