@echo off
title Recruitment - Worker (BullMQ)
echo ================================================
echo   Recruitment Worker - AI + Queue Processing
echo ================================================
echo.

set "NODE=%~dp0worker\node_modules\.bin\ts-node-dev.cmd"
cd /d "%~dp0worker"

"%NODE%" --respawn --transpile-only src/worker.ts

echo.
echo *** Worker stopped. See error above if crashed. ***
pause
