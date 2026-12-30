'use strict';
/**
 * Session FSM, pause freeze, focus trap, hub audio bridge, versioned storage
 * and teardown checks for games/buon-fresco_pratik.
 *
 * The real index.html is parsed into a small fake DOM and the real game.js is
 * executed inside a node:vm sandbox, so these tests exercise the shipped code.
 *
 * Run: node --test scripts/tests/test-buon-fresco-session.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GAME_DIR = path.resolve(__dirname, '../../games/buon-fresco_pratik');
const HTML = fs.readFileSync(path.join(GAME_DIR, 'index.html'), 'utf8');
const JS = fs.readFileSync(path.join(GAME_DIR, 'game.js'), 'utf8');
const CSS = fs.readFileSync(path.join(GAME_DIR, 'style.css'), 'utf8');
const STORAGE_KEY = 'buon-fresco_pratik:profile';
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
  vm.runInContext(JS, win, { filename: 'buon-fresco-game.js' });

  const env = {
    win, doc, selfWindow: vm.runInContext('window', win), audioLog, posted, frames,
    el: (id) => doc.getElementById(id),
    state: () => win.BuonFrescoSession.getState(),
    snap: () => win.BuonFrescoSession.getSnapshot(),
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
    tiles: () => doc.getElementById('bf-grid').children,
    start() { env.click('bf-start-btn'); }
  };
  return env;
}

/* ---------------------------------------------------------------- */
/* Static contract                                                  */
/* ---------------------------------------------------------------- */

test('game.js only uses element ids that exist in index.html', () => {
  const used = new Set();
  JS.replace(/\$\("([a-z-]+)"\)/g, (_, id) => { used.add(id); return ''; });
  const present = new Set();
  HTML.replace(/\sid="([^"]+)"/g, (_, id) => { present.add(id); return ''; });
  assert.ok(used.size > 20, 'expected the game to look up many elements');
  used.forEach((id) => assert.ok(present.has(id), 'missing #' + id + ' in index.html'));
});

test('game files contain no emoji, no CDN, no top navigation and a reduced-motion rule', () => {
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
  assert.equal(g.state(), 'START', 'P and Escape do nothing before a run');
  g.start();
  assert.equal(g.state(), 'PLAYING');
  g.key('p');
  assert.equal(g.state(), 'PAUSED');
  g.key('Escape');
  assert.equal(g.state(), 'PLAYING');
  g.click('bf-pause-btn');
  assert.equal(g.state(), 'PAUSED');
  g.click('bf-resume-btn');
  assert.equal(g.state(), 'PLAYING');
});

test('help opens from START, PLAYING and PAUSED and always returns to where it came from', () => {
  const g = boot();
  g.click('bf-start-help-btn');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('Escape');
  assert.equal(g.state(), 'START');

  g.start();
  g.click('bf-help-btn');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('p');
  assert.equal(g.state(), 'HELP_MODAL', 'P does not skip the help overlay');
  g.click('bf-close-help');
  assert.equal(g.state(), 'PLAYING');

  g.key('p');
  g.click('bf-pause-help-btn');
  assert.equal(g.state(), 'HELP_MODAL');
  g.key('h');
  assert.equal(g.state(), 'PAUSED');
});

test('End run goes to GAME_OVER, records the run and restart leaves GAME_OVER', () => {
  const g = boot();
  g.start();
  g.key('p');
  g.click('bf-end-btn');
  assert.equal(g.state(), 'GAME_OVER');
  assert.equal(g.snap().profile.runs, 1);
  assert.equal(g.el('bf-over-title').textContent, 'Run ended');
  g.key('r');
  assert.equal(g.state(), 'PLAYING');
  assert.equal(g.snap().score, 0);
});

/* ---------------------------------------------------------------- */
/* Freeze / resume                                                  */
/* ---------------------------------------------------------------- */

test('moisture decays 2 points per 600 ms of play time and the clock stays fixed', () => {
  const g = boot();
  g.start();
  g.run(1200 + 16);
  const s = g.snap();
  assert.equal(s.moisture, 96);
  assert.ok(s.elapsed >= 1180 && s.elapsed <= 1260, 'elapsed ' + s.elapsed);
  assert.match(g.el('bf-time').textContent, /^Time: 0:01$/);
});

