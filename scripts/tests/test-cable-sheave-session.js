'use strict';
/**
 * Session FSM, pause freeze, focus trap, hub audio bridge, versioned storage
 * and teardown checks for games/cable-sheave_babin123456.
 *
 * The real index.html is parsed into a small fake DOM and the real game.js is
 * executed inside a node:vm sandbox, so these tests exercise the shipped code.
 *
 * Run: node --test scripts/tests/test-cable-sheave-session.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GAME_DIR = path.resolve(__dirname, '../../games/cable-sheave_babin123456');
const HTML = fs.readFileSync(path.join(GAME_DIR, 'index.html'), 'utf8');
const JS = fs.readFileSync(path.join(GAME_DIR, 'game.js'), 'utf8');
const CSS = fs.readFileSync(path.join(GAME_DIR, 'style.css'), 'utf8');
const STORAGE_KEY = 'cable-sheave_babin123456:profile';
const VOID_TAGS = new Set(['meta', 'link', 'input', 'br', 'img']);

/* ---------------------------------------------------------------- */
/* Fake DOM                                                         */
/* ---------------------------------------------------------------- */

function makeTarget(obj) {
  const map = new Map();
  obj.addEventListener = (type, fn) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
  };
  obj.removeEventListener = (type, fn) => {
    if (map.has(type)) map.get(type).delete(fn);
  };
  obj.dispatch = (type, event) => {
    const e = Object.assign({ type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, event);
    (map.get(type) ? Array.from(map.get(type)) : []).forEach((fn) => fn(e));
    return e;
  };
  obj.listenerCount = () => Array.from(map.values()).reduce((n, set) => n + set.size, 0);
  return obj;
}

class FakeEl {
  constructor(doc, tag) {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.attrs = {};
    this.style = {};
    this.hidden = false;
    this.className = '';
    this.value = '';
    this.isConnected = true;
    this._text = '';
    makeTarget(this);
  }
  get classList() {
    const el = this;
    const list = () => el.className.split(/\s+/).filter(Boolean);
    return {
      add(c) { if (!list().includes(c)) el.className = list().concat(c).join(' '); },
      remove(c) { el.className = list().filter((x) => x !== c).join(' '); },
      contains(c) { return list().includes(c); }
    };
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  set innerHTML(v) {
    if (v !== '') throw new Error('fake DOM only supports clearing innerHTML');
    this.children.forEach((c) => { c.isConnected = false; });
    this.children = [];
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  descendants() {
    const out = [];
    const walk = (n) => n.children.forEach((c) => { out.push(c); walk(c); });
    walk(this);
    return out;
  }
  contains(n) {
    for (let cur = n; cur; cur = cur.parent) if (cur === this) return true;
    return false;
  }
  querySelector(sel) {
    if (sel === '[data-autofocus]') return this.descendants().find((n) => 'data-autofocus' in n.attrs) || null;
    throw new Error('unsupported selector ' + sel);
  }
  querySelectorAll(sel) {
    if (!/^button:not/.test(sel)) throw new Error('unsupported selector ' + sel);
    return this.descendants().filter((n) => (n.tagName === 'BUTTON' || n.tagName === 'INPUT') && !('disabled' in n.attrs));
  }
  getContext() {
    const el = this;
    if (!el.ctx2d) {
      el.drawCalls = 0;
      el.ctx2d = new Proxy({}, {
        get(t, k) {
          if (k in t) return t[k];
          return () => { if (k === 'clearRect') el.drawCalls += 1; };
        },
        set(t, k, v) { t[k] = v; return true; }
      });
    }
    return el.ctx2d;
  }
  focus() { this.doc.activeElement = this; }
  click() { this.dispatch('click', { target: this }); }
}

function parseHtml(doc) {
  const body = new FakeEl(doc, 'body');
  const stack = [body];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  const bodyStart = HTML.indexOf('<body');
  const bodyTag = /<body([^>]*)>/.exec(HTML);
  const source = HTML.slice(bodyStart + bodyTag[0].length);
  let m;
  while ((m = tagRe.exec(source))) {
    const [, closing, rawTag, rawAttrs] = m;
    const tag = rawTag.toLowerCase();
    if (tag === 'script') continue;
    if (closing) {
      if (!VOID_TAGS.has(tag) && stack.length > 1) stack.pop();
      continue;
    }
    const el = new FakeEl(doc, tag);
    const attrRe = /([a-zA-Z_:][\w:.-]*)(?:="([^"]*)")?/g;
    let a;
    while ((a = attrRe.exec(rawAttrs.replace(/\/$/, '')))) {
      if (a[1] === 'hidden') el.hidden = true;
      else if (a[1] === 'class') el.className = a[2] || '';
      else if (a[1] === 'value') el.value = a[2] || '';
      else if (a[1] === 'width' || a[1] === 'height') el[a[1]] = Number(a[2]);
      el.attrs[a[1]] = a[2] === undefined ? '' : a[2];
      if (a[1] === 'id') doc.byId.set(a[2], el);
    }
    stack[stack.length - 1].appendChild(el);
    if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(rawAttrs)) stack.push(el);
  }
  return body;
}

