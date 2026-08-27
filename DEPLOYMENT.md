# Recruitment Platform — Production Deployment Guide

> Local development works exactly as before — nothing was removed or changed in the running application.  
> All files added here are purely infrastructure additions.

---

## Table of Contents

1. [Final Architecture](#1-final-architecture)
2. [What Was Added](#2-what-was-added)
3. [Local Development (unchanged)](#3-local-development-unchanged)
4. [Docker — Local Production Test](#4-docker--local-production-test)
5. [AWS Account Prerequisites](#5-aws-account-prerequisites)
6. [ECR — Container Registry](#6-ecr--container-registry)
7. [Infrastructure Deploy (CloudFormation)](#7-infrastructure-deploy-cloudformation)
8. [IAM Roles](#8-iam-roles)
9. [Security Groups](#9-security-groups)
10. [Secrets Manager](#10-secrets-manager)
11. [RDS PostgreSQL](#11-rds-postgresql)
12. [ElastiCache Redis](#12-elasticache-redis)
13. [ECS Task Definitions and Services](#13-ecs-task-definitions-and-services)
14. [Auto Scaling](#14-auto-scaling)
15. [Application Load Balancer and WebSocket](#15-application-load-balancer-and-websocket)
16. [Cloudflare CDN](#16-cloudflare-cdn)
17. [HTTPS Setup](#17-https-setup)
18. [Deploying New Versions](#18-deploying-new-versions)
19. [Health Checks](#19-health-checks)
20. [Rollback](#20-rollback)
21. [CloudWatch Logging and Monitoring](#21-cloudwatch-logging-and-monitoring)
22. [Environment Variables Reference](#22-environment-variables-reference)
23. [Troubleshooting](#23-troubleshooting)
24. [Cost Awareness](#24-cost-awareness)
25. [Concept Checklist](#25-concept-checklist)

---

## 1. Final Architecture

```
                           USERS
                             |
                             ↓
                        CLOUDFLARE
                       /           \
                      ↓             ↓
               Static Assets      API / WS
               (CDN cached)         ↓
                                AWS ALB (HTTPS 443)
                                     |
                                     ↓
                               ECS FARGATE
                          ┌──────────┼──────────┐
                          ↓          ↓          ↓
                      Backend 1  Backend 2  Backend 3
                      (port 5000 each, serves React + API + WS)
                          |          |          |
                          └──────────┼──────────┘
                                     |
                     ┌───────────────┼───────────────┐
                     ↓               ↓               ↓
                 RDS Postgres   ElastiCache Redis   S3 (resumes)
                                     ↓
                                   BullMQ
                                     |
                               ┌─────┴─────┐
                               ↓           ↓
                           Worker 1    Worker 2
                      (ECS Fargate, no inbound port)
```

### AWS Services and why each is used

| Service | Role | Why |
|---------|------|-----|
| ECR | Docker image registry | Natively integrated with ECS; supports image scanning |
| ECS Fargate | Container runtime | No server management; pay per vCPU/memory per second |
| ALB | Load balancer | Routes HTTPS + WebSocket to ECS tasks; health checks |
| ACM | TLS certificate | Free HTTPS certificates; renews automatically |
| RDS PostgreSQL | Managed database | Automated backups, Multi-AZ, no filesystem risk |
| ElastiCache Redis | Managed Redis | Persistent cache + BullMQ broker; no container data loss |
| CloudWatch | Logs + metrics + alarms | Built into ECS; no extra agents needed |
| Secrets Manager | Secret storage | Injects secrets at container start; no secrets in images |
| IAM | Access control | Least-privilege roles for ECS agent and application |
| S3 | File storage | Durable object storage for uploaded resumes |
| Cloudflare | CDN + DDoS protection | Caches static assets; free tier; hides ALB IP |

---

## 2. What Was Added

### Files created (infrastructure only — no application code changed)

```
backend/
  Dockerfile                  ← Multi-stage production image (node:20-alpine)
  .dockerignore

frontend/
  Dockerfile                  ← Multi-stage: Vite builder → Nginx server
  nginx.conf                  ← SPA routing + cache headers + security headers
  .dockerignore

worker/
  Dockerfile                  ← Multi-stage production image (build context = root)

.dockerignore                 ← Root .dockerignore for worker root-context builds
docker-compose.prod.yml       ← Full stack local production test

.env.development              ← Local dev reference (no real secrets)
.env.production               ← Production template (fill in real values; NOT committed)
.env.example                  ← Full variable documentation (safe to commit)

backend/src/routes/health.ts  ← MODIFIED: added GET /health/ready readiness probe
backend/src/config/env.ts     ← MODIFIED: production-mandatory checks + clear error messages

infra/aws/
  ecr-create-repos.sh         ← One-time ECR repository creation
  ecr-push.sh                 ← Linux/macOS: build + tag + push all images
  ecr-push.bat                ← Windows: build + tag + push all images
  ecs/
    task-def-backend.json     ← ECS task definition (backend, 512 CPU, 1024 MB)
    task-def-frontend.json    ← ECS task definition (frontend Nginx, 256 CPU, 512 MB)
    task-def-worker.json      ← ECS task definition (worker, 512 CPU, 1024 MB)
    service-backend.json      ← ECS service with ALB + rolling deploy + circuit breaker
    service-worker.json       ← ECS service (no ALB; queue consumer only)
    autoscaling.sh            ← Register auto scaling: CPU 70% scale-out, 30% scale-in
  iam/
    ecs-execution-role.json   ← Trust policy for ECS execution role
    execution-role-secrets-policy.json  ← Secrets Manager read access
    ecs-task-role.json        ← Trust policy for ECS task role
    task-role-app-policy.json ← S3 + CloudWatch permissions for application
  cloudformation/
    infrastructure.yml        ← VPC, subnets, security groups, ALB, ECS cluster, log groups

scripts/
  deploy.sh                   ← Full deployment pipeline (build → push → migrate → deploy)
  rollback.sh                 ← Redeploy a previous git-<sha> image tag

DEPLOYMENT.md                 ← This file
```

### Files modified (minimal, backward-compatible)

| File | Change | Impact |
|------|--------|--------|
| `backend/src/routes/health.ts` | Added `GET /health/ready` | New endpoint; existing `/health` and `/health/live` unchanged |
| `backend/src/config/env.ts` | Added production secret validation | Dev still works; only throws in production with weak secrets |
| `worker/package.json` | Fixed `start` script: `dist/worker.ts` → `dist/worker.js` | Bug fix; dev mode unchanged |

---

## 3. Local Development (unchanged)

```bash
# Terminal 1 — Redis
docker compose up -d redis

# Terminal 2 — Backend
cd backend && npm run dev

# Terminal 3 — Worker (optional)
cd worker && npm run dev

# Terminal 4 — Frontend dev server (optional)
cd frontend && npm run dev

# Open
start http://localhost:5000
```

Health endpoints work locally:
```
GET /health        → full status (api + database + redis)
GET /health/live   → liveness probe (lightweight)
GET /health/ready  → readiness probe (DB + Redis)
```

---

## 4. Docker — Local Production Test

Tests the full containerised stack on your machine before AWS.

**Prerequisites:** Docker Desktop running.

```bash
# Step 1 — Copy production env template
cp .env.production .env.prod.local
# Edit .env.prod.local: set POSTGRES_PASSWORD, JWT_SECRET, REFRESH_TOKEN_SECRET

# Step 2 — Build and start everything
docker compose -f docker-compose.prod.yml --env-file .env.prod.local up --build -d

# Step 3 — Verify
curl http://localhost:5000/health
curl http://localhost:5000/health/ready

# Step 4 — Logs
docker compose -f docker-compose.prod.yml logs -f backend
docker compose -f docker-compose.prod.yml logs -f worker

# Step 5 — Stop
docker compose -f docker-compose.prod.yml down

# Step 6 — Destroy all data (volumes)
docker compose -f docker-compose.prod.yml down -v
```

**Services started by docker-compose.prod.yml:**

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| postgres | postgres:16-alpine | internal | Local DB (replaced by RDS on AWS) |
| redis | redis:7.2-alpine | internal | Local Redis (replaced by ElastiCache on AWS) |
| migrate | recruitment-backend | none | Runs `prisma migrate deploy` then exits |
| backend | recruitment-backend | 5000→host | Express + WS + React frontend |
| worker | recruitment-worker | none | BullMQ job processor |

---

## 5. AWS Account Prerequisites

```bash
# Install AWS CLI
# https://docs.aws.amazon.com/cli/latest/userguide/install-cliv2.html

# Configure (enter your Access Key, Secret Key, region, output format)
aws configure

# Verify
aws sts get-caller-identity
```

Set environment variables for all scripts:
```bash
export AWS_ACCOUNT_ID=123456789012   # Your 12-digit AWS account ID
export AWS_REGION=ap-south-1        # Your preferred region
```

---

## 6. ECR — Container Registry

### One-time: create repositories

```bash
bash infra/aws/ecr-create-repos.sh
```

Creates:
- `recruitment-backend`
- `recruitment-frontend`  
- `recruitment-worker`

### Build and push images

**Linux / macOS / WSL:**
```bash
export AWS_ACCOUNT_ID=123456789012
export AWS_REGION=ap-south-1
export VERSION=v1.0.0          # optional

bash infra/aws/ecr-push.sh
```

**Windows CMD:**
```bat
set AWS_ACCOUNT_ID=123456789012
set AWS_REGION=ap-south-1
infra\aws\ecr-push.bat
```

### Image tag strategy

| Tag | Example | Purpose |
|-----|---------|---------|
| `latest` | `:latest` | Convenience; overwritten each push |
| `git-<sha>` | `:git-a1b2c3d` | **Immutable** — use this in ECS task definitions |
| `v1.0.0` | `:v1.0.0` | Semantic version (optional) |

> Always reference `git-<sha>` in ECS task definitions. `latest` cannot be rolled back safely.

### Manual ECR commands

```bash
# Authenticate
aws ecr get-login-password --region $AWS_REGION \
  | docker login --username AWS --password-stdin \
    $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com

# Build backend
docker build -t recruitment-backend ./backend

# Tag
docker tag recruitment-backend:latest \
  $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/recruitment-backend:git-$(git rev-parse --short HEAD)

# Push
docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/recruitment-backend:git-$(git rev-parse --short HEAD)

# Build worker (build context = project root for Prisma schema access)
docker build -f worker/Dockerfile -t recruitment-worker .
```

---

## 7. Infrastructure Deploy (CloudFormation)

Run once to create: VPC, subnets, security groups, ALB, ECS cluster, CloudWatch log groups.

```bash
# Without HTTPS (HTTP only — suitable for initial testing)
aws cloudformation deploy \
  --template-file infra/aws/cloudformation/infrastructure.yml \
  --stack-name    recruitment-platform \
  --capabilities  CAPABILITY_NAMED_IAM \
  --parameter-overrides Environment=production

# With HTTPS (after creating ACM certificate — see §17)
aws cloudformation deploy \
  --template-file infra/aws/cloudformation/infrastructure.yml \
  --stack-name    recruitment-platform \
  --capabilities  CAPABILITY_NAMED_IAM \
  --parameter-overrides \
      Environment=production \
      CertificateArn=arn:aws:acm:ap-south-1:123456789012:certificate/YOUR-CERT-ID
```

Get the ALB DNS name (point Cloudflare CNAME here):
```bash
aws cloudformation describe-stacks \
  --stack-name recruitment-platform \
  --query 'Stacks[0].Outputs[?OutputKey==`ALBDNSName`].OutputValue' \
  --output text
```

Get subnet and security group IDs for ECS service definitions:
```bash
aws cloudformation describe-stacks \
  --stack-name recruitment-platform \
  --query 'Stacks[0].Outputs' \
  --output table
```

---

## 8. IAM Roles

Two separate roles — each with the minimum permissions required.

### Execution Role (used by ECS agent, not your code)

Allows ECS to: pull images from ECR, write logs to CloudWatch, read secrets from Secrets Manager.

```bash
# Create role
aws iam create-role \
  --role-name recruitment-ecs-execution-role \
  --assume-role-policy-document file://infra/aws/iam/ecs-execution-role.json

# Attach AWS-managed policy for ECR + CloudWatch
aws iam attach-role-policy \
  --role-name recruitment-ecs-execution-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy

# Add Secrets Manager read access
aws iam put-role-policy \
  --role-name recruitment-ecs-execution-role \
  --policy-name recruitment-secrets-read \
  --policy-document file://infra/aws/iam/execution-role-secrets-policy.json
```

### Task Role (used by your application code)

Allows the application to: read/write resumes on S3, push custom metrics to CloudWatch.

```bash
aws iam create-role \
  --role-name recruitment-ecs-task-role \
  --assume-role-policy-document file://infra/aws/iam/ecs-task-role.json

aws iam put-role-policy \
  --role-name recruitment-ecs-task-role \
  --policy-name recruitment-app-permissions \
  --policy-document file://infra/aws/iam/task-role-app-policy.json
```

---

## 9. Security Groups

Created automatically by CloudFormation. Here is what each rule does and why:

| Security Group | Inbound rule | From | Why |
|---------------|-------------|------|-----|
| ALB SG | TCP 80 | 0.0.0.0/0 | Receive HTTP to redirect to HTTPS |
| ALB SG | TCP 443 | 0.0.0.0/0 | Receive HTTPS traffic from users |
| Backend SG | TCP 5000 | ALB SG only | Backend NOT directly reachable from internet |
| Worker SG | (none) | — | Workers pull from Redis; no inbound connections |
| Database SG | TCP 5432 | Backend SG + Worker SG | RDS reachable only from application tiers |
| Redis SG | TCP 6379 | Backend SG + Worker SG | ElastiCache reachable only from application tiers |

---

## 10. Secrets Manager

Store every secret here — they are injected as environment variables at container startup. Nothing is baked into Docker images.

```bash
# Generate strong secrets
openssl rand -base64 64   # For JWT_SECRET, REFRESH_TOKEN_SECRET
openssl rand -hex 32       # For WEBHOOK_SECRET

# Store each secret (run once per secret)
aws secretsmanager create-secret \
  --name recruitment/prod/DATABASE_URL \
  --secret-string "postgresql://postgres:PASSWORD@your-rds-endpoint:5432/recruitment_db" \
  --region $AWS_REGION

aws secretsmanager create-secret \
  --name recruitment/prod/JWT_SECRET \
  --secret-string "$(openssl rand -base64 64)" \
  --region $AWS_REGION

aws secretsmanager create-secret \
  --name recruitment/prod/REFRESH_TOKEN_SECRET \
  --secret-string "$(openssl rand -base64 64)" \
  --region $AWS_REGION

aws secretsmanager create-secret \
  --name recruitment/prod/REDIS_URL \
  --secret-string "redis://your-elasticache-endpoint:6379" \
  --region $AWS_REGION

# Also create for: AI_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, WEBHOOK_SECRET
```

The task definitions reference secrets by ARN — update the ARNs in `task-def-backend.json` and `task-def-worker.json` before registering.

---

## 11. RDS PostgreSQL

### Why not a container

ECS containers are ephemeral — if a task is replaced, a PostgreSQL container loses all data. RDS provides:
- Automated daily backups with point-in-time recovery
- Multi-AZ failover option
- Automated minor version patches
- Encryption at rest and in transit

### Create RDS instance

```bash
aws rds create-db-instance \
  --db-instance-identifier  recruitment-postgres-prod \
  --db-instance-class       db.t3.micro \
  --engine                  postgres \
  --engine-version          16 \
  --master-username         postgres \
  --master-user-password    "CHANGE_ME_strong_password" \
  --allocated-storage       20 \
  --storage-type            gp3 \
  --vpc-security-group-ids  <DATABASE_SG_ID_FROM_CLOUDFORMATION> \
  --db-subnet-group-name    <YOUR_SUBNET_GROUP> \
  --no-publicly-accessible \
  --backup-retention-period 7 \
  --region                  $AWS_REGION
```

### Connection string

```
postgresql://postgres:PASSWORD@your-rds-endpoint.ap-south-1.rds.amazonaws.com:5432/recruitment_db
```

Store in Secrets Manager as `recruitment/prod/DATABASE_URL`.

### Running migrations

The `deploy.sh` script runs `prisma migrate deploy` automatically.  
This is the only safe migration command for production:

```bash
# Safe — applies only pending migrations, never drops data
cd backend && npx prisma migrate deploy

# Check status
cd backend && npx prisma migrate status

# NEVER run in production:
# prisma migrate reset  ← destroys all data
# prisma db push        ← bypasses migration history
```

---

## 12. ElastiCache Redis

### Why not a container

Same reason as RDS — container data is lost on replacement. ElastiCache provides:
- Persistence (AOF/RDB snapshots)
- Automatic failover with cluster mode
- In-VPC networking (never publicly accessible)

### Create ElastiCache cluster

```bash
aws elasticache create-cache-cluster \
  --cache-cluster-id      recruitment-redis-prod \
  --cache-node-type       cache.t3.micro \
  --engine                redis \
  --num-cache-nodes       1 \
  --cache-subnet-group-name <YOUR_SUBNET_GROUP> \
  --security-group-ids    <REDIS_SG_ID_FROM_CLOUDFORMATION> \
  --region                $AWS_REGION
```

### Connection string

```
redis://your-cluster-endpoint.cache.amazonaws.com:6379
```

Store in Secrets Manager as `recruitment/prod/REDIS_URL`.

**Note:** The existing `docker-compose.yml` Redis is unchanged — still used for local development.

---

## 13. ECS Task Definitions and Services

### Edit task definition files

Before registering, replace placeholders in `infra/aws/ecs/task-def-*.json`:

| Placeholder | Replace with |
|------------|-------------|
| `<AWS_ACCOUNT_ID>` | Your 12-digit account ID |
| `<AWS_REGION>` | e.g. `ap-south-1` |
| `<IMAGE_TAG>` | e.g. `git-a1b2c3d` (from ecr-push.sh output) |

### Register task definitions

```bash
aws ecs register-task-definition \
  --cli-input-json file://infra/aws/ecs/task-def-backend.json \
  --region $AWS_REGION

aws ecs register-task-definition \
  --cli-input-json file://infra/aws/ecs/task-def-worker.json \
  --region $AWS_REGION
```

### Edit service definition files

Replace in `infra/aws/ecs/service-backend.json` and `service-worker.json`:

| Placeholder | Find from |
|------------|-----------|
| `<PRIVATE_SUBNET_1_ID>` | CloudFormation outputs |
| `<PRIVATE_SUBNET_2_ID>` | CloudFormation outputs |
| `<BACKEND_SECURITY_GROUP_ID>` | CloudFormation outputs |
| `<WORKER_SECURITY_GROUP_ID>` | CloudFormation outputs |
| `<BACKEND_TARGET_GROUP_ARN>` | CloudFormation outputs |

### Create ECS services (once)

```bash
aws ecs create-service \
  --cli-input-json file://infra/aws/ecs/service-backend.json \
  --region $AWS_REGION

aws ecs create-service \
  --cli-input-json file://infra/aws/ecs/service-worker.json \
  --region $AWS_REGION
```

---

## 14. Auto Scaling

```bash
export AWS_REGION=ap-south-1
bash infra/aws/ecs/autoscaling.sh
```

### Scaling policy

| Metric | Threshold | Action | Cooldown |
|--------|-----------|--------|----------|
| ECS CPU utilisation | > 70% | +1 task | 60s |
| ECS CPU utilisation | < 30% | -1 task | 300s |

### Task count limits

| Service | Min | Desired | Max |
|---------|-----|---------|-----|
| Backend | 1 | 1 | 3 |
| Worker | 1 | 1 | 3 |

### Worker concurrency

Each worker ECS task runs 5 concurrent BullMQ jobs (configured in `worker.ts`).  
BullMQ uses Redis locks — the same job is **never** processed by two tasks simultaneously.

| Running worker tasks | Max concurrent jobs |
|---------------------|---------------------|
| 1 | 5 |
| 2 | 10 |
| 3 | 15 |

---

## 15. Application Load Balancer and WebSocket

### ALB handles WebSocket natively

AWS ALB transparently proxies WebSocket upgrade requests — no special configuration needed.

```
Client → wss://yourdomain.com/ws
          ↓
       Cloudflare (WebSocket proxying supported on all plans)
          ↓
       ALB (WebSocket upgrade forwarded)
          ↓
       Backend ECS task :5000/ws
```

### WebSocket with multiple backend instances

**Current implementation:** Each backend holds its own in-memory `wsClients` Map.

**With 1 ECS task (default):** Works perfectly — all connections on one instance.

**With 2–3 ECS tasks:** A notification for a user on Backend 2 won't reach that user if they're connected to Backend 1.

**Solution A — Sticky sessions (enabled in CloudFormation):**  
The ALB target group has `stickiness.enabled=true` (lb_cookie 24h).  
Same user always routes to the same backend. Simple and sufficient for most cases.

**Solution B — Redis Pub/Sub (for true horizontal scale):**  
When any backend broadcasts `broadcastToUser(userId, event, data)`, it also publishes to a Redis channel `ws:notify:${userId}`. All backend instances subscribe and forward to their local connected clients. This requires ~20 lines in `server.ts` using the existing `ioredis` client already installed.

For a learning/demo project, **sticky sessions (Option A) is sufficient**.

### Horizontal scaling — backend is stateless

The backend is already designed for horizontal scaling:
- JWT is verified with a shared secret (same `JWT_SECRET` across all instances)
- Refresh tokens and sessions are stored in **PostgreSQL** (shared across instances)
- Rate limiting uses in-memory counters per instance (acceptable for demo; upgrade to Redis store for precise limits across instances)
- File uploads reference paths stored in the database (not local memory)

---

## 16. Cloudflare CDN

### Setup steps (requires a domain name)

1. Create a free account at [cloudflare.com](https://cloudflare.com)
2. Add your domain to Cloudflare
3. Update nameservers at your domain registrar to Cloudflare's nameservers
4. In Cloudflare DNS, add:
   ```
   CNAME  @  →  your-alb-xxxxxxxxx.ap-south-1.elb.amazonaws.com  (Proxied ✅)
   ```
5. Set SSL/TLS mode to **Full** (Cloudflare ↔ ALB uses HTTPS)

### Cache behaviour

**Static assets — cached forever (safe because Vite content-hashes filenames):**

The backend `app.ts` already serves static assets with:
```
Cache-Control: public, max-age=31536000  (1 year)
```
Cloudflare respects this and caches `assets/main.a1b2c3.js` at every edge node.

When you deploy new code, Vite generates a new filename (`assets/main.d4e5f6.js`).  
The old cached filename stays cached (safe) and the new one is fetched fresh.

**API routes — never cached:**

Create a Cloudflare Cache Rule:
- URL pattern: `yourdomain.com/api/*`
- Cache: Bypass

This prevents any authenticated API response from being cached at the CDN edge.

**WebSocket:**

Cloudflare proxies WebSocket connections by default on all plans.  
In production, connect with `wss://` instead of `ws://`.

---

## 17. HTTPS Setup

### TLS termination path

```
User browser (HTTPS)
       ↓
Cloudflare (TLS terminated here; user ↔ Cloudflare is encrypted)
       ↓
AWS ALB (Cloudflare ↔ ALB — set Cloudflare SSL mode to "Full")
       ↓
ECS Backend (ALB ↔ container — HTTP internally, safe inside private VPC)
```

### Request an ACM certificate

```bash
aws acm request-certificate \
  --domain-name     yourdomain.com \
  --validation-method DNS \
  --subject-alternative-names "*.yourdomain.com" \
  --region $AWS_REGION
```

Follow the DNS validation instructions in the AWS Console (add the CNAME record Cloudflare shows you).

Then redeploy CloudFormation with `CertificateArn=<your-cert-arn>` to enable HTTPS on the ALB.

### HTTP → HTTPS redirect

The CloudFormation ALB HTTP listener (port 80) automatically 301-redirects to HTTPS when a `CertificateArn` parameter is provided.

### Production environment variables for HTTPS

```
FRONTEND_URL=https://yourdomain.com
CORS_ORIGINS=https://yourdomain.com
GOOGLE_REDIRECT_URI=https://yourdomain.com/api/v1/auth/google/callback
VITE_WS_URL=wss://yourdomain.com
VITE_CDN_URL=https://yourdomain.com
```

---

## 18. Deploying New Versions

### Full automated deployment

```bash
export AWS_ACCOUNT_ID=123456789012
export AWS_REGION=ap-south-1
export ALB_DNS=your-alb-xxxxxxxxx.ap-south-1.elb.amazonaws.com
export DATABASE_URL="postgresql://..."   # needed for migration step

bash scripts/deploy.sh
```

What `deploy.sh` does in order:
1. Checks prerequisites (AWS CLI, Docker, git)
2. Builds React frontend (`npm run build`)
3. Builds Docker images (backend, frontend, worker)
4. Tags each image with `git-<sha>` and `latest`
5. Pushes all images to ECR
6. Runs `prisma migrate deploy` (safe, non-destructive)
7. Registers new ECS task definition revisions
8. Updates ECS services (rolling deployment, 0 downtime)
9. Waits for new tasks to pass health checks
10. Verifies `/health/live` and `/health/ready` via ALB

### Manual ECS service update

```bash
# After pushing new images to ECR
aws ecs update-service \
  --cluster         recruitment-cluster-production \
  --service         recruitment-backend \
  --task-definition recruitment-backend:<NEW_REVISION_NUMBER> \
  --force-new-deployment \
  --region $AWS_REGION

# Wait for stability
aws ecs wait services-stable \
  --cluster  recruitment-cluster-production \
  --services recruitment-backend \
  --region   $AWS_REGION
```

---

## 19. Health Checks

### Local

```bash
curl http://localhost:5000/health          # Full: api + database + redis
curl http://localhost:5000/health/live     # Liveness: is process alive?
curl http://localhost:5000/health/ready    # Readiness: are all deps ready?
```

### Docker Compose prod

```bash
docker compose -f docker-compose.prod.yml exec backend \
  wget -qO- http://localhost:5000/health/ready
```

### Via ALB (production)

```bash
curl http://$ALB_DNS/health/live
curl http://$ALB_DNS/health/ready

# Via domain
curl https://yourdomain.com/health/live
```

### ECS service status

```bash
aws ecs describe-services \
  --cluster recruitment-cluster-production \
  --services recruitment-backend recruitment-worker \
  --region $AWS_REGION \
  --query 'services[*].{name:serviceName,running:runningCount,desired:desiredCount}'
```

---

## 20. Rollback

### Identify the version to restore

```bash
# Recent commits
git log --oneline -10

# Confirm image exists in ECR
aws ecr list-images \
  --repository-name recruitment-backend \
  --region $AWS_REGION \
  --query 'imageIds[?starts_with(imageTag, `git-`)].imageTag' \
  --output table
```

### Execute rollback

```bash
export AWS_ACCOUNT_ID=123456789012
export AWS_REGION=ap-south-1

bash scripts/rollback.sh a1b2c3d   # Replace with git SHA of working version
```

### Rollback flow

```
Current production: git-broken-sha  (health checks failing)
        ↓
bash scripts/rollback.sh a1b2c3d
        ↓
ECS registers new task defs pointing to :git-a1b2c3d
        ↓
Rolling update: new tasks start, pass /health/ready check
        ↓
Old broken tasks are drained (30s grace) and stopped
        ↓
Production restored: git-a1b2c3d
```

**Database:** `rollback.sh` never touches the database. Prisma migrations are designed to be additive — code rollbacks are safe without schema rollbacks in nearly all cases.

---

## 21. CloudWatch Logging and Monitoring

### Log groups

| Log group | Service | Retention |
|-----------|---------|-----------|
| `/ecs/recruitment-backend` | Express API | 30 days |
| `/ecs/recruitment-worker` | BullMQ worker | 30 days |
| `/ecs/recruitment-frontend` | Nginx | 7 days |

All logs include: `timestamp`, `level`, `requestId`, `message`, `metadata`.  
**Never logged:** passwords, JWT secrets, refresh tokens, OAuth secrets, API keys.

### View logs

```bash
# Tail backend logs live
aws logs tail /ecs/recruitment-backend --follow --region $AWS_REGION

# Tail worker logs live
aws logs tail /ecs/recruitment-worker --follow --region $AWS_REGION

# Filter errors only
aws logs filter-log-events \
  --log-group-name /ecs/recruitment-backend \
  --filter-pattern ERROR \
  --region $AWS_REGION
```

### CloudWatch Insights queries

```sql
-- All errors in the last hour
fields @timestamp, @message
| filter @message like /[Ee]rror/
| sort @timestamp desc
| limit 100

-- Slow requests (> 1 second)
fields @timestamp, @message
| filter @message like /duration/ and @message like /[1-9][0-9]{3}ms/
| sort @timestamp desc

-- Worker job failures
fields @timestamp, @message
| filter @message like /Job failed/
| sort @timestamp desc
| limit 50
```

### Key metrics and alert thresholds

| Metric | Source | Alert when |
|--------|--------|-----------|
| CPU utilisation | ECS Service | > 70% for 5 min |
| Memory utilisation | ECS Service | > 80% for 5 min |
| HTTP 5xx count | ALB | > 10 per minute |
| HTTP 4xx count | ALB | > 100 per minute |
| ALB response time | ALB | > 2000ms average |
| Healthy host count | ALB target group | < 1 |
| DB connections | RDS | > 80% of max_connections |
| Redis memory | ElastiCache | > 80% maxmemory |

### Create a 5xx alarm example

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name             "recruitment-5xx-errors" \
  --metric-name            HTTPCode_Target_5XX_Count \
  --namespace              AWS/ApplicationELB \
  --dimensions             Name=LoadBalancer,Value=<ALB_RESOURCE_LABEL> \
  --statistic              Sum \
  --period                 60 \
  --threshold              10 \
  --comparison-operator    GreaterThanThreshold \
  --evaluation-periods     1 \
  --treat-missing-data     notBreaching \
  --alarm-actions          "arn:aws:sns:$AWS_REGION:$AWS_ACCOUNT_ID:alerts" \
  --region                 $AWS_REGION
```

---

## 22. Environment Variables Reference

See `.env.example` for complete documentation with default values and explanations.

### Production-mandatory (app fails at startup if missing)

| Variable | How to generate |
|----------|----------------|
| `DATABASE_URL` | RDS connection string |
| `JWT_SECRET` | `openssl rand -base64 64` |
| `REFRESH_TOKEN_SECRET` | `openssl rand -base64 64` (different from JWT_SECRET) |

### Production-recommended (optional in dev, set in production)

| Variable | Production value |
|----------|-----------------|
| `FRONTEND_URL` | `https://yourdomain.com` |
| `CORS_ORIGINS` | `https://yourdomain.com` |
| `GOOGLE_REDIRECT_URI` | `https://yourdomain.com/api/v1/auth/google/callback` |
| `WEBHOOK_SECRET` | `openssl rand -hex 32` |
| `AI_API_KEY` | Your OpenAI API key |

---

## 23. Troubleshooting

### ECS task not starting

```bash
# List recently stopped tasks
aws ecs list-tasks \
  --cluster     recruitment-cluster-production \
  --service-name recruitment-backend \
  --desired-status STOPPED \
  --region $AWS_REGION

# Describe the stopped task to see why it stopped
aws ecs describe-tasks \
  --cluster recruitment-cluster-production \
  --tasks   <TASK_ARN> \
  --region  $AWS_REGION \
  --query   'tasks[0].{stopped:stoppedReason,containers:containers[*].{name:name,reason:reason}}'
```

Common causes:
- Secret not found: check Secrets Manager ARN in task definition matches actual secret name
- Image not found: verify ECR push succeeded and IMAGE_TAG is correct in task def
- Health check failing: task starts but DB/Redis unreachable — check security group rules

### App returns 503

```bash
curl -v http://$ALB_DNS/health/ready
# Look for: {"ready":false,"checks":{"database":"not_ready",...}}
```

Cause 1 — DATABASE_URL wrong: update secret in Secrets Manager, force new ECS deployment  
Cause 2 — Security group blocked: confirm database SG allows inbound 5432 from backend SG  
Cause 3 — RDS not yet available: check RDS instance status in AWS Console

### Rate limit hit during testing

The auth limiter allows 10 login attempts per 15 minutes per IP.  
Restart the backend to clear in-memory counters, or wait 15 minutes.

### Worker not processing jobs

```bash
aws logs tail /ecs/recruitment-worker --follow --region $AWS_REGION

# Check BullMQ queues in Redis
redis-cli -h <redis-endpoint> keys "bull:*"
redis-cli -h <redis-endpoint> llen "bull:resume-processing:failed"
```

### WebSocket disconnects after 60s

ALB idle timeout is 60s by default. Increase it:
```bash
aws elbv2 modify-load-balancer-attributes \
  --load-balancer-arn <ALB_ARN> \
  --attributes Key=idle_timeout.timeout_seconds,Value=3600 \
  --region $AWS_REGION
```

### Weak secret error at startup

```
❌  Weak/placeholder value detected for JWT_SECRET in production.
```

Update the secret in Secrets Manager:
```bash
aws secretsmanager update-secret \
  --secret-id   recruitment/prod/JWT_SECRET \
  --secret-string "$(openssl rand -base64 64)" \
  --region $AWS_REGION
```

Then force a new ECS deployment to pick up the updated secret.

---

## 24. Cost Awareness

> ⚠️ AWS is not free. The following are estimated monthly costs for a minimal production setup.

| Service | Config | Est. monthly cost (USD) |
|---------|--------|------------------------|
| ECS Fargate — backend | 1 task, 0.5 vCPU, 1 GB | ~$15 |
| ECS Fargate — worker | 1 task, 0.5 vCPU, 1 GB | ~$15 |
| ALB | 1 ALB, low traffic | ~$20 |
| RDS PostgreSQL | db.t3.micro, 20 GB | ~$15 |
| ElastiCache Redis | cache.t3.micro | ~$15 |
| ECR | 3 repos, ~1 GB each | ~$0.30 |
| CloudWatch Logs | 30-day retention | ~$1–5 |
| Secrets Manager | 7 secrets | ~$0.28 |
| Data transfer | Low traffic | ~$1–5 |
| **Total (minimal)** | | **~$85–90/month** |

### Cost reduction for learning/development

- **Stop tasks when not in use:** ECS Fargate charges per second — stop services overnight
  ```bash
  aws ecs update-service --cluster recruitment-cluster-production \
    --service recruitment-backend --desired-count 0 --region $AWS_REGION
  ```
- **Use Fargate Spot** for workers (70% discount; tasks may be interrupted):
  The CloudFormation template includes `FARGATE_SPOT` capacity provider.
- **Use db.t3.micro** (cheapest RDS) with Single-AZ for development
- **Stop RDS** when not needed:
  ```bash
  aws rds stop-db-instance --db-instance-identifier recruitment-postgres-prod --region $AWS_REGION
  ```
- **Cloudflare free tier** covers CDN, DDoS, SSL for a single domain
- **Total for dev/off hours:** under $10/month if everything is stopped except ECR storage

### Free tier (12 months, new AWS account)

- ECS: free (Fargate compute is not free — only the ECS control plane)
- RDS: 750 hours/month db.t2.micro or db.t3.micro
- ElastiCache: NOT free
- ALB: NOT free
- CloudWatch: 5 GB logs/month free
- Secrets Manager: NOT free (30-day free trial, then $0.40/secret/month)
- ECR: 500 MB/month free storage

---

## 25. Concept Checklist

All concepts implemented locally with configuration/scripts ready for the AWS/Cloudflare steps that require external accounts:

| Concept | Status | Notes |
|---------|--------|-------|
| Authentication (JWT, refresh, sessions) | ✅ Implemented | Running locally |
| Google OAuth 2.0 | ✅ Implemented | Google credentials configured |
| Authorization (RBAC, 5 roles) | ✅ Implemented | Running locally |
| Security (Helmet, CORS, rate limit, Zod) | ✅ Implemented | Running locally |
| SQL / PostgreSQL | ✅ Implemented | Running locally |
| Prisma ORM | ✅ Implemented | Migrations, seeds, relations |
| Redis | ✅ Implemented | Docker container running |
| BullMQ Queue | ✅ Implemented | Resume processing queue active |
| Background Worker | ✅ Implemented | Separate process, AI analysis |
| WebSocket | ✅ Implemented | Real-time notifications |
| Webhooks | ✅ Implemented | WebhookEndpoint + WebhookDelivery |
| Multi-tenancy | ✅ Implemented | Tenant isolation enforced |
| Audit Logging | ✅ Implemented | AuditLog model + controller |
| Application History | ✅ Implemented | ApplicationStatusHistory |
| File Upload | ✅ Implemented | Authenticated resume serving |
| AI Integration | ✅ Implemented | OpenAI, resume analysis |
| Docker (dev Redis) | ✅ Implemented | docker-compose.yml |
| Docker Images | ✅ Ready | backend/, frontend/, worker/ Dockerfiles |
| Docker Compose (prod) | ✅ Ready | docker-compose.prod.yml |
| Docker Networking | ✅ Ready | Internal bridge network, service names |
| Docker Health Checks | ✅ Ready | /health/live + /health/ready |
| Health Endpoints | ✅ Implemented | /health, /health/live, /health/ready |
| Production Env Config | ✅ Ready | .env.development, .env.production, .env.example |
| AWS ECR | ✅ Scripts ready | Requires: AWS account + `aws configure` |
| AWS ECS | ✅ Config ready | Requires: AWS account |
| ECS Fargate | ✅ Config ready | task-def JSON files, service JSON files |
| ECS Cluster | ✅ Config ready | CloudFormation infrastructure.yml |
| ECS Task Definitions | ✅ Config ready | All 3 services defined |
| ECS Services | ✅ Config ready | service-backend.json, service-worker.json |
| Application Load Balancer | ✅ Config ready | CloudFormation creates ALB + target group |
| AWS Security Groups | ✅ Config ready | CloudFormation creates all 5 SGs with docs |
| AWS IAM Roles | ✅ Config ready | Execution role + task role, least-privilege |
| AWS CloudWatch | ✅ Config ready | Log groups in CloudFormation, queries documented |
| Horizontal Scaling | ✅ Architecture ready | Backend is stateless; ALB distributes |
| ECS Auto Scaling | ✅ Config ready | autoscaling.sh, CPU 70%/30% thresholds |
| Worker Scaling | ✅ Architecture ready | BullMQ locks prevent duplicate processing |
| CDN / Cloudflare | ✅ Architecture ready | Requires: domain + Cloudflare account |
| HTTPS | ✅ Architecture ready | Requires: domain + ACM certificate |
| Production CORS | ✅ Config ready | Set CORS_ORIGINS in production |
| Deployment Script | ✅ Ready | scripts/deploy.sh |
| Rollback Strategy | ✅ Ready | scripts/rollback.sh, git-sha image tags |
| Production Monitoring | ✅ Documented | CloudWatch metrics, alarms, Insights queries |
| RDS PostgreSQL | ✅ Documented | Requires: AWS account |
| ElastiCache Redis | ✅ Documented | Requires: AWS account |
| Cost Awareness | ✅ Documented | ~$85-90/month minimal; tips to reduce |

### What requires external accounts to activate

| Item | Requires | What to do |
|------|---------|-----------|
| ECR push | AWS account + `aws configure` | See §6 |
| ECS deployment | AWS account | See §7, §13 |
| RDS PostgreSQL | AWS account | See §11 |
| ElastiCache Redis | AWS account | See §12 |
| HTTPS certificate | AWS account + domain | See §17 |
| Cloudflare CDN | Domain + Cloudflare account (free) | See §16 |
| WebSocket `wss://` | Domain (for TLS) | See §15, §17 |

**Everything runs locally without any of the above.**  
Open `http://localhost:5000` after starting the backend normally.
