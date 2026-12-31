// SubHub service worker: push notifications + offline page

// Must come before importScripts
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const link = (info.urls && info.urls[event.action]) || info.link || '/';
  event.waitUntil(clients.openWindow(new URL(link, self.location.origin).href));
});

/* ---------- Offline page ---------- */
const CACHE = 'subhub-offline-v2';
const OFFLINE_PAGE = '/offline.html';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: 'reload' })))
      .catch((e) => console.warn('[sw] offline page not cached', e)) // push must still install
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k === 'pwabuilder-page' || (k.startsWith('subhub-offline-') && k !== CACHE))
        .map((k) => caches.delete(k))
    );
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || (await fetch(event.request));
    } catch (error) {
      const cached = await caches.match(OFFLINE_PAGE, { cacheName: CACHE });
      return cached || Response.error();
    }
  })());
});

/* ---------- Push notifications ---------- */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAgalwqdWByDjBNh0LwCJD4IGVyulxMVy4',
  projectId: 'subhub-push',
  messagingSenderId: '649761428518',
  appId: '1:649761428518:web:aef4dccff55a738103c2e7'
});

firebase.messaging().onBackgroundMessage((payload) => {
  const d = payload.data || {};
  const actions = [];
  const urls = {};
  ['', '_2', '_3'].forEach((s, i) => {
    if (!d['action_label' + s]) return;
    actions.push({ action: 'a' + i, title: d['action_label' + s] });
    urls['a' + i] = d['action_url' + s] || d.link;
  });

  return self.registration.showNotification(d.title || 'SubHub', {
    body: d.body || '',
    icon: '/logo.png',
    badge: '/favicon/favicon-96x96.png',
    image: d.image,
    tag: d.tag,
    actions,
    data: { link: d.link, urls }
  });
});
