// frontend/public/sw.js
// KindPDF Service Worker — PWA support
//
// Caching strategy:
//   - API calls (/api/*): always go to the network — never cache PDF data
//   - Everything else: network-first, fall back to cache if offline
//
// Cache version: bump CACHE_NAME whenever static assets change significantly
// so old caches are cleaned up automatically on the next activation.

const CACHE_NAME = 'kindpdf-v1';

// Static assets to pre-cache on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// ── Install ───────────────────────────────────────────────────────────────────
// Pre-cache static assets so the shell loads offline immediately.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  // Activate immediately — don't wait for existing tabs to close
  self.skipWaiting();
});

// ── Activate ──────────────────────────────────────────────────────────────────
// Delete any caches from previous versions to free up storage.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  // Take control of all open tabs immediately
  self.clients.claim();
});

// ── Fetch ─────────────────────────────────────────────────────────────────────
// Route all network requests through the caching strategy.
self.addEventListener('fetch', (event) => {
  // API calls always hit the network — caching PDF data would cause stale-file bugs
  if (event.request.url.includes('/api/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Everything else: network-first, fall back to cache
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cache successful GET responses for future offline use
        if (event.request.method === 'GET' && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => {
        // Network failed — serve the cached version if available
        return caches.match(event.request);
      })
  );
});
