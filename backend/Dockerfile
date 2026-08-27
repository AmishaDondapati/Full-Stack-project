# =============================================================================
# Recruitment Platform — Backend Production Dockerfile
# Multi-stage build: builder → production
#
# Build context: backend/
# Build:  docker build -t recruitment-backend ./backend
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — Builder
# Installs ALL deps, compiles TypeScript, generates Prisma client
# -----------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install native build tools (needed by bcryptjs, etc.)
RUN apk add --no-cache python3 make g++

# Copy manifests first — Docker layer cache: reinstall only when packages change
COPY package*.json ./
RUN npm ci --include=dev

# Generate Prisma client BEFORE tsc (types are needed at compile time)
COPY prisma ./prisma/
RUN npx prisma generate

# Copy source and compile TypeScript
COPY tsconfig.json ./
COPY src ./src/
RUN npm run build

# Sanity check — fail the build if compilation produced nothing
RUN test -f dist/server.js || (echo "❌  dist/server.js missing after tsc" && exit 1)


# -----------------------------------------------------------------------------
# Stage 2 — Production image
# Copies only the compiled output + production node_modules
# No dev tools, no TypeScript compiler, no source files
# -----------------------------------------------------------------------------
FROM node:20-alpine AS production

WORKDIR /app

# Use dumb-init as PID 1:
#   - Forwards SIGTERM → graceful shutdown (existing shutdown handler in server.ts)
#   - Reaps zombie processes
RUN apk add --no-cache dumb-init

# Run as non-root user
RUN addgroup -g 1001 -S nodejs \
 && adduser  -u 1001 -S nodeuser -G nodejs

# Install PRODUCTION deps only (no devDependencies in the image)
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Re-generate Prisma client in the production layer
# (the @prisma/client binary is platform-specific — must match the Alpine OS)
COPY prisma ./prisma/
RUN npx prisma generate

# Copy compiled JS from the builder stage
COPY --from=builder /app/dist ./dist/

# Create uploads directory with correct ownership
# (mounted as a Docker volume in production — this just ensures it exists)
RUN mkdir -p uploads && chown -R nodeuser:nodejs uploads

# Switch to non-root before the process starts
USER nodeuser

# Expose the port the existing server.ts binds to
EXPOSE 5000

# Liveness health check — uses the lightweight /health/live endpoint
# (Does NOT hit the DB — just confirms the Node process is responding)
# ECS/ALB uses /health/ready for the full dependency check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget -qO- http://localhost:5000/health/live || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]
