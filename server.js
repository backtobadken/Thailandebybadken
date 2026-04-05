const express = require('express');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'admin-secret';
const PHOTOS_DIR = path.join(__dirname, 'photos');
const STATE_FILE = path.join(__dirname, 'state.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(cookieParser());
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

// ─── Utilities ────────────────────────────────────────────────────────────────

function getPhotos() {
  if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  return fs.readdirSync(PHOTOS_DIR)
    .filter(f => /\.(jpg|jpeg|webp|png)$/i.test(f))
    .sort();
}

function readState() {
  if (!fs.existsSync(STATE_FILE)) fs.writeFileSync(STATE_FILE, '{}', 'utf8');
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); }
  catch { return {}; }
}

function writeState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

const LAST_PHOTO = 'R0012556.JPG';

function shuffle(arr) {
  const rest = arr.filter(f => f.toUpperCase() !== LAST_PHOTO.toUpperCase());
  const last  = arr.find(f  => f.toUpperCase() === LAST_PHOTO.toUpperCase());
  const a = [...rest];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (last) a.push(last);
  return a;
}

// ─── Visitor middleware ────────────────────────────────────────────────────────

function ensureVisitor(req, res, next) {
  let uuid = req.cookies.visitor_id;
  const state = readState();

  if (!uuid || !state[uuid]) {
    uuid = uuidv4();
    const photos = getPhotos();
    state[uuid] = {
      order: shuffle(photos),
      seen: [],
      currentIndex: 0,
      destroyed: false,
      destroyedAt: null,
      startedAt: new Date().toISOString()
    };
    writeState(state);
    res.cookie('visitor_id', uuid, {
      httpOnly: true,
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });
  }

  req.visitorId = uuid;
  req.visitorState = state[uuid];
  next();
}

// ─── Home page ────────────────────────────────────────────────────────────────

