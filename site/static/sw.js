/**
 * Imigi Studio - Service Worker
 * Implements Network-First for HTML navigation and Cache-First for static assets.
 */

const CACHE_NAME = 'imigi-v20261219';
const APP_SHELL = [
  '/',
  '/static/manifest.webmanifest',
  '/static/css/newstyle.css?v=20261219',
  '/static/icons/imigi-icon.svg',
  '/static/js/app.js',
  '/static/js/pwa.js',
  '/static/js/image-tools.js',
  '/static/js/pdf-tools.js',
  '/static/js/scanner-tools.js',
  '/static/js/video-tools.js',
  '/sw.js'
];
const CACHEABLE_CDN_HOSTS = new Set(['cdnjs.cloudflare.com', 'cdn.jsdelivr.net']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('imigi-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isApprovedCDN = !isSameOrigin && CACHEABLE_CDN_HOSTS.has(url.hostname);
  if (!isSameOrigin && !isApprovedCDN) return;
  if (isSameOrigin && url.pathname.startsWith('/api/')) return;

  if (isApprovedCDN) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        try {
          const response = await fetch(event.request);
          if (response.ok || response.type === 'opaque') {
            await cache.put(event.request, response.clone());
          }
          return response;
        } catch (error) {
          if (cached) return cached;
          throw error;
        }
      })
    );
    return;
  }

  // 1. Network-First Strategy for Page Navigations (Go SSR Templates)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => {
          return caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || caches.match('/'));
        })
    );
    return;
  }

  // 2. Cache-First Strategy for Static Assets (CSS, JS, Icons)
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => Response.error());
    })
  );
});