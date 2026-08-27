import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// ─── Vite Configuration ───────────────────────────────────────────────────────
// CDN Support:
//   In development: assets are served locally from port 3000 (no CDN needed).
//   In production:  set VITE_CDN_URL to your CDN origin (e.g. Cloudflare or CloudFront).
//                   Vite will prefix all asset URLs with that origin automatically.
//                   Example: VITE_CDN_URL=https://cdn.yourcompany.com
//
// Cloudflare setup for production:
//   1. Deploy your built frontend to a static host (e.g. Cloudflare Pages, S3, VPS)
//   2. Point a Cloudflare DNS record at that host
//   3. Enable Cloudflare proxy (orange cloud) — assets are now served through CDN
//   4. Cloudflare automatically caches assets with long expiry thanks to the
//      cache-busting hashes Vite adds to filenames (main.abc123.js etc.)
//   5. Private API traffic (/api/*) must bypass CDN caching — configured via
//      Cloudflare Page Rules or Cache Rules: "Cache Level: Bypass" for /api/*
//
// IMPORTANT: Never put the CDN in front of:
//   - WebSocket connections (ws://localhost:5000/ws)
//   - API routes with authentication (/api/v1/*)
//   - Resume file endpoints (/api/v1/resumes/file/*)
// ─────────────────────────────────────────────────────────────────────────────

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cdnUrl = env.VITE_CDN_URL ?? '';

  return {
    plugins: [react()],

    // ── CDN base URL ──────────────────────────────────────────────────────────
    // In production builds, all asset imports are prefixed with the CDN URL.
    // In development this is empty — assets are served from the Vite dev server.
    base: cdnUrl || '/',

    server: {
      port: 3000,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
        '/health': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
        '/ws': {
          target: 'ws://localhost:5000',
          ws: true,
          changeOrigin: true,
        },
      },
    },

    build: {
      // Output directory
      outDir: 'dist',

      // Generate source maps for debugging
      sourcemap: false,

      rollupOptions: {
        output: {
          // ── Cache-busting filenames ─────────────────────────────────────────
          // Vite adds content hashes to filenames: main.a1b2c3.js
          // This means CDN can cache them forever — when code changes, the
          // filename changes, so users always get the latest version.
          entryFileNames:  'assets/[name].[hash].js',
          chunkFileNames:  'assets/[name].[hash].js',
          assetFileNames:  'assets/[name].[hash][extname]',

          // ── Code splitting — vendor chunks ──────────────────────────────────
          // Split vendor libraries into separate chunks.
          // This improves CDN caching: when your app code changes, the vendor
          // chunk (React, etc.) doesn't change and stays cached at the CDN.
          manualChunks: {
            vendor:  ['react', 'react-dom', 'react-router-dom'],
            query:   ['@tanstack/react-query'],
            ui:      ['lucide-react', 'react-hot-toast'],
          },
        },
      },
    },

    resolve: {
      alias: {
        '@':            path.resolve(__dirname, './src'),
        '@components':  path.resolve(__dirname, './src/components'),
        '@pages':       path.resolve(__dirname, './src/pages'),
        '@hooks':       path.resolve(__dirname, './src/hooks'),
        '@services':    path.resolve(__dirname, './src/services'),
        '@store':       path.resolve(__dirname, './src/store'),
        '@types':       path.resolve(__dirname, './src/types'),
        '@utils':       path.resolve(__dirname, './src/utils'),
      },
    },
  };
});
