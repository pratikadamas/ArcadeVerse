/**
 * Cipher Signal session layer tests: state machine, deterministic freeze/resume,
 * versioned stats recovery, audio suspend/resume and lifecycle teardown.
 * Run: node --test scripts/test-cipher-signal-session.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CS = require(path.join(__dirname, '..', 'games', 'cipher-signal_babin', 'game.js'));
const { Game, SessionFSM, FixedClock, StatsStore, STATE, STATS_KEY, STEP_MS } = CS;

function fakeCanvas() {
  return { width: 900, height: 520, getContext: () => ({}) };
}

function memoryStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); }
  };
}

function fakeAudio() {
  const ctx = {
    state: 'running',
    currentTime: 0,
    destination: {},
    oscillators: [],
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
    resume() { this.state = 'running'; return Promise.resolve(); },
    close() { this.state = 'closed'; return Promise.resolve(); },
    createOscillator() {
      const osc = { stopped: false, type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() { osc.stopped = true; } };
      ctx.oscillators.push(osc);
      return osc;
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
  };
  return ctx;
}

// Drive the game with rAF-like timestamps (17 ms apart). Returns the last timestamp.
function run(g, from, frames) {
  let t = from;
  for (let i = 0; i < frames; i++) {
    t += 17;
    g.tick(t);
  }
  return t;
}

function newGame(storage) {
  return new Game(fakeCanvas(), {}, { storage: storage === undefined ? memoryStorage() : storage });
}

const key = (g, code, extra) => g.onKeyDown(Object.assign({ code, preventDefault() {}, target: {} }, extra));

// Park the carrier where no jammer can reach it (jammers sit in x 10..890; keep them away).
function clearJammers(g) {
  g.jammers = [];
}

// ---- State machine ---------------------------------------------------------
test('FSM follows START -> PLAYING -> PAUSED -> PLAYING -> GAME_OVER -> PLAYING', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.state, STATE.START);
  assert.ok(fsm.go(STATE.PLAYING));
  assert.ok(fsm.go(STATE.PAUSED));
  assert.ok(fsm.go(STATE.PLAYING));
  assert.ok(fsm.go(STATE.OVER));
  assert.ok(fsm.go(STATE.PLAYING));
});

test('FSM rejects illegal transitions and same-state moves', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.go(STATE.PAUSED), false);
  assert.equal(fsm.go(STATE.OVER), false);
  fsm.go(STATE.PLAYING);
  assert.equal(fsm.go(STATE.PLAYING), false);
  fsm.go(STATE.PAUSED);
  assert.equal(fsm.go(STATE.OVER), false);
});

test('HELP_MODAL returns to the state it was opened from and tracks frozen play', () => {
  const fsm = new SessionFSM();
  fsm.go(STATE.HELP);
  assert.equal(fsm.isFrozenPlay(), false);
  fsm.go(STATE.START);
  fsm.go(STATE.PLAYING);
  fsm.go(STATE.PAUSED);
  assert.ok(fsm.toggleHelp());
  assert.equal(fsm.returnTo, STATE.PAUSED);
  assert.equal(fsm.isFrozenPlay(), true);
  assert.equal(fsm.go(STATE.OVER), false);
  assert.ok(fsm.toggleHelp());
  assert.equal(fsm.state, STATE.PAUSED);
  assert.equal(fsm.returnTo, null);
});

test('FSM listeners receive target, origin and reason', () => {
  const fsm = new SessionFSM();
  const seen = [];
  fsm.on((to, from, why) => seen.push([to, from, why]));
  fsm.go(STATE.PLAYING, 'start');
  fsm.go(STATE.PAUSED, 'blur');
  assert.deepEqual(seen, [
    [STATE.PLAYING, STATE.START, 'start'],
    [STATE.PAUSED, STATE.PLAYING, 'blur']
  ]);
});

test('overlayChain and nextFocusIndex helpers', () => {
  assert.deepEqual(CS.overlayChain(STATE.START, null), ['help']);
  assert.deepEqual(CS.overlayChain(STATE.PLAYING, null), []);
  assert.deepEqual(CS.overlayChain(STATE.PAUSED, null), ['pause']);
  assert.deepEqual(CS.overlayChain(STATE.HELP, STATE.PLAYING), ['help']);
  assert.deepEqual(CS.overlayChain(STATE.HELP, STATE.PAUSED), ['pause', 'help']);
  assert.deepEqual(CS.overlayChain(STATE.HELP, STATE.OVER), ['over', 'help']);
  assert.deepEqual(CS.overlayChain(STATE.HELP, STATE.START), ['help']);
  assert.equal(CS.nextFocusIndex(0, 0, false), -1);
  assert.equal(CS.nextFocusIndex(3, 2, false), 0);
  assert.equal(CS.nextFocusIndex(3, 0, true), 2);
  assert.equal(CS.nextFocusIndex(3, -1, true), 2);
});

// ---- Clock -----------------------------------------------------------------
test('FixedClock yields whole steps, clamps stalls and forgets time while stopped', () => {
  const clock = new FixedClock(STEP_MS, 4);
  assert.equal(clock.advance(0, true), 0);
  assert.equal(clock.advance(34, true), 2);
  assert.equal(clock.advance(5000, true), 4);
  assert.equal(clock.acc, 0);
  assert.equal(clock.advance(6000, false), 0);
  assert.equal(clock.last, null);
  assert.equal(clock.advance(7000, true), 0);
});

// ---- Freeze and resume -----------------------------------------------------
test('pause freezes carrier, jammers, burst, waterfall and uptime; resume has no jump', () => {
  const g = newGame();
  g.beginSession();
  g.keys.KeyD = true;
  g.keys.Space = true;
  let t = run(g, 0, 90);
  g.keys = {};
  const snapshot = JSON.stringify([g.carrierX, g.jammers, g.burstProg, g.integrity, g.waterfall.length, g.steps]);
  g.pause('test');
  t = run(g, t + 8000, 90);
  assert.equal(JSON.stringify([g.carrierX, g.jammers, g.burstProg, g.integrity, g.waterfall.length, g.steps]), snapshot);

  g.resume();
  t += 240000; // tab was away for four minutes
  assert.equal(g.tick(t), 0);
  assert.equal(JSON.stringify([g.carrierX, g.jammers, g.burstProg, g.integrity, g.waterfall.length, g.steps]), snapshot);
  const steps = g.steps;
  g.tick(t + 17);
  assert.equal(g.steps, steps + 1, 'exactly one step after one frame, no jump');
});

test('simulation speed is 60 Hz regardless of display refresh rate', () => {
  const fast = newGame();
  const slow = newGame();
  fast.beginSession();
  slow.beginSession();
  let t = 0;
  for (let i = 0; i < 288; i++) { t += 1000 / 144; fast.tick(t); }
  t = 0;
  for (let i = 0; i < 72; i++) { t += 1000 / 36; slow.tick(t); }
  assert.ok(Math.abs(fast.steps - slow.steps) <= 4, fast.steps + ' vs ' + slow.steps);
  assert.ok(fast.steps >= 116 && fast.steps <= 124);
});

test('held keys are cleared on pause and ignored while frozen', () => {
  const g = newGame();
  g.beginSession();
  key(g, 'KeyD');
  assert.equal(g.keys.KeyD, true);
  g.pause('blur');
  assert.deepEqual(g.keys, {});
  key(g, 'KeyD');
  assert.equal(g.keys.KeyD, undefined);
  g.resume();
  const x = g.carrierX;
  run(g, 0, 30);
  assert.equal(g.carrierX, x, 'no phantom movement after resume');
});

test('keyboard P / Escape toggle pause, H toggles help, M mutes', () => {
  const g = newGame();
  g.beginSession();
  key(g, 'KeyP');
  assert.equal(g.fsm.state, STATE.PAUSED);
  key(g, 'KeyP');
  assert.equal(g.fsm.state, STATE.PLAYING);
  key(g, 'Escape');
  assert.equal(g.fsm.state, STATE.PAUSED);
  key(g, 'KeyH');
  assert.equal(g.fsm.state, STATE.HELP);
  key(g, 'Escape');
  assert.equal(g.fsm.state, STATE.PAUSED);
  key(g, 'Escape');
  assert.equal(g.fsm.state, STATE.PLAYING);
  key(g, 'KeyM');
  assert.equal(g.muted, true);
});

test('hub PAUSE and RESUME messages freeze and release the game', () => {
  const g = newGame();
  g.beginSession();
  g.onMessage({ data: { type: 'ARCADEVERSE_PAUSE' } });
  assert.equal(g.fsm.state, STATE.PAUSED);
  g.onMessage({ data: { type: 'ARCADEVERSE_RESUME' } });
  assert.equal(g.fsm.state, STATE.PLAYING);
  g.onMessage({ data: null });
  g.onMessage({ data: { type: 3 } });
  assert.equal(g.fsm.state, STATE.PLAYING);
});

// ---- Gameplay rules --------------------------------------------------------
test('carrier retunes at 320 px/s and stays inside the spectrum', () => {
  const g = newGame();
  g.beginSession();
  clearJammers(g);
  g.keys.KeyD = true;
  for (let i = 0; i < 60; i++) g.step();
  assert.ok(Math.abs(g.carrierX - (450 + 320)) < 1e-6);
  for (let i = 0; i < 120; i++) g.step();
  assert.equal(g.carrierX, 880);
  g.keys = { KeyA: true };
  for (let i = 0; i < 600; i++) g.step();
  assert.equal(g.carrierX, 20);
});

test('transmitting in clear spectrum completes a packet and escalates to three jammers', () => {
  const g = newGame();
  g.beginSession();
  clearJammers(g);
  g.keys.Space = true;
  const perPacket = Math.ceil(60 / 1.15) + 1;
  for (let i = 0; i < perPacket; i++) g.step();
  assert.equal(g.packets, 1);
  for (let i = 0; i < perPacket * 4; i++) g.step();
  assert.equal(g.packets, 5);
  assert.equal(g.jammers.length, 3, 'the extra jammer is added until three are active');
  assert.equal(g.maxJammers, 3);
});

test('transmitting inside a jammer band drains integrity and ends the run in GAME_OVER', () => {
  const store = memoryStorage();
  const g = newGame(store);
  g.beginSession();
  g.jammers = [{ x: 400, w: 120, vx: 0 }];
  g.carrierX = 450;
  g.keys.Space = true;
  g.packets = 3;
  let i = 0;
  while (g.fsm.state === STATE.PLAYING && i < 400) { g.step(); i++; }
  assert.equal(g.fsm.state, STATE.OVER);
  assert.ok(i >= 155 && i <= 162, 'steps to drain 100 at 38/s: ' + i);
  const saved = JSON.parse(store.getItem(STATS_KEY));
  assert.equal(saved.bestPackets, 3);
  assert.equal(saved.runsCompleted, 1);
});

test('restart commits once, purges the run and returns to PLAYING', () => {
  const store = memoryStorage();
  const g = newGame(store);
  g.beginSession();
  g.audioCtx = fakeAudio();
  clearJammers(g);
  g.keys.Space = true;
  for (let i = 0; i < 130; i++) g.step();
  g.playTone(500, 'sine', 0.1);
  assert.ok(g.packets >= 1);
  g.pause('x');
  key(g, 'KeyR');
  assert.equal(g.fsm.state, STATE.PLAYING);
  assert.equal(g.packets, 0);
  assert.equal(g.integrity, 100);
  assert.equal(g.waterfall.length, 0);
  assert.equal(g.steps, 0);
  assert.equal(g.jammers.length, 2);
  assert.equal(g.voices.length, 0);
  assert.deepEqual(g.keys, {});
  assert.equal(JSON.parse(store.getItem(STATS_KEY)).runsCompleted, 1);
  key(g, 'KeyR');
  assert.equal(JSON.parse(store.getItem(STATS_KEY)).runsCompleted, 1, 'an empty run is not counted');
});

// ---- Audio -----------------------------------------------------------------
test('pause suspends the AudioContext, resume restores it, mute silences tones', () => {
  const g = newGame();
  g.beginSession();
  const ctx = (g.audioCtx = fakeAudio());
  g.pause('p');
  assert.equal(ctx.state, 'suspended');
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 0);
  g.resume();
  assert.equal(ctx.state, 'running');
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
  g.setMuted(true);
  assert.equal(ctx.oscillators[0].stopped, true);
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
});

test('hub audio config and set-volume messages update and persist mute and volume', () => {
  const store = memoryStorage();
  const g = newGame(store);
  g.onMessage({ data: { type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.4 } });
  assert.equal(g.muted, true);
  assert.equal(g.volume, 0.4);
  g.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 5 } });
  assert.equal(g.volume, 1);
  g.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 'loud' } });
  assert.equal(g.volume, 1);
  const saved = JSON.parse(store.getItem(STATS_KEY));
  assert.equal(saved.audio.muted, true);
  assert.equal(saved.audio.volume, 1);
});

// ---- Stats persistence -----------------------------------------------------
test('empty storage loads defaults', () => {
  const s = new StatsStore(memoryStorage());
  assert.deepEqual(s.load(), CS.defaultStats());
  assert.equal(s.recovered, false);
});

test('corrupted JSON, wrong version and wrong shapes fall back to defaults', () => {
  ['{broken', '123', 'null', '[]', '{"v":2}', '{"v":0,"bestPackets":9}', '"x"'].forEach((text) => {
    const s = new StatsStore(memoryStorage({ [STATS_KEY]: text }));
    assert.deepEqual(s.load(), CS.defaultStats(), text);
    assert.equal(s.recovered, true, text);
  });
});

test('stats fields are clamped when loaded from untrusted storage', () => {
  const raw = JSON.stringify({
    v: 1, bestPackets: -5, bestStage: 99, bestSurvival: 'long', runsCompleted: 12.9,
    audio: { muted: 1, volume: -3 }
  });
  const st = new StatsStore(memoryStorage({ [STATS_KEY]: raw })).load();
  assert.equal(st.bestPackets, 0);
  assert.equal(st.bestStage, 3);
  assert.equal(st.bestSurvival, 0);
  assert.equal(st.runsCompleted, 12);
  assert.equal(st.audio.muted, false);
  assert.equal(st.audio.volume, 0);
});

test('blocked or throwing storage never throws and is reported as not saved', () => {
  const throwing = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };
  const s = new StatsStore(throwing);
  assert.deepEqual(s.load(), CS.defaultStats());
  assert.equal(s.persistent, false);
  assert.equal(s.recordRun(4, 2, 30), false);
  assert.equal(s.stats.bestPackets, 4, 'progress still kept in memory');
  const none = new StatsStore(null);
  assert.deepEqual(none.load(), CS.defaultStats());
  assert.equal(none.save(), false);

  const g = newGame(throwing);
  g.beginSession();
  g.jammers = [{ x: 400, w: 120, vx: 0 }];
  g.keys.Space = true;
  assert.doesNotThrow(() => { for (let i = 0; i < 200; i++) g.step(); });
  assert.equal(g.fsm.state, STATE.OVER);
  assert.match(g.statsLine(), /not saved/);
});

test('recordRun keeps the best of each stat and reloads identically', () => {
  const s = new StatsStore(memoryStorage());
  s.load();
  s.recordRun(6, 3, 80);
  s.recordRun(2, 2, 20);
  assert.equal(s.stats.bestPackets, 6);
  assert.equal(s.stats.bestStage, 3);
  assert.equal(s.stats.bestSurvival, 80);
  assert.equal(s.stats.runsCompleted, 2);
  const again = new StatsStore(s.storage);
  assert.deepEqual(again.load(), s.stats);
});

// ---- Teardown --------------------------------------------------------------
test('ARCADEVERSE_TEARDOWN closes audio, stops voices and releases handles; idempotent', () => {
  const g = newGame();
  g.beginSession();
  const ctx = (g.audioCtx = fakeAudio());
  g.playTone(500, 'sine', 0.1);
  run(g, 0, 10);
  let removed = 0;
  g.cleanups.push(() => { removed++; });
  g.onMessage({ data: { type: 'ARCADEVERSE_TEARDOWN' } });
  assert.equal(g.destroyed, true);
  assert.equal(ctx.state, 'closed');
  assert.equal(ctx.oscillators[0].stopped, true);
  assert.equal(g.audioCtx, null);
  assert.equal(removed, 1);
  assert.equal(g.jammers.length, 0);
  assert.equal(g.waterfall.length, 0);
  assert.equal(g.fsm.listeners.length, 0);
  assert.equal(g.tick(99999), 0);
  g.destroy();
  assert.equal(removed, 1);
});
