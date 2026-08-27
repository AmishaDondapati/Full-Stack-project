# =============================================================================
# Recruitment Platform — Worker Production Dockerfile
# Multi-stage build: builder → production
#
# The worker is a standalone BullMQ consumer — completely separate from the
# backend process.  It reads from the same Redis queues and the same Postgres DB.
#
# IMPORTANT: Build context must be the project ROOT (not worker/) so that
# backend/prisma/schema.prisma is reachable.
#
# Build:  docker build -f worker/Dockerfile -t recruitment-worker .
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — Builder
# -----------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

RUN apk add --no-cache python3 make g++

# Copy worker package manifests
COPY worker/package*.json ./
RUN npm ci --include=dev

# Prisma schema lives in backend/ — copy it so `prisma generate` works
COPY backend/prisma ./prisma/
RUN npx prisma generate

# Compile worker TypeScript
COPY worker/tsconfig.json ./
COPY worker/src ./src/
RUN npm run build

RUN test -f dist/worker.js \
  || (echo "❌  dist/worker.js missing after tsc" && exit 1)


# -----------------------------------------------------------------------------
# Stage 2 — Production image
# -----------------------------------------------------------------------------
FROM node:20-alpine AS production

WORKDIR /app

RUN apk add --no-cache dumb-init

RUN addgroup -g 1001 -S nodejs \
 && adduser  -u 1001 -S nodeuser -G nodejs

# Production deps only
COPY worker/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Re-generate Prisma client for Alpine
COPY backend/prisma ./prisma/
RUN npx prisma generate

# Compiled worker from builder
COPY --from=builder /app/dist ./dist/

USER nodeuser

# Workers are queue consumers — no HTTP port to expose

# Health check: confirm the Node process is still alive
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD pgrep -f "node dist/worker.js" || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/worker.js"]
