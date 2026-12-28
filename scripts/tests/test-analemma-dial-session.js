'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GAME_DIR = path.join(__dirname, '..', '..', 'games', 'analemma-dial_Babin123456');
const game = require(path.join(GAME_DIR, 'game.js'));
const {
  SessionFSM, SessionClock, StatsStore, AudioGate, Lifecycle,
  sanitizeStats, defaultStats, computeAlignment, speedBonus, formatClock, clampVolumeMessage,
  PUZZLES, STORAGE_KEY,
} = game;

function memoryStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    map,
  };
}

function fakeContext() {
  const ctx = {
    state: 'running',
    currentTime: 0,
    suspends: 0,
    resumes: 0,
    closes: 0,
    oscillators: 0,
    lastPeak: null,
    destination: {},
    suspend() { ctx.suspends++; ctx.state = 'suspended'; return Promise.resolve(); },
    resume() { ctx.resumes++; ctx.state = 'running'; return Promise.resolve(); },
    close() { ctx.closes++; ctx.state = 'closed'; return Promise.resolve(); },
    createOscillator() {
      ctx.oscillators++;
      return {
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}, start() {}, stop() {},
      };
    },
    createGain() {
      return {
        gain: { setValueAtTime(v) { ctx.lastPeak = v; }, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    },
  };
  return ctx;
}

test('module exports the session building blocks without touching a DOM', () => {
  assert.equal(typeof SessionFSM, 'function');
  assert.equal(typeof SessionClock, 'function');
  assert.equal(typeof StatsStore, 'function');
  assert.equal(game.PUZZLES.length, 10);
});

test('FSM follows START -> PLAYING -> PAUSED -> HELP_MODAL -> GAME_OVER', () => {
  const fsm = new SessionFSM();
  const seen = [];
  fsm.onChange((to, from, ev) => seen.push(`${from}>${to}:${ev}`));
  assert.equal(fsm.state, 'START');
  assert.equal(fsm.send('start'), true);
  assert.equal(fsm.send('pause'), true);
  assert.equal(fsm.send('help'), true);
  assert.equal(fsm.state, 'HELP_MODAL');
  assert.equal(fsm.send('close'), true);
  assert.equal(fsm.state, 'PAUSED');
  assert.equal(fsm.send('resume'), true);
  assert.equal(fsm.send('finish'), true);
  assert.equal(fsm.state, 'GAME_OVER');
  assert.deepEqual(seen, [
    'START>PLAYING:start', 'PLAYING>PAUSED:pause', 'PAUSED>HELP_MODAL:help',
    'HELP_MODAL>PAUSED:close', 'PAUSED>PLAYING:resume', 'PLAYING>GAME_OVER:finish',
  ]);
});

test('FSM rejects illegal transitions and leaves the state untouched', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.send('pause'), false);
  assert.equal(fsm.send('resume'), false);
  assert.equal(fsm.send('finish'), false);
  assert.equal(fsm.state, 'START');
  fsm.send('start');
  assert.equal(fsm.send('start'), false);
  assert.equal(fsm.send('close'), false);
  assert.equal(fsm.send('practice'), false);
  assert.equal(fsm.state, 'PLAYING');
});

test('help modal returns to whichever state opened it', () => {
  ['START', 'PLAYING', 'PAUSED', 'GAME_OVER'].forEach((origin) => {
    const fsm = new SessionFSM(origin);
    assert.equal(fsm.send('help'), true, origin);
    assert.equal(fsm.state, 'HELP_MODAL');
    assert.equal(fsm.send('help'), false, 'help modal does not nest');
    fsm.send('close');
    assert.equal(fsm.state, origin);
  });
});

test('GAME_OVER can restart or go to free play, both back to PLAYING', () => {
  const a = new SessionFSM('GAME_OVER');
  assert.equal(a.send('restart'), true);
  assert.equal(a.state, 'PLAYING');
  const b = new SessionFSM('GAME_OVER');
  assert.equal(b.send('practice'), true);
  assert.equal(b.state, 'PLAYING');
});