app.get('/', ensureVisitor, (req, res) => {
  const photos = getPhotos();
  const total = photos.length;
  const photosJson = JSON.stringify(photos.map(p => `/photos/${p}`));

  // Pick 2 random preview photos (not the last one)
  const previewPool = photos.filter(p => p.toUpperCase() !== LAST_PHOTO.toUpperCase());
  const p1 = previewPool[Math.floor(Math.random() * previewPool.length)];
  const p2 = previewPool[Math.floor(Math.random() * previewPool.length)];

  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Thaïlande</title>
<link rel="icon" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAFklEQVR42mNk+M9Qz0AEYBxVQF8BABu6B1cFzu0hAAAAAElFTkSuQmCC">
<link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400&display=swap" rel="stylesheet">
<style>
  :root { --bg:#000; --fg:#fff; --fg-dim:rgba(255,255,255,.33); --fg-faint:rgba(255,255,255,.18); }
  html.day { --bg:#f0ebe3; --fg:#0a0a0a; --fg-dim:rgba(10,10,10,.35); --fg-faint:rgba(10,10,10,.2); }
  *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 100%; height: 100%;
    background: var(--bg);
    overflow: hidden;
    cursor: default;
    user-select: none;
    transition: background 400ms, color 400ms;
  }

  /* ── Oversized letter groups ── */
  .lg {
    position: fixed;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-weight: 900;
    font-size: 38vh;
    line-height: 0.85;
    color: var(--fg);
    pointer-events: none;
    letter-spacing: -0.02em;
    user-select: none;
  }
  /* TH — top-left, bleeding right and bottom */
  #lg-tl { top: -4vh;  left: -1vw; }
  /* AÏ — top-right, bleeding left and bottom */
  #lg-tr { top: -4vh;  right: -1vw; text-align: right; }
  /* LAN — bottom-left, bleeding top */
  #lg-bl { bottom: -6vh; left: -1vw; }
  /* DE — bottom-right, bleeding top */
  #lg-br { bottom: -6vh; right: -1vw; text-align: right; }

  /* ── Preview photos ── */
  .preview-photo {
    position: fixed;
    object-fit: cover;
    pointer-events: none;
    will-change: transform;
    transition: opacity 800ms ease-in-out;
    opacity: 0;
  }
  #photo-1 {
    width: 22vw;
    aspect-ratio: 3/2;
    top: 8vh;
    left: 50%;
    transform: translateX(-50%);
    z-index: 5;
  }
  #photo-2 {
    width: 18vw;
    aspect-ratio: 2/3;
    bottom: 10vh;
    left: 50%;
    transform: translateX(2vw);
    z-index: 5;
  }

  /* ── Center meta ── */
  #meta {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    text-align: center;
    z-index: 10;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  #meta-counter {
    font-family: 'Space Mono', monospace;
    font-size: 10px;
    letter-spacing: 0.16em;
    color: var(--fg-faint);
  }
  #meta-cta {
    font-family: 'Space Mono', monospace;
    font-size: 10px;
    letter-spacing: 0.16em;
    color: var(--fg-faint);
  }

  /* ── Enter overlay ── */
  #enter-overlay {
    position: fixed;
    inset: 0;
    background: var(--bg);
    z-index: 100;
    opacity: 0;
    pointer-events: none;
    transition: opacity 800ms ease-in-out;
  }
  #enter-overlay.fading { opacity: 1; }

  #theme-btn {
    position: fixed; bottom: 32px; right: 32px;
    width: 14px; height: 14px; border-radius: 50%;
    border: 1.5px solid var(--fg-dim); background: transparent;
    cursor: pointer; z-index: 500; padding: 0; outline: none;
    transition: background 300ms, border-color 300ms;
  }
  html.day #theme-btn { background: var(--fg-dim); }

  #cta {
    position: fixed; bottom: 32px; left: 32px;
    font-family: 'Space Mono', monospace; font-size: 10px;
    letter-spacing: 0.12em; color: var(--fg-faint);
    text-decoration: none; z-index: 20;
    transition: color 300ms, opacity 300ms; opacity: 0.7;
  }
  #cta:hover { opacity: 1; color: var(--fg); }

  /* ── Mobile ── */
  @media (max-width: 768px) {
    /* "THAÏ" haut / "LANDE" bas — deux lignes lisibles */
    .lg { font-size: 40vw; line-height: 0.86; letter-spacing: -0.01em; }
    #lg-tl { top: -2vw; left: -1vw; text-align: left; }
    #lg-tr { display: none; }
    #lg-bl { display: none; }
    #lg-br { display: none; }
    /* Photo unique centrée */
    #photo-1 {
      width: 78vw;
      aspect-ratio: 3/2;
      top: 0; bottom: 0; left: 0; right: 0;
      margin: auto;
      transform: none !important;
      z-index: 5;
    }
    #photo-2 { display: none; }
    /* Meta texte en bas de page */
    #meta {
      top: auto;
      bottom: 28px;
      left: 50%; right: auto;
      transform: translateX(-50%);
    }
    #cta       { font-size: 9px; bottom: 20px; left: 18px; }
    #theme-btn { bottom: 20px; right: 18px; }
  }
</style>
</head>
<body>

<div class="lg" id="lg-tl">TH</div>
<div class="lg" id="lg-tr">AÏ</div>
<div class="lg" id="lg-bl">LAN</div>
<div class="lg" id="lg-br">DE</div>

<img class="preview-photo" id="photo-1" src="/photos/${p1}" alt="">
<img class="preview-photo" id="photo-2" src="/photos/${p2}" alt="">

<div id="meta">
  <div id="meta-counter">→ ${total} IMAGES. UNE SEULE CHANCE.</div>
</div>

<a id="cta" href="https://gbenakpon.com" target="_blank" rel="noopener">gbenakpon.com</a>
<div id="enter-overlay"></div>
<button id="theme-btn" aria-label="Mode jour/nuit"></button>

