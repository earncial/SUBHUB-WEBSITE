(function () {
'use strict';
if (!('serviceWorker' in navigator)) return;

// Register for every visitor, so the offline page works without push permission
const SW = navigator.serviceWorker.register('/firebase-messaging-sw.js')
  .catch((e) => { console.error('[sw]', e); return null; });

if (!('PushManager' in window) || !('Notification' in window)) return;

const CONFIG = { apiKey: 'AIzaSyAgalwqdWByDjBNh0LwCJD4IGVyulxMVy4', projectId: 'subhub-push', messagingSenderId: '649761428518', appId: '1:649761428518:web:aef4dccff55a738103c2e7' };
const VAPID_KEY = 'BDTlAyCJ-SaTzRQ-nZPshiqnw7fEMUWHX95Sn7S_UQLheNuObThz0nhYpYtc4W0WR7Bf24MMjN1RpHmulCcNzHc';
const KEY = 'subhubWebPush';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
let ready;

const load = (src) => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Failed to load ' + src)); };
  document.head.appendChild(s);
});

function init() {
  ready = ready || (async () => {
    await load(SDK + 'app-compat.js');
    await load(SDK + 'messaging-compat.js');
    if (!firebase.apps.length) firebase.initializeApp(CONFIG);
    const messaging = firebase.messaging();
    messaging.onMessage(show);              // page is open
    return messaging;
  })().catch((e) => { ready = null; throw e; }); // allow a retry
  return ready;
}

async function show({ data }) {
  const d = data || {};
  const reg = await navigator.serviceWorker.ready;
  const actions = [], urls = {};
  ['', '_2', '_3'].forEach((s, i) => {
    if (!d['action_label' + s]) return;
    actions.push({ action: 'a' + i, title: d['action_label' + s] });
    urls['a' + i] = d['action_url' + s] || d.link;
  });
  reg.showNotification(d.title || 'SubHub', {
    body: d.body || '', icon: '/logo.png', badge: '/favicon/favicon-96x96.png',
    image: d.image, tag: d.tag, actions, data: { link: d.link, urls }
  });
}

async function api(method, path, body) {
  const base = (window.SubHub && window.SubHub.API_BASE) || 'https://api.subhub.ng/api';
  const send = () => fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + localStorage.getItem('sh_access_token')
    },
    body: JSON.stringify(body)
  });

  let res = await send();
  if (res.status === 401) {
    const r = await fetch(base + '/auth/refresh-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: localStorage.getItem('sh_refresh_token') })
    });
    const j = r.ok ? await r.json() : {};
    if (j.accessToken) {
      localStorage.setItem('sh_access_token', j.accessToken);
      if (j.refreshToken) localStorage.setItem('sh_refresh_token', j.refreshToken);
      res = await send();
    }
  }
  return res;
}

async function link() {
  if (Notification.permission !== 'granted' || !localStorage.getItem('sh_access_token')) return false;
  try {
    const messaging = await init();
    if (!(await SW)) return false;
    const reg = await navigator.serviceWorker.ready;
    const token = await messaging.getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    const res = await api('POST', '/notifications/register', { token, platform: 'web', label: 'Website' });
    if (res.ok) localStorage.setItem(KEY, token);
    return res.ok;
  } catch (e) {
    console.error('[push]', e);
    return false;
  }
}

async function unlink() {
  const token = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  if (token) await api('DELETE', '/notifications/devices', { token }).catch(() => {});
}

// Call from a button click
async function enable() {
  return (await Notification.requestPermission()) === 'granted' && link();
}

window.SubHubPush = { link, unlink, enable };
link();
})();