test('restart from PLAYING and PAUSED stays a legal transition', () => {
  const fsm = new SessionFSM('PLAYING');
  const events = [];
  fsm.onChange((to, from, ev) => events.push(ev));
  assert.equal(fsm.send('restart'), true);
  fsm.send('pause');
  assert.equal(fsm.send('restart'), true);
  assert.deepEqual(events, ['restart', 'pause', 'restart']);
});

test('FSM unsubscribe and clear stop notifications', () => {
  const fsm = new SessionFSM();
  let n = 0;
  const off = fsm.onChange(() => { n++; });
  fsm.send('start');
  off();
  fsm.send('pause');
  assert.equal(n, 1);
  fsm.onChange(() => { n++; });
  fsm.clear();
  fsm.send('resume');
  assert.equal(n, 1);
});

test('clock does not advance while paused and shows no jump on resume', () => {
  const clock = new SessionClock();
  clock.resume();
  assert.equal(clock.tick(1000), 0, 'first tick only sets the baseline');
  assert.equal(clock.tick(1250), 250);
  clock.pause();
  assert.equal(clock.tick(60000), 0, 'paused clock ignores ticks');
  clock.resume();
  assert.equal(clock.tick(120000), 0, 'first tick after resume measures nothing');
  assert.equal(clock.tick(120250), 250);
  assert.equal(clock.elapsedMs, 500);
});

test('clock caps a single oversized step', () => {
  const clock = new SessionClock();
  clock.resume();
  clock.tick(0);
  assert.equal(clock.tick(60000), 1000);
});

test('cooldown timers only count running time and can be cancelled or cleared', () => {
  const clock = new SessionClock();
  const fired = [];
  clock.resume();
  clock.tick(0);
  clock.after(500, () => fired.push('a'));
  const b = clock.after(500, () => fired.push('b'));
  clock.after(900, () => fired.push('c'));
  clock.cancel(b);
  clock.tick(400);
  assert.deepEqual(fired, []);
  clock.pause();
  clock.tick(500000);
  clock.resume();
  clock.tick(500000);
  assert.deepEqual(fired, [], 'time spent paused did not expire the timers');
  clock.tick(500200);
  assert.deepEqual(fired, ['a']);
  clock.clear();
  clock.tick(900000);
  assert.deepEqual(fired, ['a']);
});

test('clock reset drops timers, elapsed time and the baseline', () => {
  const clock = new SessionClock();
  clock.resume();
  clock.tick(0);
  clock.tick(300);
  clock.after(100, () => assert.fail('must not fire'));
  clock.reset();
  assert.equal(clock.elapsedMs, 0);
  assert.equal(clock.timers.length, 0);
  assert.equal(clock.tick(5000), 0);
});

test('sanitizeStats keeps valid v1 data and rejects everything else', () => {
  const good = { v: 1, bestScore: 900, bestStage: 4, bestStreak: 3, bestTimeMs: 81000, runs: 2, muted: true, volume: 0.4 };
  assert.deepEqual(sanitizeStats(good), good);
  [null, undefined, 5, 'x', [], { v: 2 }, { v: '1' }, {}].forEach((bad) => {
    assert.equal(sanitizeStats(bad), null, JSON.stringify(bad));
  });
});

test('sanitizeStats clamps and coerces out-of-range fields', () => {
  const clean = sanitizeStats({
    v: 1, bestScore: -50, bestStage: 99, bestStreak: 'abc', bestTimeMs: -5, runs: 1e99, muted: 'yes', volume: 7,
  });
  assert.equal(clean.bestScore, 0);
  assert.equal(clean.bestStage, PUZZLES.length, 'stage is capped at the number of puzzles');
  assert.equal(clean.bestStreak, 0);
  assert.equal(clean.bestTimeMs, 0);
  assert.equal(clean.runs, 1000000000);
  assert.equal(clean.muted, false);
  assert.equal(clean.volume, 1);
  assert.equal(sanitizeStats({ v: 1, volume: -3 }).volume, 0);
  assert.equal(sanitizeStats({ v: 1, volume: null }).volume, 1);
  assert.equal(sanitizeStats({ v: 1, bestScore: 12.9 }).bestScore, 12);
});

