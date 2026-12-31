/*
 * TripFork offline support. Registered only once someone keeps a trip on
 * their phone (src/lib/offline-shell.web.ts), so the Today view still opens
 * without signal.
 *
 * - Only this site's own files are handled (the app, fonts, its photos).
 *   Requests to anything else, including the database, pass straight through
 *   and are never stored.
 * - Network first: online visitors always get the latest site. The stored
 *   copy is used only when the network fails.
 * - Page loads with no network get the stored app, which then reads the
 *   saved trip from the device.
 */
const CACHE = 'tripfork-shell-v1';
const SHELL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.add(new Request(SHELL, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tripfork-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const sameOrigin = (url) => {
  try {
    return new URL(url, self.location.href).origin === self.location.origin;
  } catch {
    return false;
  }
};

// The page sends the files it has loaded, so they're there next time without signal.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'tripfork-keep' || !Array.isArray(data.urls)) return;
  if (event.origin && event.origin !== self.location.origin) return;
  const urls = data.urls.filter((u) => typeof u === 'string' && sameOrigin(u)).slice(0, 200);
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(new Request(u, { credentials: 'same-origin' })).catch(() => undefined)))),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !sameOrigin(req.url)) return;
  const url = new URL(req.url);
  if (url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(SHELL, copy));
          }
          return res;
        })
        .catch(() => caches.match(SHELL).then((r) => r || Response.error())),
    );
    return;
  }
  // Files with a query (e.g. sign-in callbacks) aren't kept.
  if (url.search) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || Response.error())),
  );
});