test('pause freezes the simulation and resume has no elapsed-time jump', () => {
  const g = boot();
  g.start();
  g.run(2000);
  const before = g.snap();
  g.key('p');
  assert.equal(g.frames.size, 0, 'no animation frame is scheduled while paused');
  g.idle(120000);
  g.run(5000);
  const during = g.snap();
  assert.equal(during.elapsed, before.elapsed);
  assert.equal(during.moisture, before.moisture);

  g.key('p');
  g.idle(90000);
  g.nextFrame();
  g.nextFrame();
  const after = g.snap();
  assert.ok(after.elapsed - before.elapsed <= 40, 'jump after resume: ' + (after.elapsed - before.elapsed));
  assert.equal(after.moisture, before.moisture);
});

test('a long stalled frame is clamped to 100 ms', () => {
  const g = boot();
  g.start();
  g.nextFrame();
  const t0 = g.snap().elapsed;
  g.idle(5000);
  g.nextFrame();
  assert.ok(g.snap().elapsed - t0 <= 100);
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
  g.click('bf-help-btn');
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
  assert.match(g.el('bf-pause-reason').textContent, /hidden/);
  g.doc.hidden = false;
  g.doc.dispatch('visibilitychange', {});
  assert.equal(g.state(), 'PAUSED');

  g = boot();
  g.start();
  g.win.dispatch('blur', {});
  assert.equal(g.state(), 'PAUSED');
  assert.match(g.el('bf-pause-reason').textContent, /focus/);

  g = boot();
  g.start();
  g.win.dispatch('message', { source: g.win.parent, data: { type: 'ARCADEVERSE_PAUSE' } });
  assert.equal(g.state(), 'PAUSED');

  g = boot();
  g.win.dispatch('blur', {});
  assert.equal(g.state(), 'START', 'blur before the run starts changes nothing');
});

/* ---------------------------------------------------------------- */
/* Gameplay rules                                                   */
/* ---------------------------------------------------------------- */

test('painting is refused while paused and while the plaster is dry', () => {
  const g = boot();
  g.start();
  g.tiles()[0].click();
  assert.match(g.tiles()[0].getAttribute('aria-label'), /Ochre$/);
  g.key('p');
  g.tiles()[1].click();
  assert.match(g.tiles()[1].getAttribute('aria-label'), /unpainted$/);
  g.key('p');
  g.run(600 * 37);
  assert.ok(g.snap().moisture < 30);
  assert.match(g.el('bf-moist').textContent, /\(dry\)/);
  assert.equal(g.el('bf-moist').className, 'bf-moist-dry');
  g.tiles()[2].click();
  assert.match(g.tiles()[2].getAttribute('aria-label'), /unpainted$/);
  assert.match(g.el('bf-status').textContent, /too dry/);
  g.click('bf-plaster-btn');
  assert.equal(g.snap().moisture, 100);
  g.tiles()[2].click();
  assert.match(g.tiles()[2].getAttribute('aria-label'), /Ochre$/);
});

test('number keys choose a pigment only while playing', () => {
  const g = boot();
  g.key('3');
  g.start();
  g.key('3');
  g.tiles()[0].click();
  assert.match(g.tiles()[0].getAttribute('aria-label'), /Sienna$/);
});

function paintCurrentPanel(g) {
  const targets = g.win.BuonFrescoSession.getTargets();
  targets.forEach((t, i) => {
    g.key(String(t + 1));
    g.tiles()[i].click();
  });
}