<script>
// Theme
(function(){ const s=localStorage.getItem('theme')||'night'; if(s==='day') document.documentElement.classList.add('day'); })();
document.getElementById('theme-btn').addEventListener('click', function(e){
  e.stopPropagation();
  const d = document.documentElement.classList.toggle('day');
  localStorage.setItem('theme', d ? 'day' : 'night');
});

// Mobile : regroupe les lettres en "THAÏ" / "LANDE"
if (window.innerWidth <= 768) {
  document.getElementById('lg-tl').textContent = 'THAÏ';
}

// Fade in photos once loaded
['photo-1','photo-2'].forEach(id => {
  const img = document.getElementById(id);
  const show = () => { img.style.opacity = '1'; };
  if (img.complete) show();
  else img.addEventListener('load', show);
});

// Subtle parallax on photos only
let mx = window.innerWidth / 2, my = window.innerHeight / 2;
document.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });

(function loop() {
  if (window.innerWidth > 768) {
    const dx = (mx - window.innerWidth  / 2) * 0.012;
    const dy = (my - window.innerHeight / 2) * 0.012;
    document.getElementById('photo-1').style.transform = 'translateX(calc(-50% + ' + dx + 'px)) translateY(' + dy + 'px)';
    document.getElementById('photo-2').style.transform = 'translateX(calc(2vw + '  + (dx * 1.4) + 'px)) translateY(' + (dy * 1.4) + 'px)';
  }
  requestAnimationFrame(loop);
})();

