import { Request, Response, NextFunction } from 'express';

// ─── Cache-Control Headers for Static Assets ─────────────────────────────────
// When the backend serves built frontend assets (production mode),
// these headers tell CDNs and browsers how long to cache each file type.
//
// Strategy:
//   - Hashed assets (main.abc123.js): cache forever (immutable)
//     Vite adds content hashes, so filename changes when content changes.
//   - index.html: never cache (always get fresh version to get latest hashes)
//   - API responses: no caching (handled by Express, not this middleware)
//
// In production behind Cloudflare:
//   Cloudflare reads these Cache-Control headers and caches at edge servers.
//   Users get assets from the nearest edge location, reducing latency.
// ─────────────────────────────────────────────────────────────────────────────

export function staticAssetsHeaders(req: Request, res: Response, next: NextFunction): void {
  const url = req.url;

  // Hashed assets — safe to cache forever at CDN + browser
  if (/\.(js|css|woff2?|ttf|eot|otf|svg|png|jpg|jpeg|gif|ico|webp)$/.test(url)
      && /\.[a-f0-9]{8,}\./.test(url)) {
    // Content-addressed: cache for 1 year, immutable
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (url === '/' || url === '/index.html' || !url.includes('.')) {
    // HTML entry point: never cache — always fetch fresh to get latest hashes
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('Pragma', 'no-cache');
  }

  next();
}