test('StatsStore starts from defaults when nothing is saved', () => {
  const store = new StatsStore(() => memoryStorage());
  assert.deepEqual(store.load(), defaultStats());
  assert.equal(store.recovered, false);
  assert.equal(store.persistent, true);
});

test('StatsStore recovers from corrupted JSON and wrong-shaped records', () => {
  ['{not json', '[]', '"text"', '42', 'null', '{"v":9}', '{"v":1,"bestScore":"NaN"}'].forEach((text, i) => {
    const store = new StatsStore(() => memoryStorage({ [STORAGE_KEY]: text }));
    const data = store.load();
    assert.equal(typeof data.bestScore, 'number', text);
    assert.ok(data.bestStage >= 0 && data.bestStage <= PUZZLES.length, text);
    if (i < 6) assert.equal(store.recovered, true, text);
  });
});

test('StatsStore survives blocked storage (getter throws) and stays usable in memory', () => {
  const store = new StatsStore(() => { throw new Error('SecurityError'); });
  assert.deepEqual(store.load(), defaultStats());
  assert.equal(store.persistent, false);
  assert.equal(store.noteProgress(500, 3, 2), true);
  assert.equal(store.completeRun(90000), true);
  store.setAudio(true, 0.2);
  assert.equal(store.data.bestScore, 500);
  assert.equal(store.data.runs, 1);
  assert.equal(store.data.bestTimeMs, 90000);
  assert.equal(store.data.muted, true);
  assert.equal(store.save(), false);
});

test('StatsStore survives read and write errors from the storage object', () => {
  const noRead = { getItem() { throw new Error('denied'); }, setItem() {} };
  const a = new StatsStore(() => noRead);
  assert.deepEqual(a.load(), defaultStats());
  assert.equal(a.persistent, false);
  const quota = { getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } };
  const b = new StatsStore(() => quota);
  b.load();
  assert.equal(b.noteProgress(10, 1, 0), true);
  assert.equal(b.persistent, false);
  assert.equal(b.data.bestScore, 10);
});

test('StatsStore round-trips through serialised storage', () => {
  const storage = memoryStorage();
  const first = new StatsStore(() => storage);
  first.load();
  first.noteProgress(1200, 5, 4);
  first.noteProgress(300, 2, 1);
  first.completeRun(75000);
  first.setAudio(true, 0.5);
  const raw = JSON.parse(storage.map.get(STORAGE_KEY));
  assert.equal(raw.v, 1);
  const second = new StatsStore(() => storage);
  const data = second.load();
  assert.equal(data.bestScore, 1200);
  assert.equal(data.bestStage, 5);
  assert.equal(data.bestTimeMs, 75000);
  assert.equal(data.bestStreak, 4);
  assert.equal(data.runs, 1);
  assert.equal(data.muted, true);
  assert.equal(data.volume, 0.5);
});

test('noteProgress only reports a beaten best score', () => {
  const store = new StatsStore(() => memoryStorage());
  store.load();
  assert.equal(store.noteProgress(100, 2, 1), true);
  assert.equal(store.noteProgress(100, 2, 1), false);
  assert.equal(store.noteProgress(50, 1, 0), false);
  assert.equal(store.data.bestScore, 100);
});

test('completeRun keeps the fastest time and ignores unusable values', () => {
  const store = new StatsStore(() => memoryStorage());
  store.load();
  assert.equal(store.completeRun(120000), true);
  assert.equal(store.completeRun(150000), false);
  assert.equal(store.completeRun(100000), true);
  assert.equal(store.completeRun(0), false);
  assert.equal(store.completeRun(NaN), false);
  assert.equal(store.data.bestTimeMs, 100000);
  assert.equal(store.data.runs, 5);
});