// Click → gallery
let entering = false;
document.addEventListener('click', e => {
  if (e.target.id === 'cta' || e.target.closest('#cta') || e.target.id === 'theme-btn') return;
  if (entering) return;
  entering = true;
  document.getElementById('enter-overlay').classList.add('fading');
  setTimeout(() => { window.location.href = '/gallery'; }, 800);
});
</script>
</body>
</html>`);
});

// ─── Gallery page ─────────────────────────────────────────────────────────────

app.get('/gallery', ensureVisitor, (req, res) => {
  if (req.visitorState.destroyed) return res.redirect('/destroyed');

  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Thaïlande</title>
<link rel="icon" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAFklEQVR42mNk+M9Qz0AEYBxVQF8BABu6B1cFzu0hAAAAAElFTkSuQmCC">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400&display=swap" rel="stylesheet">
<style>
  :root { --bg:#000; --fg:#fff; --fg-dim:rgba(255,255,255,.33); --fg-faint:rgba(255,255,255,.18); }
  html.day { --bg:#f0ebe3; --fg:#0a0a0a; --fg-dim:rgba(10,10,10,.35); --fg-faint:rgba(10,10,10,.2); }
  *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 100%; height: 100%;
    background: var(--bg);
    overflow: hidden;
    cursor: crosshair;
    user-select: none;
    transition: background 400ms, color 400ms;
  }

  /* ── Stage: current photo + ghost neighbors (Siempre Eric feel) ── */
  #stage {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ghost {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    max-height: 70vh;
    max-width: 18vw;
    object-fit: contain;
    opacity: 0;
    transition: opacity 800ms ease-in-out;
    pointer-events: none;
    filter: brightness(0.35);
  }
  #ghost-prev { right: calc(100% - 9vw); }
  #ghost-next { left: calc(100% - 9vw); }
  #ghost-prev.visible, #ghost-next.visible { opacity: 1; }

  #photo-wrap {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
  }
  #photo {
    max-height: 90vh;
    max-width: 75vw;
    object-fit: contain;
    display: block;
    opacity: 0;
    transition: opacity 800ms ease-in-out;
  }
  #photo.visible { opacity: 1; }

  /* ── Back hint ── */
  #back-hint {
    position: fixed; bottom: 28px; left: 32px;
    font-family: 'Space Mono', monospace; font-size: 11px;
    letter-spacing: 0.12em; color: var(--fg-faint);
    opacity: 0; transition: opacity 500ms ease-in-out;
    pointer-events: none; z-index: 20;
  }

  /* ── Counter ── */
  #counter {
    position: fixed;
    bottom: 28px;
    left: 0; right: 0;
    text-align: center;
    font-family: 'Space Mono', monospace;
    font-size: 11px;
    letter-spacing: 0.12em;
    color: #ffffff33;
    opacity: 0;
    transition: opacity 500ms ease-in-out;
    pointer-events: none;
    z-index: 20;
  }

  /* ── Black fade overlays ── */
  #fade-in-overlay {
    position: fixed; inset: 0;
    background: var(--bg); z-index: 50;
    opacity: 1;
    transition: opacity 800ms ease-in-out;
    pointer-events: none;
  }
  #fade-in-overlay.gone { opacity: 0; }

  #destroy-fade {
    position: fixed; inset: 0;
    background: var(--bg); z-index: 80;
    opacity: 0; pointer-events: none;
    transition: opacity 2000ms ease-in-out;
  }
  #destroy-fade.active { opacity: 1; pointer-events: all; }

  /* ── Circle destruction screen ── */
  #circle-screen {
    position: fixed; inset: 0;
    background: var(--bg);
    display: none;
    z-index: 90;
    overflow: hidden;
  }
  #circle-screen.active { display: block; }
  #ring {
    position: absolute; inset: 0;
    transform-origin: center center;
    animation: slowRotate 90s linear infinite;
    animation-play-state: paused;
  }
  #ring.spinning { animation-play-state: running; }
  @keyframes slowRotate {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  .ring-photo {
    position: absolute;
    object-fit: cover;
    opacity: 0;
    transition: opacity 400ms ease-in-out;
    transform-origin: center center;
  }
  #circle-center {
    position: fixed;
    top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    text-align: center;
    z-index: 95;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  #final-main {
    font-family: 'Space Mono', monospace;
    font-size: 1rem;
    font-weight: 400;
    letter-spacing: 0.06em;
    color: var(--fg);
    text-align: center;
    opacity: 0;
    transition: opacity 1200ms ease-in-out;
  }
  #final-main.visible { opacity: 1; }
  #final-date {
    font-family: 'Space Mono', monospace;
    font-size: 10px;
    color: var(--fg-faint);
    text-align: center;
    letter-spacing: 0.1em;
    opacity: 0;
    transition: opacity 800ms ease-in-out;
  }
  #final-date.visible { opacity: 1; }

  #theme-btn {
    position: fixed; bottom: 32px; right: 32px;
    width: 14px; height: 14px; border-radius: 50%;
    border: 1.5px solid var(--fg-dim); background: transparent;
    cursor: pointer; z-index: 500; padding: 0; outline: none;
    transition: background 300ms, border-color 300ms;
  }
  html.day #theme-btn { background: var(--fg-dim); }

  /* ── Mobile galerie ── */
  @media (max-width: 768px) {
    /* Photo : dimensions naturelles contraintes au viewport, flex du stage centre */
    #photo {
      width: auto;
      height: auto;
      max-width: 100vw;
      max-height: 92vh;
      object-fit: unset;
    }
    .ghost { display: none; }
    #counter   { font-size: 10px; bottom: 20px; }
    #back-hint { font-size: 10px; bottom: 20px; left: 20px; }
    #theme-btn { bottom: 20px; right: 20px; }
    #circle-center #final-main { font-size: 0.85rem; }
    #circle-center #final-date { font-size: 9px; }
  }
</style>
</head>
<body>
<div id="stage">
  <img id="ghost-prev" class="ghost" src="" alt="">
  <div id="photo-wrap">
    <img id="photo" src="" alt="">
  </div>
  <img id="ghost-next" class="ghost" src="" alt="">
</div>
<div id="back-hint">←</div>
<div id="counter"></div>
<div id="fade-in-overlay"></div>
<div id="destroy-fade"></div>
<div id="circle-screen">
  <div id="ring"></div>
  <div id="circle-center">
    <div id="final-main">Ces images n'existent plus.</div>
    <div id="final-date"></div>
  </div>
</div>
<button id="theme-btn" aria-label="Mode jour/nuit"></button>

<script>
// Theme
(function(){ const s=localStorage.getItem('theme')||'night'; if(s==='day') document.documentElement.classList.add('day'); })();
document.getElementById('theme-btn').addEventListener('click', function(e){
  e.stopPropagation();
  const d = document.documentElement.classList.toggle('day');
  localStorage.setItem('theme', d ? 'day' : 'night');
});

const photoEl    = document.getElementById('photo');
const counterEl  = document.getElementById('counter');
const ghostPrev  = document.getElementById('ghost-prev');
const ghostNext  = document.getElementById('ghost-next');
const backHintEl = document.getElementById('back-hint');

let currentId       = null;
let confirmTimer    = null;
let counterShowTimer= null;
let counterHideTimer= null;
let isTransitioning = false;
let currentIndex    = 0;
let totalPhotos     = 0;
let isLastPhoto     = false;
let backHintTimer   = null;

// ── API helpers ───────────────────────────────────────────────────────────────
const api = {
  state:   ()    => fetch('/api/state').then(r => r.json()),
  next:    ()    => fetch('/api/next').then(r => r.json()),
  confirm: (id)  => fetch('/api/confirm/' + id, { method: 'POST' }).then(r => r.json()),
  destroy: ()    => fetch('/api/destroy', { method: 'POST' }).then(r => r.json()),
  prev:    ()    => fetch('/api/prev', { method: 'POST' }).then(r => r.json()),
};

// ── Counter ───────────────────────────────────────────────────────────────────
function showCounter(idx, total) {
  clearTimeout(counterShowTimer);
  clearTimeout(counterHideTimer);
  const pad = n => String(n).padStart(2, '0');
  counterEl.textContent = pad(idx) + ' / ' + pad(total);
  counterShowTimer = setTimeout(() => {
    counterEl.style.opacity = '1';
    counterHideTimer = setTimeout(() => { counterEl.style.opacity = '0'; }, 3000);
  }, 1000);
}

// ── Ghost neighbors (Siempre Eric effect) ────────────────────────────────────
async function updateGhosts(currentIdx) {
  const state = await api.state();
  const order = state.order || [];
  if (!order.length) return;

  const prevIdx = currentIdx - 1;
  const nextIdx = currentIdx + 1;

  if (prevIdx >= 0 && order[prevIdx]) {
    ghostPrev.src = '/photos/' + order[prevIdx];
    ghostPrev.classList.add('visible');
  } else {
    ghostPrev.classList.remove('visible');
  }

  if (nextIdx < order.length && order[nextIdx]) {
    ghostNext.src = '/photos/' + order[nextIdx];
    ghostNext.classList.add('visible');
  } else {
    ghostNext.classList.remove('visible');
  }
}

// ── Load a photo ──────────────────────────────────────────────────────────────
async function loadPhoto(data, stateData) {
  if (data.done) { triggerDestruction(); return; }

  currentId    = data.id;
  currentIndex = stateData.currentIndex;
  totalPhotos  = stateData.total;

  isLastPhoto = (stateData.currentIndex >= stateData.total - 1);
  // Back hint
  clearTimeout(backHintTimer);
  if (currentIndex > 0 && !isLastPhoto) {
    backHintEl.style.opacity = '1';
    backHintTimer = setTimeout(() => { backHintEl.style.opacity = '0'; }, 3000);
  } else {
    backHintEl.style.opacity = '0';
  }

  photoEl.src = data.url;
  await new Promise(resolve => {
    if (photoEl.complete) { resolve(); return; }
    photoEl.addEventListener('load', resolve, { once: true });
    photoEl.addEventListener('error', resolve, { once: true });
  });

  photoEl.classList.add('visible');
  showCounter(currentIndex + 1, totalPhotos);
  updateGhosts(currentIndex);

  clearTimeout(confirmTimer);
  confirmTimer = setTimeout(() => confirmAndAdvance(), 3000);
}

// ── Go back ───────────────────────────────────────────────────────────────────
async function goBack() {
  if (isTransitioning || isLastPhoto) return;
  isTransitioning = true;
  clearTimeout(confirmTimer);
  photoEl.classList.remove('visible');
  ghostPrev.classList.remove('visible');
  ghostNext.classList.remove('visible');
  counterEl.style.opacity = '0';
  backHintEl.style.opacity = '0';
  await sleep(800);
  const result = await api.prev();
  isTransitioning = false;
  if (!result.ok) return;
  const stateData = await api.state();
  await loadPhoto({ id: result.id, url: result.url }, stateData);
}

// ── Advance ───────────────────────────────────────────────────────────────────
async function confirmAndAdvance() {
  if (isTransitioning) return;
  isTransitioning = true;
  clearTimeout(confirmTimer);

  // Fade out
  photoEl.classList.remove('visible');
  ghostPrev.classList.remove('visible');
  ghostNext.classList.remove('visible');
  counterEl.style.opacity = '0';

  if (currentId) await api.confirm(currentId);

  await sleep(800);

  const [next, stateData] = await Promise.all([api.next(), api.state()]);
  isTransitioning = false;

  if (next.done) { triggerDestruction(); return; }
  await loadPhoto(next, stateData);
}

// ── Keyboard / touch ──────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' && !isTransitioning) confirmAndAdvance();
  if (e.key === 'ArrowLeft' && !isTransitioning) goBack();
});
document.addEventListener('click', e => {
  if (e.target.id === 'theme-btn') return;
  if (e.clientX < window.innerWidth * 0.35 && !isTransitioning) { goBack(); return; }
  if (!isTransitioning && e.clientX > window.innerWidth * 0.35) confirmAndAdvance();
});

let touchStartX = 0;
document.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (dx > 60 && !isTransitioning) goBack();
  else if (dx < -60 && !isTransitioning) confirmAndAdvance();
});

// ── Destruction sequence ──────────────────────────────────────────────────────
async function triggerDestruction() {
  const destroyFade = document.getElementById('destroy-fade');
  destroyFade.classList.add('active');

  await sleep(2000);

  // Get seen photos
  const stateData = await api.state();
  const seenUrls  = stateData.seenList || [];

  // Show circle screen
  const circleScreen = document.getElementById('circle-screen');
  const ring         = document.getElementById('ring');
  circleScreen.classList.add('active');

  // Layout
  const W  = window.innerWidth;
  const H  = window.innerHeight;
  const cx = W / 2;
  const cy = H / 2;
  const R  = Math.min(W, H) * 0.38;
  const n  = seenUrls.length || 1;

  // Photo size — fit the circumference
  const maxByCirc = (2 * Math.PI * R / n) * 0.82;
  const photoW = Math.min(110, Math.max(40, maxByCirc));
  const photoH = photoW * 1.4;

  // Build & position each photo
  const imgs = seenUrls.map((url, i) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
    const x     = cx + R * Math.cos(angle);
    const y     = cy + R * Math.sin(angle);
    // tilt = tangent direction + subtle random noise
    const tilt  = (angle * 180 / Math.PI) + 90 + (Math.random() - 0.5) * 18;

    const img = document.createElement('img');
    img.className = 'ring-photo';
    img.src = url;
    img.style.width  = photoW + 'px';
    img.style.height = photoH + 'px';
    img.style.left   = (x - photoW / 2) + 'px';
    img.style.top    = (y - photoH / 2) + 'px';
    img.style.transform = 'rotate(' + tilt + 'deg)';
    ring.appendChild(img);
    return img;
  });

  // Appear one by one
  for (let i = 0; i < imgs.length; i++) {
    await sleep(60);
    imgs[i].style.opacity = '1';
  }

  // Start slow rotation
  ring.classList.add('spinning');
  await sleep(400);

  // Center text
  const finalMain = document.getElementById('final-main');
  const finalDate = document.getElementById('final-date');

  const now = new Date();
  const dateStr = now.toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric'
  }) + ' · ' + String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
  finalDate.textContent = dateStr;

  await sleep(200);
  finalMain.classList.add('visible');
  await sleep(800);
  finalDate.classList.add('visible');

  // Persist destruction after 10s
  setTimeout(async () => { await api.destroy(); }, 10000);
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  const stateData = await api.state();

  if (stateData.destroyed) { window.location.href = '/destroyed'; return; }

  const next = await api.next();

  if (next.done) { triggerDestruction(); return; }

  // Initial fade-in
  await loadPhoto(next, stateData);
  setTimeout(() => {
    document.getElementById('fade-in-overlay').classList.add('gone');
  }, 100);
})();
</script>
</body>
</html>`);
});

