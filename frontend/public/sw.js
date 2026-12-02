// frontend/public/sw.js
// KindPDF Service Worker — PWA support (installable app + works offline)
//
// Caching strategy:
//   - API calls (/api/*), uploads and anything that isn't a plain GET on this
//     site: not touched at all — the browser handles them normally.
//   - Everything else: network-first (always fresh when online), with a cached
//     copy used only when the network is unavailable.
//
// F-18 fixes (Dec 2026):
//   1. Offline fallback never returns "nothing" (which shows a browser error
//      page). Page loads fall back to the cached app shell (/index.html).
//   2. The cache no longer grows forever. Build files have a content hash in
//      their name (main.3f9a1c2e.js); when a new version is cached, older
//      versions of the same file are deleted.
//   3. CACHE_NAME is versioned. Bump it when the caching rules themselves change;
//      old caches are deleted when the new worker activates.

const CACHE_NAME = 'kindpdf-v2';

// App shell pre-cached on install so the app opens offline
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// ── Install ───────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  // Activate immediately — don't wait for existing tabs to close
  self.skipWaiting();
});

// ── Activate ──────────────────────────────────────────────────────────────────
// Delete caches from previous versions to free up storage.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// "main.3f9a1c2e.js" and "main.8b7d6e5f.js" are two versions of the same file.
// Returns the path with the hash removed, or null if the name has no hash.
function unhashedPath(pathname) {
  const stripped = pathname.replace(/\.[0-9a-f]{8,}(?=\.)/i, '');
  return stripped === pathname ? null : stripped;
}

// Store a fresh copy and remove older versions of the same build file.
async function storeFresh(request, response) {
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response);
  const url = new URL(request.url);
  const logical = unhashedPath(url.pathname);
  if (!logical) return;
  const keys = await cache.keys();
  await Promise.all(keys
    .filter((k) => {
      const p = new URL(k.url).pathname;
      return p !== url.pathname && unhashedPath(p) === logical;
    })
    .map((k) => cache.delete(k)));
}

// ── Fetch ─────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Leave API calls, uploads, saves and other sites completely alone.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          event.waitUntil(storeFresh(request, copy).catch(() => {}));
        }
        return response;
      })
      .catch(async () => {
        // Offline: use the cached copy, or the app shell for page loads.
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await caches.match('/index.html');
          if (shell) return shell;
        }
        return Response.error();
      })
  );
});