/* ---------------------------------------------------------------- */
/* Boot helper                                                      */
/* ---------------------------------------------------------------- */

function createStorage(initial, faults) {
  const map = new Map(Object.entries(initial || {}));
  const f = faults || {};
  return {
    map,
    getItem(k) {
      if (f.read) throw new Error('read blocked');
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (f.write) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem(k) { map.delete(k); }
  };
}

function boot(options) {
  const opts = options || {};
  const doc = makeTarget({ byId: new Map(), activeElement: null, hidden: false });
  doc.createElement = (tag) => new FakeEl(doc, tag);
  doc.getElementById = (id) => doc.byId.get(id) || null;
  doc.body = parseHtml(doc);
  doc.activeElement = doc.body;

  const audioLog = { created: 0, suspend: 0, resume: 0, close: 0, state: 'running', gain: null };
  class FakeAudioContext {
    constructor() {
      audioLog.created += 1;
      audioLog.state = 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    get state() { return audioLog.state; }
    suspend() { audioLog.suspend += 1; audioLog.state = 'suspended'; return Promise.resolve(); }
    resume() { audioLog.resume += 1; audioLog.state = 'running'; return Promise.resolve(); }
    close() { audioLog.close += 1; audioLog.state = 'closed'; return Promise.resolve(); }
    createGain() {
      const node = {
        gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      };
      if (!audioLog.gain) audioLog.gain = node.gain;
      return node;
    }
    createOscillator() {
      return { type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
    }
  }

  const posted = [];
  const parent = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
  const frames = new Map();
  let nextFrame = 1;
  const clock = { now: 1000 };

  const win = makeTarget({
    document: doc,
    parent: opts.standalone ? null : parent,
    requestAnimationFrame(cb) { const id = nextFrame++; frames.set(id, cb); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    AudioContext: opts.noAudio ? undefined : FakeAudioContext,
    Math, JSON, Number, String, Object, Array, isFinite, Promise
  });
  win.window = win;
  win.self = win;
  if (opts.standalone) win.parent = win;
  if (opts.storageThrowsOnAccess) {
    Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError'); } });
  } else {
    win.localStorage = opts.storage || createStorage();
  }
  vm.createContext(win);
  vm.runInContext(JS, win, { filename: 'cable-sheave-game.js' });

  const env = {
    win, doc, selfWindow: vm.runInContext('window', win), audioLog, posted, frames,
    el: (id) => doc.getElementById(id),
    state: () => win.CableSheaveSession.getState(),
    snap: () => win.CableSheaveSession.getSnapshot(),
    key(key, extra) {
      return doc.dispatch('keydown', Object.assign({ key }, extra || {}));
    },
    click(id) { env.el(id).click(); },
    /** Advance fake time in 16 ms animation frames. Only scheduled frames run. */
    run(ms) {
      let left = ms;
      while (left > 0) {
        const step = Math.min(16, left);
        clock.now += step;
        left -= step;
        const pending = Array.from(frames.entries());
        frames.clear();
        pending.forEach(([, cb]) => cb(clock.now));
      }
    },
    /** Time passes but no frame fires (a frozen or background tab). */
    idle(ms) { clock.now += ms; },
    nextFrame() {
      const pending = Array.from(frames.entries());
      frames.clear();
      clock.now += 16;
      pending.forEach(([, cb]) => cb(clock.now));
    },
    start() { env.click('btn-start'); },
    speed(v) {
      env.el('speed-slider').value = String(v);
      env.el('speed-slider').dispatch('input', { target: env.el('speed-slider') });
    }
  };
  return env;
}

/* ---------------------------------------------------------------- */
/* Static contract                                                  */
/* ---------------------------------------------------------------- */

test('game.js only uses element ids that exist in index.html', () => {
  const used = new Set();
  JS.replace(/\$\('([a-z-]+)'\)/g, (_, id) => { used.add(id); return ''; });
  const present = new Set();
  HTML.replace(/\sid="([^"]+)"/g, (_, id) => { present.add(id); return ''; });
  assert.ok(used.size > 15, 'expected the game to look up many elements');
  used.forEach((id) => assert.ok(present.has(id), 'missing #' + id + ' in index.html'));
});

test('game files contain no emoji, no CDN, no top navigation and responsive and reduced-motion rules', () => {
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  [HTML, JS, CSS].forEach((src) => assert.equal(emoji.test(src), false));
  [HTML, JS, CSS].forEach((src) => assert.equal(/https?:\/\//.test(src), false));
  assert.equal(/(?:top|parent)\.location/.test(JS), false);
  assert.match(CSS, /prefers-reduced-motion:\s*reduce/);
  assert.match(CSS, /max-width:\s*700px/);
});

test('game folder keeps exactly the four allowed files', () => {
  assert.deepEqual(fs.readdirSync(GAME_DIR).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
});

/* ---------------------------------------------------------------- */
/* FSM                                                              */
/* ---------------------------------------------------------------- */

test('FSM starts in START and only legal transitions are taken', () => {
  const g = boot();
  assert.equal(g.state(), 'START');
  g.key('p');
  g.key('Escape');
  g.key('w');
  assert.equal(g.state(), 'START', 'P, Escape and W do nothing before a run');
  assert.equal(g.snap().speed, 5);
  g.start();
  assert.equal(g.state(), 'PLAYING');
  g.key('p');
  assert.equal(g.state(), 'PAUSED');
  g.key('Escape');
  assert.equal(g.state(), 'PLAYING');
  g.click('btn-pause');
  assert.equal(g.state(), 'PAUSED');
  g.click('btn-resume');
  assert.equal(g.state(), 'PLAYING');
});

test('help opens from START, PLAYING and PAUSED and always returns to where it came from', () => {
  const g = boot();
  g.click('btn-start-help');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('Escape');
  assert.equal(g.state(), 'START');

  g.start();
  g.click('btn-help');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('p');
  assert.equal(g.state(), 'HELP_MODAL', 'P does not skip the help overlay');
  g.click('btn-close-help');
  assert.equal(g.state(), 'PLAYING');

  g.key('p');
  g.click('btn-pause-help');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('h');
  assert.equal(g.state(), 'PAUSED');
});

test('a derailment at a tower ends the run in GAME_OVER and records it', () => {
  const g = boot();
  g.start();
  g.speed(10);
  g.run(6000);
  const s = g.snap();
  assert.equal(s.state, 'GAME_OVER');
  assert.equal(s.failed, true);
  assert.equal(s.profile.runs, 1);
  assert.equal(g.el('over-title').textContent, 'Derailment on shift 1');
  assert.match(g.el('over-summary').textContent, /lost at \d+% of the line/);
  assert.equal(g.el('btn-over-retry').textContent, 'Retry shift 1 (R)');
  assert.equal(g.frames.size, 0, 'the loop stops in GAME_OVER');
  assert.equal(g.el('over-modal').hidden, false);
});

test('slow speed passes both towers while fast speed is only safe away from them', () => {
  const slow = boot();
  slow.start();
  slow.speed(4);
  slow.run(26000);
  assert.equal(slow.snap().done, true);
  assert.equal(slow.state(), 'PLAYING');

  const edge = boot();
  edge.start();
  edge.speed(5.5);
  edge.run(14000);
  assert.equal(edge.state(), 'PLAYING', '5.5 m/s is still allowed at the towers');
});

/* ---------------------------------------------------------------- */
/* Freeze / resume                                                  */
/* ---------------------------------------------------------------- */

test('cabin position advances 0.012 per m/s per second of play time', () => {
  const g = boot();
  g.start();
  g.run(2000 + 16);
  const s = g.snap();
  assert.ok(Math.abs(s.pos - 5 * 0.012 * 2) < 0.005, 'pos ' + s.pos);
  assert.ok(Math.abs(s.clock - 2) < 0.04, 'clock ' + s.clock);
  assert.equal(g.el('prog-val').textContent, Math.round(s.pos * 100) + '%');
});

test('pause freezes position, sway, wind clock and drawing; resume has no jump', () => {
  const g = boot();
  g.start();
  g.run(3000);
  const before = g.snap();
  g.key('p');
  assert.equal(g.frames.size, 0, 'no animation frame is scheduled while paused');
  const drawsAtPause = g.el('tram-canvas').drawCalls;
  g.idle(120000);
  g.run(5000);
  const during = g.snap();
  assert.equal(during.pos, before.pos);
  assert.equal(during.sway, before.sway);
  assert.equal(during.clock, before.clock);
  assert.equal(g.el('tram-canvas').drawCalls, drawsAtPause, 'no redraw while frozen');

  g.key('p');
  g.idle(90000);
  g.nextFrame();
  g.nextFrame();
  const after = g.snap();
  assert.ok(after.clock - before.clock <= 0.04, 'clock jump after resume: ' + (after.clock - before.clock));
  assert.ok(after.pos - before.pos < 0.001);
});

test('a long stalled frame is clamped to 50 ms of simulation', () => {
  const g = boot();
  g.start();
  g.nextFrame();
  const t0 = g.snap().clock;
  g.idle(5000);
  g.nextFrame();
  assert.ok(g.snap().clock - t0 <= 0.0501);
});

test('wind gusts follow the simulation clock, not the wall clock', () => {
  const play = (idleMs) => {
    const g = boot();
    g.start();
    g.run(2000);
    g.key('p');
    g.idle(idleMs);
    g.key('p');
    g.run(2000);
    return g.snap();
  };
  const quick = play(10);
  const slow = play(600000);
  assert.equal(slow.sway, quick.sway);
  assert.equal(slow.clock, quick.clock);
  assert.equal(slow.pos, quick.pos);
});

test('AudioContext is suspended when frozen and resumed on play', () => {
  const g = boot();
  g.start();
  assert.equal(g.audioLog.created, 1);
  assert.equal(g.audioLog.state, 'running');
  g.key('p');
  assert.equal(g.audioLog.state, 'suspended');
  g.key('p');
  assert.equal(g.audioLog.state, 'running');
  g.click('btn-help');
  assert.equal(g.audioLog.state, 'suspended');
  g.key('Escape');
  assert.equal(g.audioLog.state, 'running');
  assert.ok(g.audioLog.suspend >= 2 && g.audioLog.resume >= 2);
});

test('tab hide, window blur and hub pause all auto-pause, but never auto-resume', () => {
  let g = boot();
  g.start();
  g.doc.hidden = true;
  g.doc.dispatch('visibilitychange', {});
  assert.equal(g.state(), 'PAUSED');
  assert.match(g.el('pause-reason').textContent, /hidden/);
  g.doc.hidden = false;
  g.doc.dispatch('visibilitychange', {});
  assert.equal(g.state(), 'PAUSED');

  g = boot();
  g.start();
  g.win.dispatch('blur', {});
  assert.equal(g.state(), 'PAUSED');
  assert.match(g.el('pause-reason').textContent, /focus/);

  g = boot();
  g.start();
  g.win.dispatch('message', { source: g.win.parent, data: { type: 'ARCADEVERSE_PAUSE' } });
  assert.equal(g.state(), 'PAUSED');

  g = boot();
  g.win.dispatch('blur', {});
  assert.equal(g.state(), 'START', 'blur before the run starts changes nothing');
});

/* ---------------------------------------------------------------- */
/* Gameplay                                                         */
/* ---------------------------------------------------------------- */

test('W and S change haul speed in 0.5 steps within 0 to 10 and only while playing', () => {
  const g = boot();
  g.start();
  g.key('w');
  assert.equal(g.snap().speed, 5.5);
  assert.equal(g.el('speed-slider').value, '5.5');
  assert.equal(g.el('speed-readout').textContent, '5.5');
  for (let i = 0; i < 30; i += 1) g.key('w');
  assert.equal(g.snap().speed, 10);
  for (let i = 0; i < 30; i += 1) g.key('s');
  assert.equal(g.snap().speed, 0);
  g.speed(3.3);
  assert.equal(g.snap().speed, 3.5, 'slider values are rounded to the 0.5 step');
  g.speed(99);
  assert.equal(g.snap().speed, 10);
  g.key('p');
  g.key('s');
  assert.equal(g.snap().speed, 10, 'no speed change while paused');
});

test('the wind brake damps sway and is ignored while paused', () => {
  const g = boot();
  g.start();
  g.speed(1);
  g.run(7000);
  const before = Math.abs(g.snap().sway);
  assert.ok(before > 0.2, 'need some sway to damp: ' + before);
  g.key('p');
  g.click('btn-brake');
  assert.equal(Math.abs(g.snap().sway), before, 'brake does nothing while paused');
  g.key('p');
  g.click('btn-brake');
  assert.ok(Math.abs(g.snap().sway) < before * 0.5);
  g.key('b');
  assert.ok(Math.abs(g.snap().sway) < before * 0.25, 'B also brakes');
});

test('tower warning shows before a tower at speed and clears once slowed', () => {
  const g = boot();
  g.start();
  g.run(4600);
  assert.ok(g.snap().pos > 0.26 && g.snap().pos < 0.33);
  assert.equal(g.el('status-banner').className, 'status-banner warn');
  g.speed(3);
  g.run(32);
  assert.equal(g.el('status-banner').className, 'status-banner');
});

test('clearing a shift enables Next Shift, saves progress and Next loads the next shift', () => {
  const g = boot();
  g.start();
  g.run(18000);
  const s = g.snap();
  assert.equal(s.done, true);
  assert.equal(g.el('btn-next').disabled, false);
  assert.equal(g.el('status-banner').className, 'status-banner ok');
  assert.equal(s.profile.cleared, 1);
  assert.equal(s.profile.bestShift, 1);
  assert.equal(JSON.parse(g.win.localStorage.getItem(STORAGE_KEY)).bestShift, 1);
  g.click('btn-next');
  const n = g.snap();
  assert.equal(n.shift, 2);
  assert.equal(n.pos, 0);
  assert.equal(g.el('wind-val').textContent, '17 kt');
  assert.equal(g.el('btn-next').disabled, true);
  assert.equal(g.state(), 'PLAYING');
});

test('all ten shifts can be cleared at the default speed and the line ends in GAME_OVER', () => {
  const g = boot();
  g.start();
  for (let shift = 1; shift <= 10; shift += 1) {
    assert.equal(g.state(), 'PLAYING', 'shift ' + shift);
    assert.equal(g.snap().shift, shift);
    g.run(18000);
    if (shift < 10) {
      assert.equal(g.snap().done, true, 'shift ' + shift + ' cleared');
      g.click('btn-next');
    }
  }
  const s = g.snap();
  assert.equal(s.state, 'GAME_OVER');
  assert.equal(g.el('over-title').textContent, 'Line complete');
  assert.deepEqual(s.profile, { v: 1, bestShift: 10, cleared: 10, runs: 1, muted: false, volume: 0.7 });
  assert.equal(g.el('btn-next').disabled, true);
});

test('retry (R, Reset, dialog buttons) purges the shift and restart returns to shift 1', () => {
  const g = boot();
  g.start();
  g.run(18000);
  g.click('btn-next');
  g.speed(3);
  g.run(3000);
  g.key('r');
  let s = g.snap();
  assert.equal(s.state, 'PLAYING');
  assert.equal(s.shift, 2, 'R retries the current shift');
  assert.equal(s.pos, 0);
  assert.equal(s.sway, 0);
  assert.equal(s.clock, 0);
  assert.equal(g.frames.size, 1, 'exactly one loop frame is pending');
  assert.equal(g.el('status-banner').className, 'status-banner');

  g.run(1000);
  g.click('btn-reset');
  assert.equal(g.snap().pos, 0);

  g.key('p');
  g.click('btn-pause-restart');
  s = g.snap();
  assert.equal(s.state, 'PLAYING');
  assert.equal(s.shift, 1);
  assert.equal(g.el('shift-label').textContent, '1 / 10');

  g.speed(10);
  g.run(6000);
  assert.equal(g.state(), 'GAME_OVER');
  g.click('btn-over-retry');
  assert.equal(g.state(), 'PLAYING');
  assert.equal(g.snap().failed, false);
  g.speed(10);
  g.run(6000);
  g.click('btn-over-restart');
  assert.equal(g.snap().shift, 1);
  assert.equal(g.state(), 'PLAYING');
});

test('canvas is redrawn on load, on every frame and on every state change', () => {
  const g = boot();
  const canvas = g.el('tram-canvas');
  assert.ok(canvas.drawCalls >= 1, 'first paint before the run starts');
  g.start();
  const afterStart = canvas.drawCalls;
  g.run(160);
  assert.ok(canvas.drawCalls >= afterStart + 9);
});

/* ---------------------------------------------------------------- */
/* Overlays and focus                                               */
/* ---------------------------------------------------------------- */

test('pause overlay traps Tab and Shift+Tab, and focus returns to the previous element', () => {
  const g = boot();
  g.start();
  const slider = g.el('speed-slider');
  slider.focus();
  g.key('p');
  const overlay = g.el('pause-modal');
  assert.equal(overlay.hidden, false);
  assert.equal(g.doc.activeElement, g.el('btn-resume'));
  assert.equal('inert' in g.el('app').attrs, true);

  const items = overlay.querySelectorAll('button:not([disabled])');
  items[items.length - 1].focus();
  const fwd = g.key('Tab');
  assert.equal(fwd.defaultPrevented, true);
  assert.equal(g.doc.activeElement, items[0]);
  const back = g.key('Tab', { shiftKey: true });
  assert.equal(back.defaultPrevented, true);
  assert.equal(g.doc.activeElement, items[items.length - 1]);

  g.doc.activeElement = g.doc.body;
  g.key('Tab');
  assert.ok(overlay.contains(g.doc.activeElement), 'stray focus is pulled back into the dialog');

  g.key('Escape');
  assert.equal(overlay.hidden, true);
  assert.equal('inert' in g.el('app').attrs, false);
  assert.equal(g.doc.activeElement, slider, 'focus is restored to the slider that had it');
});

test('help overlay is focus trapped and restores focus to the button that opened it', () => {
  const g = boot();
  g.start();
  const opener = g.el('btn-help');
  opener.focus();
  opener.click();
  const help = g.el('help-modal');
  assert.equal(help.hidden, false);
  assert.equal(g.doc.activeElement, g.el('btn-close-help'));
  assert.equal(g.key('Tab').defaultPrevented, true, 'only one control, Tab stays put');
  g.key('Escape');
  assert.equal(help.hidden, true);
  assert.equal(g.doc.activeElement, opener);
});

test('help over the pause overlay returns focus to the pause overlay button', () => {
  const g = boot();
  g.start();
  g.key('p');
  const opener = g.el('btn-pause-help');
  opener.focus();
  opener.click();
  assert.equal(g.el('pause-modal').hidden, false, 'pause stays visible under help');
  assert.equal('inert' in g.el('pause-modal').attrs, true);
  g.key('Escape');
  assert.equal(g.state(), 'PAUSED');
  assert.equal('inert' in g.el('pause-modal').attrs, false);
  assert.equal(g.doc.activeElement, opener);
});

test('start and game over dialogs take focus and show saved stats', () => {
  const stored = { v: 1, bestShift: 6, cleared: 21, runs: 9, muted: false, volume: 0.5 };
  const g = boot({ storage: createStorage({ [STORAGE_KEY]: JSON.stringify(stored) }) });
  assert.equal(g.el('start-modal').hidden, false);
  assert.equal(g.doc.activeElement, g.el('btn-start'));
  assert.match(g.el('start-stats').textContent, /Best shift cleared 6 \/ 10/);
  assert.match(g.el('start-stats').textContent, /Runs finished 9/);
  g.start();
  g.speed(10);
  g.run(6000);
  assert.equal(g.el('over-modal').hidden, false);
  assert.equal(g.doc.activeElement, g.el('btn-over-retry'));
  assert.match(g.el('over-stats').textContent, /Runs finished 10/);
});

/* ---------------------------------------------------------------- */
/* Persistence                                                      */
/* ---------------------------------------------------------------- */

test('corrupted, mismatched or hostile stored data falls back to safe defaults', () => {
  const defaults = { v: 1, bestShift: 0, cleared: 0, runs: 0, muted: false, volume: 0.7 };
  ['{not json', 'null', '42', '"text"', '[]', JSON.stringify({ v: 99, bestShift: 5 }), JSON.stringify({ bestShift: 5 })].forEach((raw) => {
    const g = boot({ storage: createStorage({ [STORAGE_KEY]: raw }) });
    assert.deepEqual(g.snap().profile, defaults, 'input ' + raw);
    g.start();
    assert.equal(g.state(), 'PLAYING');
  });

  const g = boot({ storage: createStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, bestShift: 400, cleared: -3, runs: 'many', muted: 'yes', volume: 9 }) }) });
  assert.deepEqual(g.snap().profile, { v: 1, bestShift: 10, cleared: 0, runs: 0, muted: false, volume: 0.7 });
});

test('blocked localStorage reads, writes and access never break the game', () => {
  const readBlocked = boot({ storage: createStorage({}, { read: true }) });
  readBlocked.start();
  assert.equal(readBlocked.state(), 'PLAYING');

  const writeBlocked = boot({ storage: createStorage({}, { write: true }) });
  writeBlocked.start();
  writeBlocked.speed(10);
  writeBlocked.run(6000);
  assert.equal(writeBlocked.state(), 'GAME_OVER');
  assert.equal(writeBlocked.snap().profile.runs, 1, 'the in-memory profile still updates');
  assert.match(writeBlocked.el('over-stats').textContent, /cannot be saved/);

  const noAccess = boot({ storageThrowsOnAccess: true });
  noAccess.start();
  noAccess.key('m');
  assert.equal(noAccess.snap().muted, true);
  assert.match(noAccess.el('start-stats').textContent, /cannot be saved/);
});

test('audio preference is persisted and reloaded', () => {
  const storage = createStorage();
  const first = boot({ storage });
  first.start();
  first.key('m');
  assert.equal(first.snap().muted, true);
  assert.equal(first.el('btn-mute').getAttribute('aria-pressed'), 'true');
  assert.equal(first.el('icon-muted').hidden, false);
  assert.equal(first.el('icon-sound').hidden, true);
  first.el('volume-slider').value = '30';
  first.el('volume-slider').dispatch('input', { target: first.el('volume-slider') });
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).volume, 0.3);

  const second = boot({ storage });
  assert.equal(second.snap().muted, true);
  assert.equal(second.snap().volume, 0.3);
  assert.equal(second.el('volume-slider').value, '30');
});

