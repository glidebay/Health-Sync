const CACHE_NAME = 'healthsync-static-v2';

const STATIC_EXT_RE = /\.(?:png|jpg|jpeg|svg|webp|gif|ico|woff2?|ttf|eot)$/i;

function isCacheableStaticRequest(request) {
  if (request.method !== 'GET') return false;
  if (request.mode === 'navigate') return false;

  // Never intercept or cache assets on localhost/dev so edits & refreshes are always live
  if (
    self.location.hostname === 'localhost' ||
    self.location.hostname === '127.0.0.1'
  ) {
    return false;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/')) return false;

  // In production, /_next/static/ filenames are content-hashed; images/fonts are safe to cache
  return (
    url.pathname.startsWith('/_next/static/') ||
    STATIC_EXT_RE.test(url.pathname)
  );
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('healthsync-static-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(caches.delete(CACHE_NAME));
  }
});

self.addEventListener('fetch', (event) => {
  if (!isCacheableStaticRequest(event.request)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(event.request, response.clone());
          }
          return response;
        });
      })
    )
  );
});
