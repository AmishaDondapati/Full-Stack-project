#!/usr/bin/env bash
# =============================================================================
# Recruitment Platform — Production Deployment Script
#
# WHAT IT DOES (in order):
#   1.  Verify prerequisites (AWS CLI, Docker, git)
#   2.  Build frontend assets (vite build → frontend/dist/)
#   3.  Build Docker images (backend, frontend, worker)
#   4.  Tag images with git SHA and optional VERSION
#   5.  Authenticate and push images to AWS ECR
#   6.  Run database migrations safely (prisma migrate deploy)
#   7.  Register new ECS task definition revisions
#   8.  Update ECS services to use the new task definitions
#   9.  Wait for ECS rolling deployments to complete
#   10. Verify health checks on all services
#   11. Print deployment summary
#
# WHAT IT NEVER DOES:
#   - prisma migrate reset         (destructive — would wipe production data)
#   - prisma db push               (bypasses migration history)
#   - docker run --rm               with shell that alters data
#
# PREREQUISITES:
#   export AWS_ACCOUNT_ID=123456789012
#   export AWS_REGION=ap-south-1
#   export ALB_DNS=your-alb-xxxxxxxxx.ap-south-1.elb.amazonaws.com
#   # Optional version tag:
#   export VERSION=v1.2.0
#
# USAGE:
#   bash scripts/deploy.sh
#
# ROLLBACK:
#   bash scripts/rollback.sh <git-sha>
# =============================================================================

set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:?ERROR: export AWS_ACCOUNT_ID=123456789012}"
AWS_REGION="${AWS_REGION:-ap-south-1}"
ECR_BASE="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
CLUSTER="${CLUSTER:-recruitment-cluster-production}"
ALB_DNS="${ALB_DNS:-}"   # Set this to verify health checks after deploy

GIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "no-git")
VERSION="${VERSION:-}"
DEPLOY_TAG="git-${GIT_SHA}"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Colours
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()    { echo -e "${GREEN}▶  $*${NC}"; }
warn()    { echo -e "${YELLOW}⚠   $*${NC}"; }
error()   { echo -e "${RED}❌  $*${NC}" >&2; exit 1; }
success() { echo -e "${GREEN}✅  $*${NC}"; }

echo "============================================================"
echo "  Recruitment Platform — Production Deployment"
echo "  Git SHA    : ${GIT_SHA}"
echo "  Deploy tag : ${DEPLOY_TAG}"
echo "  Version    : ${VERSION:-(none)}"
echo "  Cluster    : ${CLUSTER}"
echo "  ECR        : ${ECR_BASE}"
echo "  Started    : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "============================================================"
echo ""

# ── Step 1: Prerequisites ─────────────────────────────────────────────────────
info "Checking prerequisites..."
command -v aws    >/dev/null 2>&1 || error "AWS CLI not found. Install: https://aws.amazon.com/cli/"
command -v docker >/dev/null 2>&1 || error "Docker not found. Install: https://docs.docker.com/get-docker/"
command -v git    >/dev/null 2>&1 || error "git not found."
aws sts get-caller-identity --region "${AWS_REGION}" > /dev/null \
  || error "AWS credentials not configured. Run: aws configure"
success "Prerequisites OK"

# ── Step 2: Build frontend ────────────────────────────────────────────────────
info "Building React frontend (vite build)..."
cd "${PROJECT_ROOT}/frontend"
npm ci --silent
npm run build
test -f dist/index.html || error "Frontend build failed — dist/index.html missing"
cd "${PROJECT_ROOT}"
success "Frontend built → frontend/dist/"

# ── Step 3 & 4: Build and tag Docker images ───────────────────────────────────
info "Authenticating Docker to ECR..."
aws ecr get-login-password --region "${AWS_REGION}" \
  | docker login --username AWS --password-stdin "${ECR_BASE}"
success "Docker authenticated to ECR"

build_and_push() {
  local SERVICE="$1"
  local REPO="${ECR_BASE}/recruitment-${SERVICE}"

  info "Building Docker image: ${SERVICE}..."
  if [[ "${SERVICE}" == "worker" ]]; then
    docker build --file "${PROJECT_ROOT}/worker/Dockerfile" \
      --tag "recruitment-${SERVICE}:${DEPLOY_TAG}" \
      "${PROJECT_ROOT}"
  else
    docker build --file "${PROJECT_ROOT}/${SERVICE}/Dockerfile" \
      --tag "recruitment-${SERVICE}:${DEPLOY_TAG}" \
      "${PROJECT_ROOT}/${SERVICE}"
  fi

  docker tag "recruitment-${SERVICE}:${DEPLOY_TAG}" "${REPO}:${DEPLOY_TAG}"
  docker tag "recruitment-${SERVICE}:${DEPLOY_TAG}" "${REPO}:latest"
  [[ -n "${VERSION}" ]] && docker tag "recruitment-${SERVICE}:${DEPLOY_TAG}" "${REPO}:${VERSION}"

  info "Pushing ${SERVICE} to ECR..."
  docker push "${REPO}:${DEPLOY_TAG}"
  docker push "${REPO}:latest"
  [[ -n "${VERSION}" ]] && docker push "${REPO}:${VERSION}"
  success "Pushed: ${REPO}:${DEPLOY_TAG}"

  docker rmi "recruitment-${SERVICE}:${DEPLOY_TAG}" 2>/dev/null || true
}

build_and_push backend
build_and_push frontend
build_and_push worker

