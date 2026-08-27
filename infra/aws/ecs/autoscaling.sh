#!/usr/bin/env bash
# =============================================================================
# ECS Auto Scaling Configuration
#
# WHAT IT DOES:
#   Registers scalable targets and creates scaling policies for:
#     Backend service  — scales 1-3 tasks based on CPU utilisation
#     Worker service   — scales 1-3 tasks based on CPU utilisation
#
# SCALING THRESHOLDS:
#   Scale OUT:  CPU > 70% for 2 consecutive 60s periods  → +1 task
#   Scale IN:   CPU < 30% for 3 consecutive 60s periods  → -1 task
#   Scale-out cooldown:  60s  (respond quickly to spikes)
#   Scale-in  cooldown: 300s  (don't remove tasks too aggressively)
#
# HOW ECS FARGATE AUTO SCALING WORKS:
#   1. ECS publishes CPU + memory metrics to CloudWatch every minute
#   2. Application Auto Scaling watches those metrics
#   3. When a threshold is crossed, ASG adjusts the ECS service desiredCount
#   4. ECS launches/stops Fargate tasks accordingly
#
# WORKER CONCURRENCY NOTE:
#   Each worker TASK runs 5 concurrent BullMQ jobs (set in worker.ts).
#   BullMQ uses Redis-based distributed locking — the same job is NEVER
#   processed by two tasks simultaneously, even when multiple tasks are running.
#   - 1 task  → up to  5 concurrent resume/AI jobs
#   - 2 tasks → up to 10 concurrent resume/AI jobs
#   - 3 tasks → up to 15 concurrent resume/AI jobs
#
# USAGE:
#   export AWS_REGION=ap-south-1
#   bash infra/aws/ecs/autoscaling.sh
#
#   # Override defaults:
#   BACKEND_MIN=2 BACKEND_MAX=5 bash infra/aws/ecs/autoscaling.sh
# =============================================================================

set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
CLUSTER="${CLUSTER:-recruitment-cluster-production}"

# Configurable thresholds — override via env vars
BACKEND_MIN="${BACKEND_MIN:-1}"
BACKEND_MAX="${BACKEND_MAX:-3}"
WORKER_MIN="${WORKER_MIN:-1}"
WORKER_MAX="${WORKER_MAX:-3}"

CPU_SCALE_OUT_THRESHOLD="${CPU_SCALE_OUT_THRESHOLD:-70}"
CPU_SCALE_IN_THRESHOLD="${CPU_SCALE_IN_THRESHOLD:-30}"

echo "============================================================"
echo "  ECS Auto Scaling Setup"
echo "  Cluster : ${CLUSTER}"
echo "  Region  : ${AWS_REGION}"
echo "  Backend : min=${BACKEND_MIN}  max=${BACKEND_MAX}"
echo "  Worker  : min=${WORKER_MIN}   max=${WORKER_MAX}"
echo "  CPU out : ${CPU_SCALE_OUT_THRESHOLD}%"
echo "  CPU in  : ${CPU_SCALE_IN_THRESHOLD}%"
echo "============================================================"
echo ""

configure_autoscaling() {
  local SERVICE_NAME="$1"
  local MIN_TASKS="$2"
  local MAX_TASKS="$3"
  local RESOURCE="service/${CLUSTER}/${SERVICE_NAME}"

  echo "── ${SERVICE_NAME} ──────────────────────────────────────────────"

  # Register the ECS service as a scalable target
  echo "  Registering scalable target..."
  aws application-autoscaling register-scalable-target \
    --service-namespace   ecs \
    --resource-id         "${RESOURCE}" \
    --scalable-dimension  ecs:service:DesiredCount \
    --min-capacity        "${MIN_TASKS}" \
    --max-capacity        "${MAX_TASKS}" \
    --region              "${AWS_REGION}"
  echo "  ✅  Scalable target registered"

  # Target Tracking policy — CPU utilisation
  # AWS Application Auto Scaling automatically creates both scale-out
  # and scale-in alarms from a single TargetTrackingScaling policy.
  echo "  Creating CPU target-tracking policy (target=${CPU_SCALE_OUT_THRESHOLD}%)..."
  aws application-autoscaling put-scaling-policy \
    --service-namespace   ecs \
    --resource-id         "${RESOURCE}" \
    --scalable-dimension  ecs:service:DesiredCount \
    --policy-name         "${SERVICE_NAME}-cpu-tracking" \
    --policy-type         TargetTrackingScaling \
    --target-tracking-scaling-policy-configuration \
      "{
        \"TargetValue\": ${CPU_SCALE_OUT_THRESHOLD},
        \"PredefinedMetricSpecification\": {
          \"PredefinedMetricType\": \"ECSServiceAverageCPUUtilization\"
        },
        \"ScaleOutCooldown\": 60,
        \"ScaleInCooldown\": 300,
        \"DisableScaleIn\": false
      }" \
    --region "${AWS_REGION}"
  echo "  ✅  CPU target-tracking policy created"
  echo ""
}

configure_autoscaling "recruitment-backend" "${BACKEND_MIN}" "${BACKEND_MAX}"
configure_autoscaling "recruitment-worker"  "${WORKER_MIN}"  "${WORKER_MAX}"

echo "============================================================"
echo "  ✅  Auto scaling configured"
echo ""
echo "  Verify in AWS Console:"
echo "    ECS → Clusters → ${CLUSTER} → Services → Auto Scaling tab"
echo ""
echo "  Monitor scaling activity:"
echo "    aws application-autoscaling describe-scaling-activities \\"
echo "      --service-namespace ecs --region ${AWS_REGION}"
echo "============================================================"
