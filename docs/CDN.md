# CDN Integration — Recruitment Platform

## Current Status

**CDN Provider: Cloudflare** (configured, ready for production)

In **local development**, no CDN is used. Vite's dev server serves all assets
directly at `http://localhost:3000`. This is intentional — CDNs are not needed
locally and would complicate development.

In **production**, Cloudflare acts as a CDN, reverse proxy, HTTPS provider,
and DDoS protection layer in front of the deployed frontend static files.

---

## Architecture

### Development (current — no CDN)
```
Browser
   ↓
Vite dev server :3000  (JavaScript, CSS, images)
   ↓ /api/* proxy
Backend :5000  (API, authenticated file serving)
```

### Production (with Cloudflare CDN)
```
Browser
   ↓  DNS lookup → Cloudflare edge IP
Cloudflare CDN
   ├── Static assets (JS, CSS, images)  → served from edge cache
   │   cache: 1 year / immutable hashed filenames
   │
   └── /api/* requests (bypasses cache) → your backend server
       - JWT authentication enforced
       - Resume files: authenticated only, no CDN caching

Your VPS / Cloud Server
   ├── Frontend static files (dist/)
   └── Backend API :5000
```

---

## What IS served through CDN

| Asset type | Cache duration | Why |
|---|---|---|
| `main.a1b2c3.js` | 1 year (immutable) | Hash in filename changes when code changes |
| `vendor.xyz789.js` | 1 year (immutable) | React, libraries — rarely change |
| `index-abc.css` | 1 year (immutable) | Same hash-based strategy |
| `logo.png`, icons | 1 year (immutable) | Static brand assets |
| `index.html` | No cache | Entry point — must always be fresh |

## What is NOT served through CDN

| Content | Reason |
|---|---|
| `/api/v1/*` | Authenticated API — must bypass CDN |
| `/api/v1/resumes/file/*` | **Private documents** — requires JWT + ownership check |
| `/ws` | WebSocket — CDN cannot cache or proxy this |
| `/health` | Server status — must not be cached |

---

## Resume Security

**Critical:** Resumes are private candidate documents.

The old `express.static('/uploads')` public mount has been **removed**.

Resumes are now only accessible via:
```
GET /api/v1/resumes/file/:filename
Authorization: Bearer <jwt>
```

Access rules enforced server-side:
- **Candidate**: can only access their own resume
- **Recruiter/CompanyAdmin**: can access resumes of candidates who applied to their company's jobs
- **Interviewer**: can access resumes of candidates whose interviews they are assigned to
- **Platform Admin**: full access
- **Anonymous**: 401 Unauthorized

Response headers for resume files:
```
Cache-Control: private, no-store, no-cache, must-revalidate
Pragma: no-cache
```
This prevents any CDN, proxy, or browser from caching private resume files.

---

## Setting up Cloudflare CDN (Production)

### Step 1 — Build the frontend
```bash
cd frontend
# Set CDN URL if you want Cloudflare to serve assets from a custom domain
# VITE_CDN_URL=https://cdn.yourcompany.com npm run build
npm run build
# Output: frontend/dist/
```

The `dist/` folder contains hashed filenames:
```
dist/
  index.html
  assets/
    vendor.a1b2c3.js   ← React + libraries (1 year cache)
    main.d4e5f6.js     ← Your app code (1 year cache)
    index.a7b8c9.css   ← Styles (1 year cache)
```

### Step 2 — Deploy to a static host
Options:
- **Cloudflare Pages** (simplest): connect your git repo, Cloudflare builds + deploys automatically
- **Nginx on VPS**: serve `dist/` with nginx, put Cloudflare in front
- **AWS S3 + CloudFront**: upload `dist/` to S3, add CloudFront distribution

### Step 3 — Cloudflare DNS setup
1. Add your domain to Cloudflare
2. Create an A/CNAME record pointing to your server
3. Enable the **Cloudflare proxy** (orange cloud icon)
4. Cloudflare now acts as CDN + HTTPS provider

### Step 4 — Cloudflare Cache Rules (important)
Create these rules in Cloudflare Dashboard → Caching → Cache Rules:

| Rule | Pattern | Action |
|---|---|---|
| Static assets | `*.js`, `*.css`, `*.png`, `*.woff2` | Cache, Edge TTL: 1 year |
| HTML | `*.html` or `index.html` | No cache |
| API traffic | `/api/*` | Bypass cache |
| WebSockets | `/ws` | Bypass cache |

### Step 5 — Cloudflare WebSocket support
In Cloudflare Dashboard → Network → WebSockets: **Enable**

This allows the real-time notification WebSocket (`ws://yourapp.com/ws`) to
pass through Cloudflare without being blocked.

---

## Environment Variables

| Variable | Where | Value in dev | Value in production |
|---|---|---|---|
| `VITE_CDN_URL` | `frontend/.env` | *(empty)* | `https://cdn.yourcompany.com` |
| `CDN_CACHE_MAX_AGE` | root `.env` | `31536000` | `31536000` |

**Note:** `VITE_CDN_URL` is prefixed with `VITE_` which means Vite exposes it
to the browser bundle. This is safe — it is just a domain name, not a secret.

**Never** put these in `VITE_` variables:
- API keys
- JWT secrets
- Database passwords
- AWS secret keys

---

## CORS with CDN

When the frontend is served from a CDN domain (e.g. `https://app.yourcompany.com`),
add that domain to the backend's CORS allowed origins:

```bash
# backend/.env
CORS_ORIGINS=https://app.yourcompany.com,https://cdn.yourcompany.com
```

The backend already supports comma-separated multiple origins in `CORS_ORIGINS`.

---

## Cache-Control Headers Already Configured

The backend middleware `src/middleware/staticAssets.ts` sets correct headers
when serving the built frontend in production:

```
# Hashed JS/CSS/image files → cache forever at CDN + browser
Cache-Control: public, max-age=31536000, immutable

# index.html → never cache
Cache-Control: no-cache, no-store, must-revalidate

# Resume files → never cache (private)
Cache-Control: private, no-store, no-cache, must-revalidate
```

---

## Testing CDN Integration

### Locally (development)
No CDN involved. Run normally:
```bash
npm run dev  # frontend on :3000
npm run dev  # backend on :5000
```

### Production build test
```bash
cd frontend
npm run build
# Check dist/ output — all files should have content hashes in names
ls dist/assets/
```

### Verify resume security
```bash
# Without token — should return 401
curl http://localhost:5000/api/v1/resumes/file/any-file.pdf

# With valid token — should return the file
curl -H "Authorization: Bearer <your-token>" http://localhost:5000/api/v1/resumes/file/your-file.pdf

# Direct /uploads URL — should return 404 (removed)
curl http://localhost:5000/uploads/any-file.pdf
```

### Verify old public URL is blocked
The old `/uploads/filename.pdf` URL is removed from the application.
It now returns a 404 from the backend.
