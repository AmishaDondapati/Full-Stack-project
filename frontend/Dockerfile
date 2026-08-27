# =============================================================================
# Recruitment Platform — Frontend Production Dockerfile
# Multi-stage build: Node/Vite builder → Nginx server
#
# NOTE: In the DEFAULT deployment, the Express backend (port 5000) serves
# frontend/dist/ directly — this Dockerfile is used when you want the
# frontend as a SEPARATE Nginx container (e.g., on ECS or Cloudflare Pages).
#
# Build context: frontend/
# Build:  docker build \
#           --build-arg VITE_API_URL=https://api.yourdomain.com \
#           -t recruitment-frontend ./frontend
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — Node / Vite builder
# -----------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --include=dev

# Build-time env vars — safe ONLY for values the browser can see
# Never put JWT secrets, DB passwords, or API keys here
ARG VITE_API_URL=http://localhost:5000
ARG VITE_WS_URL=ws://localhost:5000
ARG VITE_CDN_URL=

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_WS_URL=$VITE_WS_URL
ENV VITE_CDN_URL=$VITE_CDN_URL

COPY . .
RUN npm run build

# Verify the build succeeded
RUN test -d dist && test -f dist/index.html \
  || (echo "❌  dist/index.html missing — Vite build failed" && exit 1)


# -----------------------------------------------------------------------------
# Stage 2 — Nginx production server
# Serves the static SPA with correct cache headers and SPA routing
# -----------------------------------------------------------------------------
FROM nginx:1.27-alpine AS production

# Remove default Nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our SPA-aware Nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built assets from builder
COPY --from=builder /app/dist /usr/share/nginx/html

# Non-root: adjust ownership of directories Nginx needs to write
RUN chown -R nginx:nginx /usr/share/nginx/html \
 && chown -R nginx:nginx /var/cache/nginx       \
 && chown -R nginx:nginx /var/log/nginx         \
 && touch /var/run/nginx.pid                    \
 && chown nginx:nginx /var/run/nginx.pid

USER nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