# ── Step 5: Run database migrations ──────────────────────────────────────────
# Uses `prisma migrate deploy` — SAFE for production.
# This ONLY applies pending migrations; it never resets or drops data.
info "Running database migrations (prisma migrate deploy)..."
if [[ -z "${DATABASE_URL:-}" ]]; then
  warn "DATABASE_URL not set — skipping migration step."
  warn "Run manually: cd backend && npx prisma migrate deploy"
else
  cd "${PROJECT_ROOT}/backend"
  npx prisma migrate deploy
  cd "${PROJECT_ROOT}"
  success "Database migrations applied"
fi

# ── Step 6: Update ECS task definitions ──────────────────────────────────────
update_task_def() {
  local FAMILY="$1"
  local SERVICE="$2"
  local REPO="${ECR_BASE}/recruitment-${SERVICE}"
  local TASK_DEF_FILE="${PROJECT_ROOT}/infra/aws/ecs/task-def-${SERVICE}.json"

  info "Registering new task definition: ${FAMILY}..."

  # Get current task definition and update the image tag
  CURRENT=$(aws ecs describe-task-definition \
    --task-definition "${FAMILY}" \
    --region "${AWS_REGION}" \
    --query 'taskDefinition' \
    --output json 2>/dev/null || echo "")

  if [[ -z "${CURRENT}" ]]; then
    warn "Task definition ${FAMILY} not found — register it first:"
    warn "  aws ecs register-task-definition --cli-input-json file://${TASK_DEF_FILE}"
    return 0
  fi

  # Update the image URI to the new tag and register a new revision
  NEW_DEF=$(echo "${CURRENT}" \
    | python3 -c "
import json, sys
d = json.load(sys.stdin)
for c in d.get('containerDefinitions', []):
    base = c['image'].rsplit(':', 1)[0]
    c['image'] = base + ':${DEPLOY_TAG}'
# Remove fields that cannot be in register request
for k in ['taskDefinitionArn','revision','status','requiresAttributes',
          'compatibilities','registeredAt','registeredBy']:
    d.pop(k, None)
print(json.dumps(d))
")

  NEW_ARN=$(echo "${NEW_DEF}" \
    | aws ecs register-task-definition \
        --cli-input-json file:///dev/stdin \
        --region "${AWS_REGION}" \
        --query 'taskDefinition.taskDefinitionArn' \
        --output text)

  success "Registered: ${NEW_ARN}"
  echo "${NEW_ARN}"
}

BACKEND_ARN=$(update_task_def "recruitment-backend" "backend")
WORKER_ARN=$(update_task_def  "recruitment-worker"  "worker")

# ── Step 7: Deploy ECS services ───────────────────────────────────────────────
deploy_service() {
  local SERVICE_NAME="$1"
  local TASK_DEF_ARN="$2"

  [[ -z "${TASK_DEF_ARN}" ]] && { warn "Skipping ${SERVICE_NAME} — no task def ARN"; return 0; }

  info "Updating ECS service: ${SERVICE_NAME}..."
  aws ecs update-service \
    --cluster         "${CLUSTER}" \
    --service         "${SERVICE_NAME}" \
    --task-definition "${TASK_DEF_ARN}" \
    --force-new-deployment \
    --region          "${AWS_REGION}" \
    > /dev/null
  success "Deployment started: ${SERVICE_NAME}"
}

deploy_service "recruitment-backend" "${BACKEND_ARN}"
deploy_service "recruitment-worker"  "${WORKER_ARN}"

# ── Step 8: Wait for deployments to stabilise ─────────────────────────────────
wait_stable() {
  local SERVICE_NAME="$1"
  info "Waiting for ${SERVICE_NAME} to stabilise (max 10 min)..."
  if aws ecs wait services-stable \
    --cluster "${CLUSTER}" \
    --services "${SERVICE_NAME}" \
    --region "${AWS_REGION}"; then
    success "${SERVICE_NAME} is stable"
  else
    error "${SERVICE_NAME} did not stabilise — check ECS console and CloudWatch logs"
  fi
}

wait_stable "recruitment-backend"
wait_stable "recruitment-worker"

# ── Step 9: Verify health checks ──────────────────────────────────────────────
if [[ -n "${ALB_DNS}" ]]; then
  info "Verifying health endpoints via ALB..."
  sleep 15   # Allow ALB to register new targets

  check_endpoint() {
    local URL="$1"
    local EXPECTED_STATUS="$2"
    local STATUS
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "${URL}" 2>/dev/null || echo "000")
    if [[ "${STATUS}" == "${EXPECTED_STATUS}" ]]; then
      success "  ${URL} → HTTP ${STATUS}"
    else
      warn    "  ${URL} → HTTP ${STATUS} (expected ${EXPECTED_STATUS})"
    fi
  }

  check_endpoint "http://${ALB_DNS}/health/live"  "200"
  check_endpoint "http://${ALB_DNS}/health/ready" "200"
  check_endpoint "http://${ALB_DNS}/"             "200"
else
  warn "ALB_DNS not set — skipping remote health checks"
  warn "  Set: export ALB_DNS=<your-alb-dns-name>"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "============================================================"
success "Deployment complete!"
echo ""
echo "  Git SHA    : ${GIT_SHA}"
echo "  Deploy tag : ${DEPLOY_TAG}"
echo "  Finished   : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo ""
echo "  CloudWatch Logs:"
echo "    Backend : /ecs/recruitment-backend"
echo "    Worker  : /ecs/recruitment-worker"
echo ""
echo "  To rollback to previous version:"
echo "    bash scripts/rollback.sh <previous-git-sha>"
echo "============================================================"
