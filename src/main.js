import * as THREE from 'three';
import './style.css';
import { createQrMatrix, utf8Length } from './qr.js';
import { buildGarden } from './tree.js';
import { BLOSSOMS, SEASONS, getLook } from './seasons.js';
import { SeasonEffects } from './effects.js';
import { Ambience } from './sound.js';
import { sharedUniforms } from './materials.js';
import { hashString } from './random.js';

const MAX_BYTES = 160;
const DEFAULT_TEXT = 'https://example.com/';
const ISO_YAW = Math.PI / 4;
const ISO_PITCH = Math.atan(1 / Math.SQRT2); // true isometric, ~35.3°
const TOP_PITCH = Math.PI / 2;
const TRANSITION = 1.25;
const TAP_SLOP = 6;

const $ = (id) => document.getElementById(id);
const els = {
  stage: $('stage'),
  canvas: $('scene'),
  hint: $('hint'),
  form: $('urlForm'),
  input: $('urlInput'),
  error: $('inputError'),
  share: $('shareBtn'),
  download: $('downloadBtn'),
  info: $('infoBtn'),
  infoPanel: $('infoPanel'),
  sound: $('soundBtn'),
  swatches: $('swatches'),
  toast: $('toast'),
  seasonButtons: [...document.querySelectorAll('[data-season]')],
};

const params = new URLSearchParams(location.search);
const state = {
  text: params.get('u')?.trim() || DEFAULT_TEXT,
  season: SEASONS[params.get('s')] ? params.get('s') : 'ha',
  blossom: BLOSSOMS[params.get('c')] ? params.get('c') : 'dao',
  mode: 'tree',
};
if (utf8Length(state.text) > MAX_BYTES) state.text = DEFAULT_TEXT;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- three.js setup ---------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
// Soft, mostly ambient light for a flat, illustrated look.
const hemi = new THREE.HemisphereLight('#ffffff', '#d8cfbd', 2.4);
const sun = new THREE.DirectionalLight('#fff6e8', 1.5);
sun.position.set(0.55, 1, 0.3);
scene.add(hemi, sun);

const effects = new SeasonEffects(scene);
const ambience = new Ambience();
let garden = null;

function rebuild(regrow = 'all') {
  const matrix = createQrMatrix(state.text);
  const seed = hashString(state.text);
  const look = getLook(state.season, state.blossom);
  if (garden) {
    scene.remove(garden.group);
    garden.dispose();
  }
  garden = buildGarden(matrix, look, { seed, regrow });
  sharedUniforms.uSize.value = matrix.size;
  scene.add(garden.group);
  effects.setup(look, garden.info, seed);
  ambience.setLevels(look.sound);
  sharedUniforms.uGrow.value = reducedMotion ? 100 : 0;
}

// ---- view: isometric tree ⇄ top-down QR ---------------------------------
const view = { e: 0, yaw: ISO_YAW, anim: null, velocity: 0 };
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function setMode(mode) {
  if (mode === state.mode) return;
  state.mode = mode;
  const toE = mode === 'qr' ? 1 : 0;
  const base = mode === 'qr' ? 0 : ISO_YAW;
  const turn = Math.PI * 2;
  const toYaw = base + Math.round((view.yaw - base) / turn) * turn;
  const span = Math.max(0.35, Math.abs(toE - view.e));
  view.anim = { fromE: view.e, toE, fromYaw: view.yaw, toYaw, t: 0, dur: reducedMotion ? 0.01 : TRANSITION * span };
  view.velocity = 0;
  els.hint.textContent = mode === 'qr' ? 'Chạm để xem lại cây' : 'Chạm vào cây để xem mã QR';
  els.canvas.setAttribute('aria-label', mode === 'qr' ? 'Đang hiện mã QR. Chạm để xem lại cây' : 'Cây QR. Chạm để xem mã QR');
  ambience.chime();
}
const toggleMode = () => setMode(state.mode === 'qr' ? 'tree' : 'qr');

