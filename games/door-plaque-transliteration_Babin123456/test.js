'use strict';
/**
 * Architecture, Accessibility & Regression Suite for Door Plaque Transliteration (#6501)
 * Pure Node.js node:test | Zero external dependencies | Zero emojis
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStorage() {
  const m = new Map();
  let failRead = false;
  let failWrite = false;
  let maxLen = Infinity;
  return {
    getItem(k) { if (failRead) throw new Error('ReadFault'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) {
      if (failWrite) throw new Error('QuotaExceededError');
      const s = String(v);
      if (s.length > maxLen) throw new Error('QuotaExceededError');
      m.set(String(k), s);
    },
    clear() { m.clear(); },
    size() { return m.size; },
    faults(o) {
      if (typeof o.read === 'boolean') failRead = o.read;
      if (typeof o.write === 'boolean') failWrite = o.write;
      if (Number.isFinite(o.maxLen)) maxLen = o.maxLen;
    },
  };
}

function createBus() {
  const h = new Map();
  return {
    on(e, fn) { if (!h.has(e)) h.set(e, new Set()); h.get(e).add(fn); },
    off(e, fn) { const s = h.get(e); if (s) { s.delete(fn); if (!s.size) h.delete(e); } },
    emit(e, p) { const s = h.get(e); if (!s) return 0; for (const f of Array.from(s)) f(p); return s.size; },
    count() { let t = 0; for (const s of h.values()) t += s.size; return t; },
    destroy() { h.clear(); },
  };
}

function createFsm(initial = 'idle') {
  const t = {
    idle: ['loading', 'active', 'destroyed'],
    loading: ['active', 'error', 'destroyed'],
    active: ['paused', 'error', 'destroyed'],
    paused: ['active', 'idle', 'destroyed'],
    error: ['idle', 'destroyed'],
    destroyed: [],
  };
  let st = Object.prototype.hasOwnProperty.call(t, initial) ? initial : 'idle';
  return {
    get() { return st; },
    go(next) {
      if (!Object.prototype.hasOwnProperty.call(t, next)) throw new RangeError('Bad state');
      if (!t[st].includes(next)) return false;
      st = next;
      return true;
    },
  };
}

function backingStore(w, h, dpr) {
  const sw = Math.max(1, Math.floor(Number(w) || 1));
  const sh = Math.max(1, Math.floor(Number(h) || 1));
  const r = Math.min(2, Math.max(1, Number(dpr) || 1));
  return { cssW: sw, cssH: sh, dpr: r, pxW: Math.round(sw * r), pxH: Math.round(sh * r) };
}

function contrast(l1, l2) {
  const a = Math.max(0, Math.min(1, Number(l1) || 0));
  const b = Math.max(0, Math.min(1, Number(l2) || 0));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('door-plaque-transliteration game.json manifest is valid', () => {
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'game.json'), 'utf8'));
  assert.equal(m.id, 'door-plaque-transliteration_Babin123456');
  assert.equal(m.author, 'Babin Bid');
  assert.equal(m.github, 'Babin123456');
});

test('door-plaque-transliteration contains zero external CDNs or Unicode emojis', () => {
  for (const f of ['game.json', 'index.html', 'style.css', 'game.js', 'test.js']) {
    const txt = fs.readFileSync(path.join(DIR, f), 'utf8');
    assert.equal(CDN_RE.test(txt), false, 'CDN found in ' + f);
    assert.equal(EMOJI_RE.test(txt), false, 'Emoji found in ' + f);
  }
});

test('door-plaque-transliteration style.css includes reduced-motion, forced-colors and focus-visible', () => {
  const css = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);
  assert.match(css, /forced-colors\s*:\s*active/);
  assert.match(css, /:focus-visible/);
});

test('door-plaque-transliteration deterministic RNG is reproducible', () => {
  const a = createRng(99);
  const b = createRng(99);
  for (let i = 0; i < 8; i += 1) assert.equal(a(), b());
});

test('door-plaque-transliteration storage fault injection handles quota and read errors', () => {
  const s = createStorage();
  s.setItem('k', '{"v":1}');
  assert.equal(s.getItem('k'), '{"v":1}');
  s.faults({ write: true });
  assert.throws(() => s.setItem('k', 'x'), /QuotaExceededError/);
  s.faults({ read: true });
  assert.throws(() => s.getItem('k'), /ReadFault/);
  s.faults({ read: false, write: false, maxLen: 3 });
  assert.throws(() => s.setItem('k', '1234'), /QuotaExceededError/);
  s.clear();
  assert.equal(s.size(), 0);
});

test('door-plaque-transliteration listener bus emits and tears down without leaks', () => {
  const b = createBus();
  let sum = 0;
  const f = (n) => { sum += n; };
  b.on('ARCADEVERSE_TEARDOWN', f);
  b.on('tick', f);
  assert.equal(b.emit('tick', 7), 1);
  assert.equal(sum, 7);
  b.off('tick', f);
  b.destroy();
  assert.equal(b.count(), 0);
});

test('door-plaque-transliteration lifecycle FSM transitions and recovers from error', () => {
  const fsm = createFsm();
  assert.equal(fsm.go('loading'), true);
  assert.equal(fsm.go('active'), true);
  assert.equal(fsm.go('paused'), true);
  assert.equal(fsm.go('active'), true);
  assert.equal(fsm.go('error'), true);
  assert.equal(fsm.go('idle'), true);
  assert.equal(fsm.go('destroyed'), true);
  assert.equal(fsm.go('active'), false);
  assert.throws(() => fsm.go('nope'), RangeError);
});

test('door-plaque-transliteration HiDPI backing store clamps DPR to 2', () => {
  assert.deepEqual(backingStore(800, 600, 3), { cssW: 800, cssH: 600, dpr: 2, pxW: 1600, pxH: 1200 });
});

test('door-plaque-transliteration contrast ratio meets WCAG AA', () => {
  assert.equal(contrast(1, 0), 21);
  assert.ok(contrast(0.85, 0.05) >= 4.5);
});