// ─── Destroyed page ───────────────────────────────────────────────────────────

app.get('/destroyed', ensureVisitor, (req, res) => {
  const visitor = req.visitorState;
  if (!visitor.destroyed) return res.redirect('/gallery');

  const isoDate = visitor.destroyedAt || visitor.startedAt;

  res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Thaïlande</title>
<link rel="icon" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAFklEQVR42mNk+M9Qz0AEYBxVQF8BABu6B1cFzu0hAAAAAElFTkSuQmCC">
<link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400&display=swap" rel="stylesheet">
<style>
  :root { --bg:#000; --fg:#fff; --fg-dim:rgba(255,255,255,.33); --fg-faint:rgba(255,255,255,.18); }
  html.day { --bg:#f0ebe3; --fg:#0a0a0a; --fg-dim:rgba(10,10,10,.35); --fg-faint:rgba(10,10,10,.2); }
  *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; background: var(--bg); overflow: hidden; transition: background 400ms, color 400ms; }
  #wrap {
    position: fixed; inset: 0;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 18px;
  }
  #main {
    font-family: 'Space Mono', monospace;
    font-size: 1rem; color: var(--fg);
    letter-spacing: 0.04em;
    text-align: center;
    opacity: 0; transition: opacity 1200ms ease-in-out;
  }
  #date {
    font-family: 'Space Mono', monospace;
    font-size: 10px; color: var(--fg-faint);
    letter-spacing: 0.08em;
    opacity: 0; transition: opacity 800ms ease-in-out;
  }
  #theme-btn {
    position: fixed; bottom: 32px; right: 32px;
    width: 14px; height: 14px; border-radius: 50%;
    border: 1.5px solid var(--fg-dim); background: transparent;
    cursor: pointer; z-index: 500; padding: 0; outline: none;
    transition: background 300ms, border-color 300ms;
  }
  html.day #theme-btn { background: var(--fg-dim); }
