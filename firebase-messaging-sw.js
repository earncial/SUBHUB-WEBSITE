// Dole ya kasance kafin importScripts
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const url = new URL(info.urls?.[event.action] || info.link || '/', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url === url);
      return open ? open.focus() : clients.openWindow(url);
    })
  );
});

importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2l/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey:            'AIzaSyAgalwqdWByDjBNh0LwCJD4IGVyulxMVy4',
  authDomain:        'subhub-push.firebaseapp.com',
  projectId:         'subhub-push',
  storageBucket:     'subhub-push.firebasestorage.app',
  messagingSenderId: '649761428518',
  appId:             '1:649761428518:web:aef4dccff55a738103c2e7'
});

firebase.messaging().onBackgroundMessage(({ data: d = {} }) => {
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