test('AudioGate suspends and resumes the context with the session', () => {
  const ctx = fakeContext();
  const gate = new AudioGate(() => ctx);
  assert.equal(gate.tick(), false, 'frozen before the first PLAYING transition');
  gate.resume();
  assert.equal(gate.tick(), true);
  assert.equal(ctx.oscillators, 1);
  assert.equal(gate.chime(), true);
  assert.equal(ctx.oscillators, 2);
  gate.suspend();
  assert.equal(ctx.state, 'suspended');
  assert.equal(ctx.suspends, 1);
  assert.equal(gate.chime(), false, 'no sound while frozen');
  gate.resume();
  assert.equal(ctx.state, 'running');
  assert.equal(gate.chime(), true);
});

test('AudioGate honours mute and master volume', () => {
  const ctx = fakeContext();
  const gate = new AudioGate(() => ctx);
  gate.resume();
  gate.setVolume(0.5);
  gate.playTone(500, 250, 0.1, 0.14, 'sine');
  assert.ok(Math.abs(ctx.lastPeak - 0.07) < 1e-9);
  gate.setMuted(true);
  assert.equal(gate.chime(), false);
  gate.setMuted(false);
  gate.setVolume(0);
  assert.equal(gate.chime(), false);
  gate.setVolume('loud');
  assert.equal(gate.volume, 0, 'invalid volume keeps the previous value');
});

test('AudioGate close releases the context and tolerates a failing factory', () => {
  const ctx = fakeContext();
  const gate = new AudioGate(() => ctx);
  gate.resume();
  gate.chime();
  gate.close();
  assert.equal(ctx.closes, 1);
  assert.equal(gate.ctx, null);
  assert.equal(gate.chime(), false, 'closed gate stays frozen');
  const broken = new AudioGate(() => { throw new Error('no audio'); });
  broken.resume();
  assert.equal(broken.chime(), false);
  assert.equal(new AudioGate(null).chime(), false);
});

test('clampVolumeMessage reads hub audio payloads defensively', () => {
  const cur = { muted: false, volume: 0.8 };
  assert.deepEqual(clampVolumeMessage({ muted: true, volume: 0.3 }, cur), { muted: true, volume: 0.3 });
  assert.deepEqual(clampVolumeMessage({ volume: 5 }, cur), { muted: false, volume: 1 });
  assert.deepEqual(clampVolumeMessage({ muted: 'x', volume: 'y' }, cur), cur);
  assert.deepEqual(clampVolumeMessage({ gain: 0 }, cur), { muted: true, volume: 0 });
  assert.deepEqual(clampVolumeMessage({ gain: 0.6 }, cur), { muted: false, volume: 0.6 });
  assert.deepEqual(clampVolumeMessage({ muted: false, gain: 0 }, cur), cur);
  assert.deepEqual(clampVolumeMessage(null, cur), cur);
  assert.deepEqual(clampVolumeMessage({ volume: Infinity }, cur), cur);
});

test('Lifecycle.dispose removes listeners, clears intervals and timeouts, and is idempotent', async () => {
  const added = [];
  const removed = [];
  const target = {
    addEventListener: (t, fn, o) => added.push([t, fn, o]),
    removeEventListener: (t, fn, o) => removed.push([t, fn, o]),
  };
  const life = new Lifecycle();
  const handler = () => {};
  life.listen(target, 'message', handler);
  life.listen(target, 'keydown', handler, true);
  let ticks = 0;
  life.interval(() => { ticks++; }, 5);
  let fired = 0;
  life.timeout(() => { fired++; }, 5000);
  let custom = 0;
  life.onDispose(() => { custom++; });
  life.dispose();
  life.dispose();
  assert.equal(removed.length, 2);
  assert.deepEqual(removed.map((r) => r[0]).sort(), ['keydown', 'message']);
  assert.equal(removed.find((r) => r[0] === 'keydown')[2], true);
  assert.equal(custom, 1);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(ticks, 0);
  assert.equal(fired, 0);
});

test('Lifecycle timeouts that already fired do not pile up in the registry', async () => {
  const life = new Lifecycle();
  let n = 0;
  for (let i = 0; i < 20; i++) life.timeout(() => { n++; }, 1);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(n, 20);
  assert.equal(life.disposers.length, 0);
  life.dispose();
});