</style>
</head>
<body>
<div id="wrap">
  <div id="main">Ces images n'existent plus.</div>
  <div id="date"></div>
</div>
<button id="theme-btn" aria-label="Mode jour/nuit"></button>
<script>
// Theme
(function(){ const s=localStorage.getItem('theme')||'night'; if(s==='day') document.documentElement.classList.add('day'); })();
document.getElementById('theme-btn').addEventListener('click', function(e){
  e.stopPropagation();
  const d = document.documentElement.classList.toggle('day');
  localStorage.setItem('theme', d ? 'day' : 'night');
});

const iso = ${JSON.stringify(isoDate)};
const d   = new Date(iso);
const str = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
          + ' · ' + String(d.getHours()).padStart(2,'0') + 'h' + String(d.getMinutes()).padStart(2,'0');
document.getElementById('date').textContent = str;

setTimeout(() => { document.getElementById('main').style.opacity = '1'; }, 400);
setTimeout(() => { document.getElementById('date').style.opacity  = '1'; }, 1200);
</script>
</body>
</html>`);
});

// ─── API ──────────────────────────────────────────────────────────────────────

app.get('/api/state', ensureVisitor, (req, res) => {
  const visitor = req.visitorState;
  const photos  = getPhotos();
  res.json({
    total:        photos.length,
    seen:         visitor.seen.length,
    remaining:    visitor.order.length - visitor.currentIndex,
    destroyed:    visitor.destroyed,
    currentIndex: visitor.currentIndex,
    order:        visitor.order,
    seenList:     visitor.seen.map(p => `/photos/${p}`)
  });
});

app.get('/api/next', ensureVisitor, (req, res) => {
  const visitor = req.visitorState;
  if (visitor.destroyed) return res.json({ done: true, destroyed: true });
  if (visitor.currentIndex >= visitor.order.length) return res.json({ done: true });

  const photo = visitor.order[visitor.currentIndex];
  res.json({ id: photo, url: `/photos/${photo}` });
});

app.post('/api/confirm/:id', ensureVisitor, (req, res) => {
  const { id } = req.params;
  const uuid   = req.visitorId;
  const state  = readState();
  const visitor = state[uuid];
  if (!visitor) return res.status(404).json({ error: 'visitor not found' });

  if (!visitor.seen.includes(id)) visitor.seen.push(id);
  visitor.currentIndex = Math.min(visitor.currentIndex + 1, visitor.order.length);

  writeState(state);
  res.json({
    ok:        true,
    remaining: visitor.order.length - visitor.currentIndex,
    seenPhoto: `/photos/${id}`
  });
});

app.post('/api/destroy', ensureVisitor, (req, res) => {
  const uuid  = req.visitorId;
  const state = readState();
  if (state[uuid]) {
    state[uuid].destroyed   = true;
    state[uuid].destroyedAt = new Date().toISOString();
    writeState(state);
  }
  res.json({ ok: true });
});

app.post('/api/prev', ensureVisitor, (req, res) => {
  const uuid    = req.visitorId;
  const state   = readState();
  const visitor = state[uuid];
  if (!visitor) return res.status(404).json({ error: 'not found' });
  if (visitor.currentIndex <= 0) return res.json({ ok: false, reason: 'at_start' });
  visitor.currentIndex = Math.max(0, visitor.currentIndex - 1);
  writeState(state);
  const photo = visitor.order[visitor.currentIndex];
  res.json({ ok: true, id: photo, url: `/photos/${photo}` });
});

// ─── Photos (with visitor gate) ───────────────────────────────────────────────

app.get('/photos/:filename', ensureVisitor, (req, res) => {
  const { filename } = req.params;
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return res.status(400).send('Invalid filename');
  }
  const filePath = path.join(PHOTOS_DIR, filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');
  res.sendFile(filePath);
});

// ─── Admin ────────────────────────────────────────────────────────────────────

app.get('/admin/reset/:uuid', (req, res) => {
  if (req.query.token !== ADMIN_TOKEN) return res.status(401).json({ error: 'unauthorized' });
  const { uuid } = req.params;
  const state = readState();
  if (!state[uuid]) return res.status(404).json({ error: 'uuid not found' });
  delete state[uuid];
  writeState(state);
  res.json({ reset: true, uuid });
});

app.get('/admin/list', (req, res) => {
  if (req.query.token !== ADMIN_TOKEN) return res.status(401).json({ error: 'unauthorized' });
  const state  = readState();
  const total  = getPhotos().length;
  const list   = Object.entries(state).map(([uuid, v]) => ({
    uuid,
    seen:      v.seen.length,
    total,
    destroyed: v.destroyed,
    startedAt: v.startedAt
  }));
  res.json(list);
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

function init() {
  if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  if (!fs.existsSync(PUBLIC_DIR))  fs.mkdirSync(PUBLIC_DIR,  { recursive: true });
  if (!fs.existsSync(STATE_FILE))  fs.writeFileSync(STATE_FILE, '{}', 'utf8');

  const photos = getPhotos();

  app.listen(PORT, () => {
    console.log('📷  ' + photos.length + ' photos trouvées');
    console.log('🌐  Serveur sur http://localhost:' + PORT);
    console.log('🔑  Admin token : ' + ADMIN_TOKEN);
  });
}

init();