test('bonding all 12 panels ends the run, stores the result and keeps score rules', () => {
  const g = boot();
  g.start();
  for (let panel = 1; panel <= 12; panel += 1) {
    assert.equal(g.state(), 'PLAYING');
    assert.equal(g.snap().panel, panel);
    paintCurrentPanel(g);
  }
  const s = g.snap();
  assert.equal(s.state, 'GAME_OVER');
  assert.equal(s.score, 12 * (150 + 100));
  assert.equal(s.profile.runs, 1);
  assert.equal(s.profile.bestPanels, 12);
  assert.equal(s.profile.bestScore, 3000);
  assert.equal(g.el('bf-over-title').textContent, 'Mural complete');
  assert.match(g.el('bf-over-summary').textContent, /12 of 12 panels/);
  const saved = JSON.parse(g.win.localStorage.getItem(STORAGE_KEY));
  assert.deepEqual(saved, { v: 1, bestScore: 3000, bestPanels: 12, runs: 1, muted: false, volume: 0.7 });
});

test('restart purges the run: tiles, score, clocks, status and pending frames', () => {
  const g = boot();
  g.start();
  g.key('2');
  g.tiles()[0].click();
  g.tiles()[5].click();
  g.run(3000);
  g.key('r');
  const s = g.snap();
  assert.equal(s.state, 'PLAYING');
  assert.equal(s.score, 0);
  assert.equal(s.elapsed, 0);
  assert.equal(s.moisture, 100);
  assert.equal(s.panel, 1);
  Array.from(g.tiles()).forEach((t) => assert.match(t.getAttribute('aria-label'), /unpainted$/));
  assert.equal(g.frames.size, 1, 'exactly one loop frame is pending');
  g.run(16 * 3);
  assert.ok(g.snap().elapsed <= 40);

  g.key('p');
  g.key('r');
  assert.equal(g.state(), 'PLAYING', 'restart from pause resumes a fresh run');
  assert.equal(g.snap().elapsed, 0);
});

/* ---------------------------------------------------------------- */
/* Overlays and focus                                               */
/* ---------------------------------------------------------------- */

test('pause overlay traps Tab and Shift+Tab, and focus returns to the previous element', () => {
  const g = boot();
  g.start();
  const tile = g.tiles()[3];
  tile.focus();
  g.key('p');
  const overlay = g.el('bf-pause');
  assert.equal(overlay.hidden, false);
  assert.ok(overlay.contains(g.doc.activeElement), 'focus moves into the dialog');
  assert.equal(g.doc.activeElement, g.el('bf-resume-btn'));
  assert.equal('inert' in g.el('bf-app').attrs, true);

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
  assert.equal('inert' in g.el('bf-app').attrs, false);
  assert.equal(g.doc.activeElement, tile, 'focus is restored to the tile that had it');
});

test('help overlay is focus trapped and restores focus to the button that opened it', () => {
  const g = boot();
  g.start();
  const opener = g.el('bf-help-btn');
  opener.focus();
  opener.click();
  const help = g.el('bf-help-modal');
  assert.equal(help.hidden, false);
  assert.equal(g.doc.activeElement, g.el('bf-close-help'));
  const fwd = g.key('Tab');
  assert.equal(fwd.defaultPrevented, true, 'only one control, Tab stays put');
  g.key('Escape');
  assert.equal(help.hidden, true);
  assert.equal(g.doc.activeElement, opener);
});

test('help over the pause overlay returns focus to the pause overlay button', () => {
  const g = boot();
  g.start();
  g.key('p');
  const opener = g.el('bf-pause-help-btn');
  opener.focus();
  opener.click();
  assert.equal(g.el('bf-pause').hidden, false, 'pause stays visible under help');
  assert.equal('inert' in g.el('bf-pause').attrs, true);
  g.key('Escape');
  assert.equal(g.state(), 'PAUSED');
  assert.equal('inert' in g.el('bf-pause').attrs, false);
  assert.equal(g.doc.activeElement, opener);
});

test('start and game over overlays take focus and expose their stats', () => {
  const g = boot({ storage: createStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, bestScore: 777, bestPanels: 4, runs: 9, muted: false, volume: 0.5 }) }) });
  assert.equal(g.el('bf-start').hidden, false);
  assert.equal(g.doc.activeElement, g.el('bf-start-btn'));
  assert.match(g.el('bf-start-stats').textContent, /Best score 777/);
  assert.match(g.el('bf-start-stats').textContent, /Runs finished 9/);
  g.start();
  g.key('p');
  g.click('bf-end-btn');
  assert.equal(g.el('bf-over').hidden, false);
  assert.equal(g.el('bf-pause').hidden, true);
  assert.equal(g.doc.activeElement, g.el('bf-again-btn'));
});