/* ---------------------------------------------------------------- */
/* Hub audio bridge                                                 */
/* ---------------------------------------------------------------- */

test('game asks the hub for audio config and applies hub mute and volume signals', () => {
  const g = boot();
  assert.ok(g.posted.some((p) => p.msg.type === 'ARCADEVERSE_REQUEST_AUDIO_CONFIG'));
  g.start();
  const hub = g.win.parent;

  g.win.dispatch('message', { source: hub, data: { type: 'AV_MUTE_CHANGE', payload: { muted: true, volume: 0.4 } } });
  assert.equal(g.snap().muted, true);
  assert.equal(g.snap().volume, 0.4);
  assert.equal(g.audioLog.gain.value, 0);
  assert.equal(g.el('btn-mute').getAttribute('aria-pressed'), 'true');

  g.win.dispatch('message', { source: hub, data: { type: 'ARCADEVERSE_AUDIO_CONFIG', muted: false, volume: 0.9 } });
  assert.equal(g.snap().muted, false);
  assert.equal(g.audioLog.gain.value, 0.9);
  assert.equal(g.el('volume-slider').value, '90');

  g.win.dispatch('message', { source: hub, data: { type: 'ARCADEVERSE_VOLUME_SYNC', volume: 7 } });
  assert.equal(g.snap().volume, 1, 'volume is clamped');
  assert.equal(g.win.localStorage.getItem(STORAGE_KEY), null, 'hub values are not persisted');
});

