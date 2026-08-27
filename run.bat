@echo off
title RecruitAI - http://localhost:5000
echo ================================================
echo   RecruitAI - Full Stack on Port 5000
echo ================================================
echo.

REM Step 1: Build the React frontend
echo [1/2] Building frontend...
cd /d "%~dp0frontend"
node_modules\.bin\vite.cmd build
if %ERRORLEVEL% NEQ 0 (
  echo ERROR: Frontend build failed. Fix errors and run again.
  pause
  exit /b 1
)
echo Frontend built successfully.
echo.

REM Step 2: Start the backend (serves API + built frontend)
echo [2/2] Starting backend on port 5000...
echo.
echo   App:    http://localhost:5000
echo   API:    http://localhost:5000/api/v1
echo   Health: http://localhost:5000/health
echo.
cd /d "%~dp0backend"
node_modules\.bin\ts-node-dev.cmd --respawn --transpile-only --exit-child src/server.ts

pause