function updateView(dt) {
  const a = view.anim;
  if (a) {
    a.t += dt;
    const k = Math.min(1, a.t / a.dur);
    const s = easeInOutCubic(k);
    view.e = THREE.MathUtils.lerp(a.fromE, a.toE, s);
    view.yaw = THREE.MathUtils.lerp(a.fromYaw, a.toYaw, s);
    if (k >= 1) view.anim = null;
  } else if (state.mode === 'tree' && !drag.active) {
    view.yaw += view.velocity * dt;
    view.velocity *= Math.pow(0.03, dt);
  }
}

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _q = new THREE.Quaternion();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _back = new THREE.Vector3();
const _target = new THREE.Vector3();

function frameOf(points, pad) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    const x = p.dot(_right);
    const y = p.dot(_up);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: (maxX - minX) * pad, h: (maxY - minY) * pad };
}

function updateCamera() {
  const { clientWidth: width, clientHeight: height } = els.stage;
  if (!width || !height || !garden) return;
  const pitch = THREE.MathUtils.lerp(ISO_PITCH, TOP_PITCH, view.e);
  _euler.set(-pitch, view.yaw, 0, 'YXZ');
  _q.setFromEuler(_euler);
  _right.set(1, 0, 0).applyQuaternion(_q);
  _up.set(0, 1, 0).applyQuaternion(_q);
  _back.set(0, 0, 1).applyQuaternion(_q);

  const a = frameOf(garden.info.fitTree, 1.06);
  const b = frameOf(garden.info.fitQr, 1);
  const lerp = (x, y) => THREE.MathUtils.lerp(x, y, view.e);
  const aspect = width / height;
  const viewH = Math.max(lerp(a.h, b.h), lerp(a.w, b.w) / aspect);

  camera.left = (-viewH * aspect) / 2;
  camera.right = (viewH * aspect) / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();

  _target.copy(_right).multiplyScalar(lerp(a.cx, b.cx)).addScaledVector(_up, lerp(a.cy, b.cy));
  camera.position.copy(_target).addScaledVector(_back, 1500);
  camera.quaternion.copy(_q);
}

function resize() {
  const { clientWidth: width, clientHeight: height } = els.stage;
  renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe(els.stage);

// ---- render loop ----------------------------------------------------------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  sharedUniforms.uTime.value += dt;
  sharedUniforms.uGrow.value += dt;
  updateView(dt);
  sharedUniforms.uWind.value = reducedMotion ? 0.3 * (1 - view.e) : 1 - view.e;
  sharedUniforms.uQr.value = THREE.MathUtils.smoothstep(view.e, 0.35, 1);
  effects.setVisible(view.e < 0.2);
  effects.update(dt, sharedUniforms.uTime.value);
  updateCamera();
  renderer.render(scene, camera);
});

function capture() {
  // The page colour (it changes with the season) doubles as the QR quiet zone.
  scene.background = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.background = null;
  return url;
}

// ---- pointer: tap toggles, drag spins the tree -----------------------------
const drag = { active: false, x: 0, y: 0, moved: 0, last: 0 };

els.canvas.addEventListener('pointerdown', (e) => {
  drag.active = true;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.moved = 0;
  drag.last = performance.now();
  view.velocity = 0;
  els.canvas.setPointerCapture(e.pointerId);
});
els.canvas.addEventListener('pointermove', (e) => {
  if (!drag.active) return;
  const dx = e.clientX - drag.x;
  drag.moved += Math.hypot(dx, e.clientY - drag.y);
  drag.x = e.clientX;
  drag.y = e.clientY;
  if (state.mode !== 'tree' || view.anim || drag.moved < TAP_SLOP) return;
  const now = performance.now();
  const step = -dx * 0.008;
  view.yaw += step;
  view.velocity = THREE.MathUtils.clamp(step / Math.max(0.008, (now - drag.last) / 1000), -5, 5);
  drag.last = now;
  els.canvas.classList.add('is-dragging');
});
const endDrag = (e) => {
  if (!drag.active) return;
  drag.active = false;
  els.canvas.classList.remove('is-dragging');
  if (e.type === 'pointerup' && drag.moved < TAP_SLOP) toggleMode();
  if (performance.now() - drag.last > 80) view.velocity = 0;
};
els.canvas.addEventListener('pointerup', endDrag);
els.canvas.addEventListener('pointercancel', endDrag);
els.canvas.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    toggleMode();
  }
});
els.hint.addEventListener('click', toggleMode);