/* ---------------------------------------------------------------- */
/* Persistence                                                      */
/* ---------------------------------------------------------------- */

test('corrupted, mismatched or hostile stored data falls back to safe defaults', () => {
  const defaults = { v: 1, bestScore: 0, bestPanels: 0, runs: 0, muted: false, volume: 0.7 };
  ['{not json', 'null', '42', '"text"', '[]', JSON.stringify({ v: 99, bestScore: 5 }), JSON.stringify({ bestScore: 5 })].forEach((raw) => {
    const g = boot({ storage: createStorage({ [STORAGE_KEY]: raw }) });
    assert.deepEqual(g.snap().profile, defaults, 'input ' + raw);
    g.start();
    assert.equal(g.state(), 'PLAYING');
  });

  const g = boot({ storage: createStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, bestScore: -5, bestPanels: 400, runs: 'many', muted: 'yes', volume: 9 }) }) });
  assert.deepEqual(g.snap().profile, { v: 1, bestScore: 0, bestPanels: 12, runs: 0, muted: false, volume: 0.7 });
});

test('blocked localStorage reads, writes and access never break the game', () => {
  const readBlocked = boot({ storage: createStorage({}, { read: true }) });
  readBlocked.start();
  assert.equal(readBlocked.state(), 'PLAYING');

  const writeBlocked = boot({ storage: createStorage({}, { write: true }) });
  writeBlocked.start();
  writeBlocked.key('p');
  writeBlocked.click('bf-end-btn');
  assert.equal(writeBlocked.state(), 'GAME_OVER');
  assert.equal(writeBlocked.snap().profile.runs, 1, 'the in-memory profile still updates');
  assert.match(writeBlocked.el('bf-over-stats').textContent, /cannot be saved/);

  const noAccess = boot({ storageThrowsOnAccess: true });
  noAccess.start();
  noAccess.key('m');
  assert.equal(noAccess.snap().muted, true);
  assert.match(noAccess.el('bf-start-stats').textContent, /cannot be saved/);
});

test('audio preference is persisted and reloaded', () => {
  const storage = createStorage();
  const first = boot({ storage });
  first.start();
  first.key('m');
  assert.equal(first.snap().muted, true);
  assert.equal(first.el('bf-mute-btn').getAttribute('aria-pressed'), 'true');
  assert.equal(first.el('bf-icon-muted').hidden, false);
  first.el('bf-volume').value = '30';
  first.el('bf-volume').dispatch('input', { target: first.el('bf-volume') });
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).volume, 0.3);

  const second = boot({ storage });
  assert.equal(second.snap().muted, true);
  assert.equal(second.snap().volume, 0.3);
  assert.equal(second.el('bf-volume').value, '30');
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
  assert.equal(g.el('bf-mute-btn').getAttribute('aria-pressed'), 'true');

  g.win.dispatch('message', { source: hub, data: { type: 'ARCADEVERSE_AUDIO_CONFIG', muted: false, volume: 0.9 } });
  assert.equal(g.snap().muted, false);
  assert.equal(g.audioLog.gain.value, 0.9);
  assert.equal(g.el('bf-volume').value, '90');

  g.win.dispatch('message', { source: hub, data: { type: 'ARCADEVERSE_VOLUME_SYNC', volume: 7 } });
  assert.equal(g.snap().volume, 1, 'volume is clamped');
  assert.equal(JSON.parse(g.win.localStorage.getItem(STORAGE_KEY) || '{"volume":0.7}').volume, 0.7, 'hub values are not persisted');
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
  g.tiles()[0].click();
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
  assert.equal(g.el('bf-start-btn').listenerCount(), 0);
  g.key('p');
  g.run(1000);
  assert.deepEqual(g.snap().elapsed, before.elapsed);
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
