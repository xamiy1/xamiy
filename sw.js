/* XAMİY service worker — offline shell + safe stale-while-revalidate caching. */
const VERSION = 'xamiy-v131';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './favicon.ico',
  './assets/css/landing.css',
  './assets/css/site-pages.css',
  './assets/css/business-pro.css',
  './assets/css/ux-v99.css',
  './assets/js/landing.js',
  './assets/js/tips-data.js',
  './assets/js/tips.js',
  './assets/js/supabase-config.js',
  './assets/js/idb-store.js',
  './assets/js/business-pro-catalog.js',
  './assets/js/business-pro-core.js',
  './assets/js/business-pro-templates.js',
  './assets/js/business-pro-editor.js',
  './assets/js/business-pro-stats.js',
  './assets/js/business-pro-contact.js',
  './assets/js/business-pro-scene.js',
  './assets/js/business-pro-office.js',
  './assets/js/business-pro-presentations.js',
  './assets/js/business-pro.js',
  './business-pro/',
  './pricing/',
  './advanced/',
  './business/',
  './privacy/',
  './faq/',
  './about/',
  './security/',
  './support/',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(new Request(url, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // cross-origin (fonts, photos) handled by the network

  // Navigations: network first, fall back to the cached shell for offline use.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((page) => page || caches.match('./index.html')))
    );
    return;
  }

  // Static assets: cache first, refresh in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});


/* Web Push: show notification even when the app is closed */
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  const title = d.title || 'XAMİY';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/icon-48.png',
    tag: d.tag || 'xamiy-push',
    data: { url: d.url || './' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || './';
  const url = new URL(rawUrl, self.registration.scope).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
