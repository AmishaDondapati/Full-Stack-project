#!/usr/bin/env bash
# =============================================================================
# ECR Image Build, Tag, and Push Script  (Linux / macOS / WSL)
#
# WHAT IT DOES:
#   1. Authenticates Docker to AWS ECR
#   2. Builds production images: backend, frontend, worker
#   3. Tags each image:  latest  +  git-<sha>  +  optional VERSION
#   4. Pushes all tags to ECR
#
# PREREQUISITES:
#   - AWS CLI installed  (https://docs.aws.amazon.com/cli/latest/userguide/install-cliv2.html)
#   - AWS CLI configured (aws configure  OR  IAM role on the build machine)
#   - Docker running
#   - ECR repos created  (run infra/aws/ecr-create-repos.sh once)
#   - IAM permissions:   ecr:GetAuthorizationToken
#                        ecr:BatchCheckLayerAvailability
#                        ecr:PutImage
#                        ecr:InitiateLayerUpload
#                        ecr:UploadLayerPart
#                        ecr:CompleteLayerUpload
#
# USAGE:
#   export AWS_ACCOUNT_ID=123456789012
#   export AWS_REGION=ap-south-1
#   bash infra/aws/ecr-push.sh
#
#   # With explicit version tag:
#   VERSION=v1.2.0 bash infra/aws/ecr-push.sh
#
#   # Build only backend:
#   SERVICES=backend bash infra/aws/ecr-push.sh
#
# NEVER hardcode AWS credentials here — always use env vars or IAM roles.
# =============================================================================

set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:?ERROR: export AWS_ACCOUNT_ID=<your-12-digit-account-id>}"
AWS_REGION="${AWS_REGION:-ap-south-1}"
ECR_BASE="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

GIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "no-git")
VERSION="${VERSION:-}"
SERVICES="${SERVICES:-backend frontend worker}"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "============================================================"
echo "  Recruitment Platform — ECR Build & Push"
echo "  Account : ${AWS_ACCOUNT_ID}"
echo "  Region  : ${AWS_REGION}"
echo "  ECR     : ${ECR_BASE}"
echo "  Git SHA : ${GIT_SHA}"
echo "  Version : ${VERSION:-(none)}"
echo "  Services: ${SERVICES}"
echo "  Root    : ${PROJECT_ROOT}"
echo "============================================================"

# ── Step 1: Authenticate Docker to ECR ───────────────────────────────────────
echo ""
echo "▶  Authenticating Docker to ECR..."
aws ecr get-login-password --region "${AWS_REGION}" \
  | docker login --username AWS --password-stdin "${ECR_BASE}"
echo "✅  Docker authenticated to ECR"

# ── Helper: build + tag + push one service ───────────────────────────────────
push_service() {
  local SERVICE="$1"
  local REPO="${ECR_BASE}/recruitment-${SERVICE}"

  echo ""
  echo "────────────────────────────────────────────────────────────"
  echo "  Building: ${SERVICE}"
  echo "────────────────────────────────────────────────────────────"

  if [[ "${SERVICE}" == "worker" ]]; then
    # Worker Dockerfile requires project root as build context
    docker build \
      --file  "${PROJECT_ROOT}/worker/Dockerfile" \
      --tag   "recruitment-${SERVICE}:build" \
      "${PROJECT_ROOT}"
  else
    docker build \
      --file  "${PROJECT_ROOT}/${SERVICE}/Dockerfile" \
      --tag   "recruitment-${SERVICE}:build" \
      "${PROJECT_ROOT}/${SERVICE}"
  fi

  echo "✅  Build done: ${SERVICE}"

  # Tag: latest
  docker tag "recruitment-${SERVICE}:build" "${REPO}:latest"
  # Tag: git-<sha>  ← immutable, use this for ECS task definitions
  docker tag "recruitment-${SERVICE}:build" "${REPO}:git-${GIT_SHA}"
  # Tag: explicit version if provided
  if [[ -n "${VERSION}" ]]; then
    docker tag "recruitment-${SERVICE}:build" "${REPO}:${VERSION}"
  fi

  echo "▶  Pushing to ECR..."
  docker push "${REPO}:latest"
  docker push "${REPO}:git-${GIT_SHA}"
  if [[ -n "${VERSION}" ]]; then
    docker push "${REPO}:${VERSION}"
    echo "   ✅  ${REPO}:${VERSION}"
  fi
  echo "   ✅  ${REPO}:git-${GIT_SHA}"
  echo "   ✅  ${REPO}:latest"

  # Clean local intermediate tag
  docker rmi "recruitment-${SERVICE}:build" 2>/dev/null || true
}

# ── Step 2: Build and push all services ──────────────────────────────────────
for SERVICE in ${SERVICES}; do
  push_service "${SERVICE}"
done

# ── Summary ──────────────────────────────────────────────────────────────────
echo ""
echo "============================================================"
echo "  ✅  All images pushed successfully"
echo ""
echo "  Immutable tag to use in ECS Task Definitions:"
echo "    ${ECR_BASE}/recruitment-backend:git-${GIT_SHA}"
echo "    ${ECR_BASE}/recruitment-frontend:git-${GIT_SHA}"
echo "    ${ECR_BASE}/recruitment-worker:git-${GIT_SHA}"
echo ""
echo "  Next step:"
echo "    VERSION=git-${GIT_SHA} bash infra/aws/ecs-deploy.sh"
echo "============================================================"