test('alignment formula matches the original puzzle', () => {
  const p = { lat: 48, eot: 6 };
  assert.equal(computeAlignment(48, 6, p), 100);
  assert.equal(computeAlignment(46, 6, p), 96);
  assert.equal(computeAlignment(48, 4, p), 94);
  assert.equal(computeAlignment(0, -16, p), 0);
  assert.equal(computeAlignment(90, 16, p), 0);
  assert.equal(PUZZLES.length, 10);
  assert.deepEqual(PUZZLES[0], { lat: 48, eot: 6 });
  assert.deepEqual(PUZZLES[9], { lat: 30, eot: -2 });
});

test('speed bonus decays one point per second down to zero', () => {
  assert.equal(speedBonus(0), 100);
  assert.equal(speedBonus(999), 100);
  assert.equal(speedBonus(1000), 99);
  assert.equal(speedBonus(37500), 63);
  assert.equal(speedBonus(100000), 0);
  assert.equal(speedBonus(900000), 0);
});

test('formatClock renders minutes and zero-padded seconds', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(9999), '0:09');
  assert.equal(formatClock(61000), '1:01');
  assert.equal(formatClock(3725000), '62:05');
  assert.equal(formatClock(-5), '0:00');
});

test('paused time never reaches the speed bonus', () => {
  const clock = new SessionClock();
  clock.resume();
  clock.tick(0);
  clock.tick(900);
  clock.pause();
  clock.tick(600000);
  clock.resume();
  clock.tick(700000);
  clock.tick(700400);
  assert.equal(clock.elapsedMs, 1300);
  assert.equal(speedBonus(clock.elapsedMs), 99);
});

test('game folder keeps the strict 4-file layout and a valid manifest', () => {
  assert.deepEqual(fs.readdirSync(GAME_DIR).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
  const manifest = JSON.parse(fs.readFileSync(path.join(GAME_DIR, 'game.json'), 'utf8'));
  assert.equal(manifest.title, 'Analemma Dial');
});

test('markup exposes focus-trapped dialogs, HUD controls and every id game.js needs', () => {
  const html = fs.readFileSync(path.join(GAME_DIR, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(GAME_DIR, 'game.js'), 'utf8');
  ['ad-start-overlay', 'ad-pause-overlay', 'ad-over-overlay', 'ad-modal'].forEach((id) => {
    const tag = new RegExp(`<div id="${id}"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby=`);
    assert.match(html, tag, id);
  });
  const wanted = new Set();
  const re = /\$\('([a-z0-9-]+)'\)/g;
  let m;
  while ((m = re.exec(js))) wanted.add(m[1]);
  assert.ok(wanted.size >= 25);
  wanted.forEach((id) => assert.ok(html.includes(`id="${id}"`), `missing #${id} in index.html`));
  assert.match(html, /id="ad-pause-btn"/);
  assert.match(html, /id="ad-mute-btn"/);
  assert.match(html, /<table class="ad-legend">/);
});

test('game.js wires pause, blur, hub audio, teardown and avoids emojis', () => {
  const js = fs.readFileSync(path.join(GAME_DIR, 'game.js'), 'utf8');
  const css = fs.readFileSync(path.join(GAME_DIR, 'style.css'), 'utf8');
  const html = fs.readFileSync(path.join(GAME_DIR, 'index.html'), 'utf8');
  ['visibilitychange', "'blur'", 'ARCADEVERSE_PAUSE', 'ARCADEVERSE_RESUME', 'ARCADEVERSE_TEARDOWN',
    'ARCADEVERSE_AUDIO_CONFIG', 'ARCADEVERSE_VOLUME_SYNC', 'ARCADEVERSE_REQUEST_AUDIO_CONFIG'].forEach((needle) => {
    assert.ok(js.includes(needle), needle);
  });
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /max-width:\s*480px/);
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
  [js, css, html].forEach((text) => assert.equal(emoji.test(text), false));
  assert.ok(!/https?:\/\//.test(js.replace(/\/\/.*$/gm, '')), 'no remote URLs in game.js');
});
