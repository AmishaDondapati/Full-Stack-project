#!/usr/bin/env bash
# =============================================================================
# Recruitment Platform — Rollback Script
#
# WHAT IT DOES:
#   Redeploys a previous Docker image tag to ECS services.
#   Does NOT touch the database — migrations are forward-only.
#
# STRATEGY:
#   Every deployment tags images with git-<sha> (immutable).
#   To rollback, you provide the git SHA of the version you want.
#   This script updates ECS services to use images with that tag.
#
# PREREQUISITES:
#   export AWS_ACCOUNT_ID=123456789012
#   export AWS_REGION=ap-south-1
#
# USAGE:
#   bash scripts/rollback.sh <git-sha>
#
#   # Example:
#   bash scripts/rollback.sh a1b2c3d
#
# ROLLBACK FLOW:
#   Production v2 (broken)
#        ↓
#   bash scripts/rollback.sh <v1-sha>
#        ↓
#   ECS registers task defs with images tagged git-<v1-sha>
#        ↓
#   Rolling update starts — v1 tasks replace v2 tasks
#        ↓
#   ECS waits for new tasks to pass health checks
#        ↓
#   v2 tasks are drained and stopped
#        ↓
#   Production v1 restored
#
# DATABASE NOTE:
#   This script does NOT run database migrations.
#   If v2 added a schema migration that v1 is incompatible with,
#   you must assess the schema rollback separately.
#   In most cases, Prisma migrations are backward-compatible (additive only).
# =============================================================================

set -euo pipefail

ROLLBACK_SHA="${1:?ERROR: Provide the git SHA to rollback to. Usage: bash scripts/rollback.sh <sha>}"

AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:?ERROR: export AWS_ACCOUNT_ID=123456789012}"
AWS_REGION="${AWS_REGION:-ap-south-1}"
ECR_BASE="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
CLUSTER="${CLUSTER:-recruitment-cluster-production}"
ROLLBACK_TAG="git-${ROLLBACK_SHA}"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()    { echo -e "${GREEN}▶  $*${NC}"; }
warn()    { echo -e "${YELLOW}⚠   $*${NC}"; }
error()   { echo -e "${RED}❌  $*${NC}" >&2; exit 1; }
success() { echo -e "${GREEN}✅  $*${NC}"; }

echo "============================================================"
echo "  Recruitment Platform — ROLLBACK"
echo "  Target SHA : ${ROLLBACK_SHA}"
echo "  Image tag  : ${ROLLBACK_TAG}"
echo "  Cluster    : ${CLUSTER}"
echo "  Started    : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "============================================================"
echo ""
warn "This will rollback ECS services to image tag: ${ROLLBACK_TAG}"
warn "Database migrations will NOT be reversed."
echo ""
read -rp "Type 'yes' to confirm rollback: " CONFIRM
[[ "${CONFIRM}" == "yes" ]] || { echo "Rollback cancelled."; exit 0; }

# ── Verify the rollback image exists in ECR ───────────────────────────────────
info "Verifying rollback image exists in ECR..."
for SERVICE in backend worker; do
  REPO="${ECR_BASE}/recruitment-${SERVICE}"
  if aws ecr describe-images \
    --repository-name "recruitment-${SERVICE}" \
    --image-ids       imageTag="${ROLLBACK_TAG}" \
    --region          "${AWS_REGION}" \
    > /dev/null 2>&1; then
    success "  Found: ${REPO}:${ROLLBACK_TAG}"
  else
    error "Image NOT found in ECR: ${REPO}:${ROLLBACK_TAG}"
  fi
done

# ── Register task definitions pointing to rollback images ────────────────────
rollback_task_def() {
  local FAMILY="$1"
  local SERVICE="$2"
  local REPO="${ECR_BASE}/recruitment-${SERVICE}"

  info "Registering rollback task definition: ${FAMILY} → ${ROLLBACK_TAG}..."

  CURRENT=$(aws ecs describe-task-definition \
    --task-definition "${FAMILY}" \
    --region "${AWS_REGION}" \
    --query 'taskDefinition' \
    --output json 2>/dev/null || echo "")

  [[ -z "${CURRENT}" ]] && error "Task definition ${FAMILY} not found in ECS"

  NEW_DEF=$(echo "${CURRENT}" \
    | python3 -c "
import json, sys
d = json.load(sys.stdin)
for c in d.get('containerDefinitions', []):
    base = c['image'].rsplit(':', 1)[0]
    c['image'] = base + ':${ROLLBACK_TAG}'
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

  success "Registered rollback task def: ${NEW_ARN}"
  echo "${NEW_ARN}"
}

BACKEND_ARN=$(rollback_task_def "recruitment-backend" "backend")
WORKER_ARN=$(rollback_task_def  "recruitment-worker"  "worker")

# ── Update ECS services ───────────────────────────────────────────────────────
rollback_service() {
  local SERVICE_NAME="$1"
  local TASK_DEF_ARN="$2"

  info "Rolling back ECS service: ${SERVICE_NAME}..."
  aws ecs update-service \
    --cluster         "${CLUSTER}" \
    --service         "${SERVICE_NAME}" \
    --task-definition "${TASK_DEF_ARN}" \
    --force-new-deployment \
    --region          "${AWS_REGION}" \
    > /dev/null
  success "Rollback started: ${SERVICE_NAME}"
}

rollback_service "recruitment-backend" "${BACKEND_ARN}"
rollback_service "recruitment-worker"  "${WORKER_ARN}"

# ── Wait for stabilisation ────────────────────────────────────────────────────
wait_stable() {
  local SERVICE_NAME="$1"
  info "Waiting for ${SERVICE_NAME} to stabilise..."
  if aws ecs wait services-stable \
    --cluster  "${CLUSTER}" \
    --services "${SERVICE_NAME}" \
    --region   "${AWS_REGION}"; then
    success "${SERVICE_NAME} is stable"
  else
    error "${SERVICE_NAME} did not stabilise — check ECS console"
  fi
}

wait_stable "recruitment-backend"
wait_stable "recruitment-worker"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "============================================================"
success "Rollback complete!"
echo ""
echo "  Rolled back to : git-${ROLLBACK_SHA}"
echo "  Finished       : $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo ""
echo "  Verify the rollback:"
echo "    curl http://<ALB_DNS>/health/live"
echo "    curl http://<ALB_DNS>/health/ready"
echo ""
echo "  CloudWatch Logs:"
echo "    /ecs/recruitment-backend"
echo "    /ecs/recruitment-worker"
echo "============================================================"