test('messages from other windows or with malformed payloads are ignored', () => {
  const g = boot();
  g.start();
  g.win.dispatch('message', { source: {}, data: { type: 'AV_MUTE_CHANGE', payload: { muted: true } } });
  g.win.dispatch('message', { source: {}, data: { type: 'ARCADEVERSE_TEARDOWN' } });
  g.win.dispatch('message', { source: g.win.parent, data: 'AV_MUTE_CHANGE' });
  g.win.dispatch('message', { source: g.win.parent, data: null });
  g.win.dispatch('message', { source: g.win.parent, data: { type: 'AV_MUTE_CHANGE', payload: 'loud' } });
  assert.equal(g.snap().muted, false);
  assert.equal(g.state(), 'PLAYING');
});

test('game works when the browser has no AudioContext at all', () => {
  const g = boot({ noAudio: true });
  g.start();
  g.run(500);
  g.key('b');
  g.key('p');
  g.key('p');
  assert.equal(g.state(), 'PLAYING');
});

/* ---------------------------------------------------------------- */
/* Teardown                                                         */
/* ---------------------------------------------------------------- */

test('ARCADEVERSE_TEARDOWN stops the loop, closes audio and removes every listener', () => {
  const g = boot();
  g.start();
  g.run(300);
  assert.ok(g.doc.listenerCount() > 0 && g.win.listenerCount() > 0);
  const before = g.snap();
  g.win.dispatch('message', { source: g.win.parent, data: { type: 'ARCADEVERSE_TEARDOWN' } });
  assert.equal(g.frames.size, 0);
  assert.equal(g.audioLog.close, 1);
  assert.equal(g.doc.listenerCount(), 0);
  assert.equal(g.win.listenerCount(), 0);
  assert.equal(g.el('btn-start').listenerCount(), 0);
  assert.equal(g.el('speed-slider').listenerCount(), 0);
  g.key('p');
  g.run(1000);
  assert.equal(g.snap().clock, before.clock);
  assert.equal(g.state(), 'PLAYING', 'a destroyed game ignores input');
});

test('pagehide tears down, but a page restored from cache only pauses', () => {
  const gone = boot();
  gone.start();
  gone.win.dispatch('pagehide', { persisted: false });
  assert.equal(gone.audioLog.close, 1);
  assert.equal(gone.win.listenerCount(), 0);

  const cached = boot();
  cached.start();
  cached.win.dispatch('pagehide', { persisted: true });
  assert.equal(cached.state(), 'PAUSED');
  assert.equal(cached.audioLog.close, 0);
});

test('teardown is idempotent and safe before a run starts', () => {
  const g = boot();
  g.win.dispatch('message', { source: g.win.parent, data: { type: 'ARCADEVERSE_TEARDOWN' } });
  g.win.dispatch('pagehide', { persisted: false });
  assert.equal(g.audioLog.close, 0, 'no audio context was ever created');
  assert.equal(g.win.listenerCount(), 0);
});

test('standalone page (no hub parent) boots without posting anywhere', () => {
  const g = boot({ standalone: true });
  assert.equal(g.posted.length, 0);
  g.start();
  g.win.dispatch('message', { source: g.selfWindow, data: { type: 'AV_MUTE_CHANGE', payload: { muted: true } } });
  assert.equal(g.snap().muted, true);
});
