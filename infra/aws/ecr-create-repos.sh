#!/usr/bin/env bash
# =============================================================================
# Create ECR Repositories (one-time setup)
#
# Run this ONCE before your first deployment.
# Safe to re-run — repositories that already exist are skipped.
#
# USAGE:
#   export AWS_ACCOUNT_ID=123456789012
#   export AWS_REGION=ap-south-1
#   bash infra/aws/ecr-create-repos.sh
# =============================================================================

set -euo pipefail

AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:?ERROR: export AWS_ACCOUNT_ID=<your-12-digit-account-id>}"
AWS_REGION="${AWS_REGION:-ap-south-1}"

REPOS=("recruitment-backend" "recruitment-frontend" "recruitment-worker")

echo "Creating ECR repositories in ${AWS_REGION}..."

for REPO in "${REPOS[@]}"; do
  if aws ecr describe-repositories \
       --repository-names "${REPO}" \
       --region "${AWS_REGION}" \
       --output text > /dev/null 2>&1; then
    echo "  SKIP (exists): ${REPO}"
  else
    aws ecr create-repository \
      --repository-name "${REPO}" \
      --region "${AWS_REGION}" \
      --image-scanning-configuration scanOnPush=true \
      --image-tag-mutability MUTABLE \
      --output text > /dev/null
    echo "  CREATED: ${REPO}"
  fi
done

echo ""
echo "ECR Base URL:"
echo "  ${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
echo ""
echo "Repository URIs:"
for REPO in "${REPOS[@]}"; do
  echo "  ${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${REPO}"
done
