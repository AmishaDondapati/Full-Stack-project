@echo off
REM =============================================================================
REM  ECR Build and Push Script — Windows (CMD / PowerShell)
REM
REM  USAGE:
REM    set AWS_ACCOUNT_ID=123456789012
REM    set AWS_REGION=ap-south-1
REM    infra\aws\ecr-push.bat
REM
REM  Or with a version tag:
REM    set VERSION=v1.2.0
REM    infra\aws\ecr-push.bat
REM =============================================================================

IF "%AWS_ACCOUNT_ID%"=="" (
    echo ERROR: AWS_ACCOUNT_ID is not set.
    echo   set AWS_ACCOUNT_ID=123456789012
    exit /b 1
)
IF "%AWS_REGION%"=="" set AWS_REGION=ap-south-1

SET ECR_BASE=%AWS_ACCOUNT_ID%.dkr.ecr.%AWS_REGION%.amazonaws.com
SET IMAGE_TAG=latest

REM Get git SHA for immutable tag
FOR /F "tokens=*" %%i IN ('git rev-parse --short HEAD 2^>nul') DO SET GIT_SHA=%%i
IF "%GIT_SHA%"=="" SET GIT_SHA=no-git

echo ============================================================
echo   Recruitment Platform -- ECR Build and Push
echo   Account  : %AWS_ACCOUNT_ID%
echo   Region   : %AWS_REGION%
echo   ECR Base : %ECR_BASE%
echo   Git SHA  : %GIT_SHA%
echo   Version  : %VERSION%
echo ============================================================

echo.
echo ^> Authenticating Docker to ECR...
aws ecr get-login-password --region %AWS_REGION% | docker login --username AWS --password-stdin %ECR_BASE%
IF ERRORLEVEL 1 ( echo ERROR: ECR authentication failed & exit /b 1 )
echo OK: Docker authenticated

REM ── Backend ──────────────────────────────────────────────────────────────
echo.
echo ^> Building: backend
docker build -f backend\Dockerfile -t recruitment-backend:build backend\
IF ERRORLEVEL 1 ( echo ERROR: Backend build failed & exit /b 1 )
docker tag recruitment-backend:build %ECR_BASE%/recruitment-backend:latest
docker tag recruitment-backend:build %ECR_BASE%/recruitment-backend:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker tag recruitment-backend:build %ECR_BASE%/recruitment-backend:%VERSION%
docker push %ECR_BASE%/recruitment-backend:latest
docker push %ECR_BASE%/recruitment-backend:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker push %ECR_BASE%/recruitment-backend:%VERSION%
echo OK: backend pushed

REM ── Frontend ─────────────────────────────────────────────────────────────
echo.
echo ^> Building: frontend
docker build -f frontend\Dockerfile -t recruitment-frontend:build frontend\
IF ERRORLEVEL 1 ( echo ERROR: Frontend build failed & exit /b 1 )
docker tag recruitment-frontend:build %ECR_BASE%/recruitment-frontend:latest
docker tag recruitment-frontend:build %ECR_BASE%/recruitment-frontend:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker tag recruitment-frontend:build %ECR_BASE%/recruitment-frontend:%VERSION%
docker push %ECR_BASE%/recruitment-frontend:latest
docker push %ECR_BASE%/recruitment-frontend:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker push %ECR_BASE%/recruitment-frontend:%VERSION%
echo OK: frontend pushed

REM ── Worker ───────────────────────────────────────────────────────────────
echo.
echo ^> Building: worker  (build context = project root)
docker build -f worker\Dockerfile -t recruitment-worker:build .
IF ERRORLEVEL 1 ( echo ERROR: Worker build failed & exit /b 1 )
docker tag recruitment-worker:build %ECR_BASE%/recruitment-worker:latest
docker tag recruitment-worker:build %ECR_BASE%/recruitment-worker:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker tag recruitment-worker:build %ECR_BASE%/recruitment-worker:%VERSION%
docker push %ECR_BASE%/recruitment-worker:latest
docker push %ECR_BASE%/recruitment-worker:git-%GIT_SHA%
IF NOT "%VERSION%"=="" docker push %ECR_BASE%/recruitment-worker:%VERSION%
echo OK: worker pushed

echo.
echo ============================================================
echo   All images pushed successfully
echo   Immutable tag: git-%GIT_SHA%
echo   Use in ECS Task Definitions:
echo     %ECR_BASE%/recruitment-backend:git-%GIT_SHA%
echo     %ECR_BASE%/recruitment-frontend:git-%GIT_SHA%
echo     %ECR_BASE%/recruitment-worker:git-%GIT_SHA%
echo ============================================================