// ---- text input -----------------------------------------------------------
let debounce = null;

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = !message;
  els.input.setAttribute('aria-invalid', String(Boolean(message)));
}

function applyText() {
  clearTimeout(debounce);
  const text = els.input.value.trim();
  if (!text) return showError('Hãy nhập một liên kết hoặc nội dung.');
  if (utf8Length(text) > MAX_BYTES) return showError(`Nội dung hơi dài — tối đa khoảng ${MAX_BYTES} ký tự.`);
  showError('');
  if (text === state.text) return;
  state.text = text;
  rebuild('all');
  syncUrl();
}

els.input.value = state.text;
els.input.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(applyText, 600);
});
els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  applyText();
  els.input.blur();
});

// ---- seasons and blossom colours --------------------------------------------
function renderSeasonUi() {
  document.documentElement.dataset.season = state.season;
  document.querySelector('meta[name="theme-color"]').content = state.season === 'dong' ? '#edf1f4' : '#f6f1e7';
  for (const btn of els.seasonButtons) btn.setAttribute('aria-checked', String(btn.dataset.season === state.season));
  els.swatches.classList.toggle('is-visible', state.season === 'xuan');
  for (const btn of els.swatches.children) btn.setAttribute('aria-checked', String(btn.dataset.blossom === state.blossom));
}

for (const [key, blossom] of Object.entries(BLOSSOMS)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch';
  btn.dataset.blossom = key;
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-label', blossom.label);
  btn.title = blossom.label;
  btn.style.setProperty('--swatch', blossom.swatch);
  btn.addEventListener('click', () => {
    if (state.blossom === key) return;
    state.blossom = key;
    renderSeasonUi();
    rebuild('season');
    syncUrl();
  });
  els.swatches.append(btn);
}

for (const btn of els.seasonButtons) {
  btn.addEventListener('click', () => {
    if (state.season === btn.dataset.season) return;
    state.season = btn.dataset.season;
    renderSeasonUi();
    rebuild('season');
    syncUrl();
  });
}

// ---- share, download, sound, info -------------------------------------------
function syncUrl() {
  const p = new URLSearchParams({ u: state.text, s: state.season });
  if (state.season === 'xuan') p.set('c', state.blossom);
  history.replaceState(null, '', `${location.pathname}?${p}`);
}

let toastTimer = null;
function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2200);
}

els.share.addEventListener('click', async () => {
  syncUrl();
  const url = location.href;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Cây QR', text: 'Nhìn từ trên xuống, cái cây này là một mã QR!', url });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Đã sao chép liên kết chia sẻ');
  } catch {
    window.prompt('Sao chép liên kết này:', url);
  }
});

els.download.addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = capture();
  link.download = state.mode === 'qr' ? 'cay-qr-ma-qr.png' : 'cay-qr.png';
  link.click();
  toast(state.mode === 'qr' ? 'Đã tải ảnh mã QR' : 'Đã tải ảnh cây — chạm vào cây để tải ảnh mã QR');
});

const SOUND_ON = '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8"/>';
const SOUND_OFF = '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5m0-5l-5 5"/>';
els.sound.hidden = !ambience.supported;
els.sound.addEventListener('click', async () => {
  const on = !ambience.enabled;
  els.sound.setAttribute('aria-pressed', String(on));
  els.sound.setAttribute('aria-label', on ? 'Tắt âm thanh' : 'Bật âm thanh');
  els.sound.querySelector('svg').innerHTML = on ? SOUND_ON : SOUND_OFF;
  await ambience.setEnabled(on);
});

function setInfoOpen(open) {
  els.infoPanel.hidden = !open;
  els.info.setAttribute('aria-expanded', String(open));
}
els.info.addEventListener('click', (e) => {
  e.stopPropagation();
  setInfoOpen(els.infoPanel.hidden);
});
document.addEventListener('click', (e) => {
  if (!els.infoPanel.hidden && !els.infoPanel.contains(e.target)) setInfoOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setInfoOpen(false);
});

// ---- go ------------------------------------------------------------------
renderSeasonUi();
rebuild('all');
resize();

if (import.meta.env.DEV) window.__qrTree = { state, view, setMode, capture, scene };
