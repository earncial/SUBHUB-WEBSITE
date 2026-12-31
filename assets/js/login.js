/* ============================================================
   SubHub — login.js
   Login page: password + browser password manager.
   Needs config.js first. PIN is in pin.js, reset in forgot.js.
============================================================ */
(function () {
'use strict';
const { $, K, store, setIcon, setLoading, errorFeedback, showToast, apiCall,
        procHide, errorSheet, proc, app, state, HOME_URL, getDeviceId } = window.SubHub;

const card = $('card');

/* ---- saved account ---- */
function readSaved(){
  try { const j = JSON.parse(store.get(K.remember)); if (j && j.identifier) return { username:j.identifier, fullName:j.fullName || '', avatar:j.avatar || '' }; } catch(e){}
  return null;
}
function writeSaved(username, fullName, avatar){
  const old = readSaved();
  if (avatar === undefined && old && old.username === username) avatar = old.avatar;
  store.set(K.remember, JSON.stringify({ identifier:username, fullName:fullName || '', avatar:avatar || '' }));
}
const userPhoto = u => (u && (u.avatar || u.profilePicture || u.profileImage || u.photo)) || undefined;
const DEFAULT_AVATAR = '/assets/images/avatar.png';
const displayName = s => s.fullName || s.username;
function initials(n){ const w = String(n || '?').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
function setAvatar(el, s){
  el.textContent = initials(displayName(s));
  const id = (el._av = (el._av || 0) + 1);
  const sources = [s.avatar, DEFAULT_AVATAR].filter(Boolean);
  (function next(i){
    if (i >= sources.length) return;
    const img = new Image();
    img.alt = '';
    img.onload = () => { if (el._av === id) { el.textContent = ''; el.appendChild(img); } };
    img.onerror = () => next(i + 1);
    img.src = sources[i];
  })(0);
}

/* ---- screens ---- */
const navStack = [];
function backAvailable(){
  if (state.mode === 'pin') return !!(window.SubHubPin && window.SubHubPin.canBack());
  if (state.mode === 'pw' && state.editing) return true;
  return navStack.length > 0;
}
function updateBack(){
  const on = backAvailable();
  $('backBtn').hidden = !on;
  card.classList.toggle('has-back', on);
}
function go(mode){ if (state.mode !== mode) navStack.push(state.mode); state.mode = mode; state.editing = false; render(); }
function goBack(){
  if (state.mode === 'pin') { if (window.SubHubPin && window.SubHubPin.back()) updateBack(); return true; }
  if (state.mode === 'pw' && state.editing) { state.editing = false; render(); return true; }
  const prev = navStack.pop();
  if (!prev) return false;
  state.mode = prev; state.editing = false; render();
  return true;
}
function render(animate){
  const m = state.mode, s = state.saved;
  card.dataset.mode = m;
  card.querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(m); });
  $('credentialGroup').hidden = !(m === 'first' || (m === 'pw' && state.editing));
  $('identity').hidden = !(m === 'pw' && !state.editing);

  $('title').textContent = m === 'pin' ? 'Create your PIN' : 'Welcome back!';
  $('subtitle').textContent = m === 'pin' ? 'This 4-digit PIN confirms every purchase on SubHub.'
    : m === 'pw' ? 'Enter your password to continue' : 'Log in to your SubHub account';
  if (m === 'pw' && s) {
    setAvatar($('avatar'), s);
    $('identityName').textContent = displayName(s);
    $('identityHandle').textContent = s.fullName ? '@' + s.username : '';
  }
  document.body.classList.toggle('pin-mode', m === 'pin');
  updateBack();
  if (animate !== false) { card.classList.remove('enter','shake'); void card.offsetWidth; card.classList.add('enter'); }
}

/* ---- password login ---- */
function clearErrors(){
  ['credential','password'].forEach(f => { $(f).classList.remove('invalid'); $(f + 'Error').classList.remove('show'); });
  $('formError').classList.remove('show');
}
async function handleSignIn(e){
  e.preventDefault();
  if (app.busy) return;
  clearErrors();

  const needsCred = state.mode === 'first' || state.editing;
  const credential = needsCred ? $('credential').value.trim() : state.saved.username;
  const password = $('password').value;

  let bad = false;
  if (!credential) { $('credential').classList.add('invalid'); $('credentialError').classList.add('show'); bad = true; }
  if (!password)   { $('password').classList.add('invalid');   $('passwordError').classList.add('show');   bad = true; }
  if (bad) { errorFeedback(card); return; }

  app.busy = true;
  const btn = $('loginBtn'); setLoading(btn, true);
  const data = await apiCall('/auth/signin', { method:'POST', body:JSON.stringify({ credential, password, deviceId:getDeviceId() }) });

  if (!data || !data.success) {
    app.busy = false; setLoading(btn, false);
    errorSheet('Login failed', (data && data.message) || 'Invalid credentials. Please try again.');
    return;
  }

  store.set(K.access, data.accessToken);
  store.set(K.refresh, data.refreshToken);
  const user = data.user || {};
  const username = String(user.username || credential).toLowerCase();
  if (state.mode !== 'first' || $('rememberMe').checked) writeSaved(username, user.fullName, userPhoto(user)); else store.del(K.remember);

  await saveToBrowser(credential, password);
  finishLogin(data);
}

/* Offers to save the password in the browser. The browser can then fill it
   using the phone's own screen lock or fingerprint, where supported. */
async function saveToBrowser(id, password){
  if (!window.PasswordCredential) return;          // other browsers prompt by themselves
  try { await navigator.credentials.store(new PasswordCredential({ id, password })); } catch (e) {}
}

function finishLogin(data){
  const u = (data && data.user) || {};
  const flag = u.transactionPinSet !== undefined ? u.transactionPinSet : data.transactionPinSet;
  if (flag === false && window.SubHubPin) {
    showToast('Login successful', 'One more step: create your transaction PIN.', 'success', 2200);
    window.SubHubPin.show();
    return;
  }
  goHome();
}
function goHome(){
  procHide();
  showToast('Login successful', 'Welcome back! Taking you to your dashboard\u2026', 'success', 1000);
  setTimeout(() => location.replace(HOME_URL), 600);
}

function showLoginWith(username){
  navStack.length = 0;
  state.mode = 'first'; state.editing = false; render();
  $('credential').value = username; $('password').value = '';
  setTimeout(() => $('password').focus(), 80);
}
window.SubHubLogin = { showLoginWith, render, goHome, updateBack, resetNav(){ navStack.length = 0; } };

/* ---- init ---- */
function applyTheme(dark){
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  $('iconMoon').toggleAttribute('hidden', dark); $('iconSun').toggleAttribute('hidden', !dark);
}
const isDark = () => store.get(K.dark) === '1';
applyTheme(isDark());
$('themeToggle').addEventListener('click', () => { const d = !isDark(); store.set(K.dark, d ? '1' : '0'); applyTheme(d); });

$('procLogo').addEventListener('error', () => { $('procLogo').hidden = true; $('procFb').hidden = false; });
proc.btn.addEventListener('click', () => { procHide(); if (state.mode !== 'pin') ($('credentialGroup').hidden ? $('password') : $('credential')).focus(); });
$('procClose').addEventListener('click', procHide);
proc.ov.addEventListener('click', e => { if (e.target === proc.ov && !proc.box.hidden) procHide(); });
$('backBtn').addEventListener('click', goBack);
$('loginForm').addEventListener('submit', handleSignIn);
$('changeIdBtn').addEventListener('click', () => {
  state.editing = true; render(false);
  $('credential').value = state.saved.username; $('credential').focus(); $('credential').select();
});
document.querySelectorAll('[data-eye]').forEach(btn => btn.addEventListener('click', () => {
  const inp = $(btn.dataset.eye), hide = inp.type === 'password';
  inp.type = hide ? 'text' : 'password';
  setIcon(btn.querySelector('svg'), hide ? 'eyeoff' : 'eye');
  btn.setAttribute('aria-label', hide ? 'Hide password' : 'Show password');
}));
['credential','password'].forEach(f => $(f).addEventListener('input', () => {
  $(f).classList.remove('invalid'); $(f + 'Error').classList.remove('show'); $('formError').classList.remove('show');
}));

/* old sign-up links now go to the separate page */
const q = new URLSearchParams(location.search);
if (q.get('ref') || q.get('mode') === 'signup' || location.hash === '#signup') { location.replace('/sign-up' + location.search); return; }

state.saved = readSaved();
state.mode = state.saved ? 'pw' : 'first';
render();
if (q.get('u')) { history.replaceState(null, '', location.pathname); showLoginWith(q.get('u')); }
})();
