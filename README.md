# Recruitment Platform

A complete AI-powered multi-tenant Applicant Tracking System (ATS) and Job Portal.

## Architecture

```
Client (React + TypeScript)
         ↓ HTTP / WebSocket
Backend API (Node.js + Express + TypeScript) :5000
         ↓
Middleware (Auth, RBAC, Logging, CORS, Rate Limiting)
         ↓
Controllers → Services → Repositories
         ↓
Prisma ORM → PostgreSQL :5432
         ↓
Redis :6379 (Cache, Queue, Rate Limiting)
         ↓
BullMQ Worker (Resume Processing, AI, Notifications)
         ↓
AI Service (OpenAI)
```

## Tech Stack

| Layer       | Technology                  |
|-------------|----------------------------|
| Frontend    | React, TypeScript, Vite    |
| Backend     | Node.js, Express, TypeScript |
| Database    | PostgreSQL 18 + Prisma ORM |
| Cache/Queue | Redis 7 (Docker)           |
| Workers     | BullMQ                     |
| Auth        | JWT + Refresh Tokens       |
| AI          | OpenAI API                 |
| Real-time   | WebSockets (ws)            |
| Container   | Docker / Docker Compose    |

## Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL 18 (locally installed)
- Docker (for Redis)
- npm

### 1. Environment Setup
```bash
cp .env.example .env
# Edit .env with your PostgreSQL password, JWT secrets, AI API key
```

### 2. Start Redis
```bash
docker-compose up -d redis
```

### 3. Backend
```bash
cd backend
npm install
npx prisma migrate dev
npm run dev
# API running at http://localhost:5000
```

### 4. Worker
```bash
cd worker
npm install
npm run dev
```

### 5. Frontend
```bash
cd frontend
npm install
npm run dev
# UI running at http://localhost:3000
```

## API Documentation
- Swagger UI: `http://localhost:5000/api-docs`
- Health check: `http://localhost:5000/health`

## Roles
| Role           | Description                              |
|----------------|------------------------------------------|
| PLATFORM_ADMIN | Manages all tenants and platform         |
| COMPANY_ADMIN  | Manages their company (tenant)           |
| RECRUITER      | Creates jobs, manages applications       |
| INTERVIEWER    | Views and scores assigned interviews     |
| CANDIDATE      | Applies for jobs, tracks applications    |

---
*See docs/ for detailed architecture, deployment, and API documentation.*
