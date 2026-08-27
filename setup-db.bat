@echo off
REM ─────────────────────────────────────────────────────────────────────────────
REM Recruitment Platform — Database Setup Script
REM Run this ONCE after setting your PostgreSQL password in .env
REM
REM Steps:
REM   1. Edit C:\Users\HP\OneDrive\Desktop\antigravity\Recruitment\.env
REM      Set: DATABASE_URL=postgresql://postgres:YOUR_ACTUAL_PASSWORD@localhost:5432/recruitment_db
REM      Also update: backend\.env with the same DATABASE_URL
REM
REM   2. Create the database in pgAdmin or psql:
REM      CREATE DATABASE recruitment_db;
REM
REM   3. Run this script:
REM      setup-db.bat
REM ─────────────────────────────────────────────────────────────────────────────

echo === Recruitment Platform — DB Setup ===
cd /d "%~dp0backend"

echo Running Prisma db push (creates all tables)...
node_modules\.bin\prisma db push

if %ERRORLEVEL% NEQ 0 (
  echo.
  echo ERROR: Database setup failed.
  echo Please check your DATABASE_URL in backend\.env
  echo Make sure recruitment_db database exists in PostgreSQL.
  pause
  exit /b 1
)

echo.
echo === Database setup complete! ===
echo Tables created. You can now run the application.
echo.
pause
