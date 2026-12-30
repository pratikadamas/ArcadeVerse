/**
 * Chronometer Cage session layer tests: state machine, deterministic freeze/resume,
 * versioned stats recovery, audio suspend/resume and lifecycle teardown.
 * Run: node --test scripts/test-chronometer-cage-session.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CC = require(path.join(__dirname, '..', 'games', 'chronometer-cage_babin123456', 'game.js'));
const { Bench, SessionFSM, FixedClock, StatsStore, STATE, STATS_KEY, STEP_MS } = CC;

function fakeCanvas() {
  return { width: 760, height: 440, getContext: () => ({}) };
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

// Drive the bench with rAF-like timestamps (17 ms apart). Returns the last timestamp.
function run(b, from, frames) {
  let t = from;
  for (let i = 0; i < frames; i++) {
    t += 17;
    b.tick(t);
  }
  return t;
}

function newBench(storage) {
  return new Bench(fakeCanvas(), {}, { storage: storage === undefined ? memoryStorage() : storage });
}

const key = (b, code, extra) => b.onKeyDown(Object.assign({ code, preventDefault() {}, target: {} }, extra));

// Voyage 12 at 41.5 C needs a trim that cancels the thermal error.
function certifyCurrent(b) {
  for (let trim = -50; trim <= 50; trim++) {
    if (Math.abs(CC.calcDrift(CC.VOYAGES[b.voyIdx], trim, b.fusee)) <= 0.8) {
      b.setTrim(trim);
      return trim;
    }
  }
  throw new Error('no certifying trim found');
}

// ---- Physics helpers -------------------------------------------------------
test('calcDrift keeps the original thermal and torque model', () => {
  assert.equal(CC.calcDrift({ temp: 20 }, 0, 78), 0);
  assert.ok(Math.abs(CC.calcDrift({ temp: 30 }, 0, 78) - 2.2) < 1e-9);
  assert.ok(Math.abs(CC.calcDrift({ temp: 20 }, 10, 78) - 1.4) < 1e-9);
  assert.ok(Math.abs(CC.calcDrift({ temp: 20 }, 0, 88) - 0.5) < 1e-9);
});

test('scoreForDrift rewards tighter drift and stays within 40..100', () => {
  assert.equal(CC.scoreForDrift(0), 100);
  assert.equal(CC.scoreForDrift(0.8), 40);
  assert.ok(CC.scoreForDrift(0.2) > CC.scoreForDrift(0.6));
  assert.equal(CC.scoreForDrift(5), 40);
});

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

test('HELP_MODAL returns to the state it was opened from', () => {
  const fsm = new SessionFSM();
  fsm.go(STATE.PLAYING);
  fsm.go(STATE.PAUSED);
  assert.ok(fsm.toggleHelp());
  assert.equal(fsm.returnTo, STATE.PAUSED);
  assert.equal(fsm.go(STATE.OVER), false);
  assert.ok(fsm.toggleHelp());
  assert.equal(fsm.state, STATE.PAUSED);
  assert.equal(fsm.returnTo, null);
});

test('isFrozenPlay is true for pause and for help opened over a live session', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.isFrozenPlay(), false);
  fsm.go(STATE.HELP);
  assert.equal(fsm.isFrozenPlay(), false, 'help over the start screen is not a frozen session');
  fsm.go(STATE.PLAYING);
  fsm.go(STATE.HELP);
  assert.equal(fsm.isFrozenPlay(), true);
});

test('overlayChain and nextFocusIndex helpers', () => {
  assert.deepEqual(CC.overlayChain(STATE.START, null), ['help']);
  assert.deepEqual(CC.overlayChain(STATE.PLAYING, null), []);
  assert.deepEqual(CC.overlayChain(STATE.HELP, STATE.PAUSED), ['pause', 'help']);
  assert.deepEqual(CC.overlayChain(STATE.HELP, STATE.OVER), ['over', 'help']);
  assert.deepEqual(CC.overlayChain(STATE.HELP, STATE.START), ['help']);
  assert.equal(CC.nextFocusIndex(0, 0, false), -1);
  assert.equal(CC.nextFocusIndex(3, 2, false), 0);
  assert.equal(CC.nextFocusIndex(3, 0, true), 2);
  assert.equal(CC.nextFocusIndex(3, -1, true), 2);
});

// ---- Clock -----------------------------------------------------------------
test('FixedClock yields whole steps, clamps stalls and forgets time while stopped', () => {
  const clock = new FixedClock(STEP_MS, 4);
  assert.equal(clock.advance(0, true), 0);
  assert.equal(clock.advance(34, true), 2);
  assert.equal(clock.advance(5000, true), 4, 'a long stall is clamped and capped');
  assert.equal(clock.acc, 0, 'backlog is dropped');
  assert.equal(clock.advance(6000, false), 0);
  assert.equal(clock.last, null);
  assert.equal(clock.advance(7000, true), 0, 'resume frame never jumps');
});

// ---- Freeze and resume -----------------------------------------------------
test('pause freezes balance wheel phase and bench timer; resume has no jump', () => {
  const b = newBench();
  b.beginSession();
  let t = run(b, 0, 130);
  const osc = b.osc;
  const steps = b.benchSteps;
  assert.ok(steps > 100);

  assert.ok(b.pause('test'));
  t = run(b, t + 9000, 60);
  assert.equal(b.osc, osc);
  assert.equal(b.benchSteps, steps);

  b.resume();
  t += 300000;
  assert.equal(b.tick(t), 0, 'first frame after resume only re-anchors');
  assert.equal(b.osc, osc);
  b.tick(t + 17);
  assert.ok(Math.abs(b.osc - (osc + 0.08)) < 1e-9, 'exactly one step after one frame');
});

test('swing speed matches 60 Hz regardless of frame pacing', () => {
  const fast = newBench();
  const slow = newBench();
  fast.beginSession();
  slow.beginSession();
  let t = 0;
  for (let i = 0; i < 240; i++) { t += 1000 / 144; fast.tick(t); }
  t = 0;
  for (let i = 0; i < 60; i++) { t += 1000 / 36; slow.tick(t); }
  assert.ok(Math.abs(fast.benchSteps - slow.benchSteps) <= 4, fast.benchSteps + ' vs ' + slow.benchSteps);
  assert.ok(fast.benchSteps >= 96 && fast.benchSteps <= 104);
});

test('sliders and lock are ignored unless the session is PLAYING', () => {
  const b = newBench();
  assert.equal(b.setTrim(10), false, 'start screen');
  assert.equal(b.lockCalibration(), false);
  b.beginSession();
  assert.ok(b.setTrim(10));
  b.pause('x');
  assert.equal(b.setTrim(-10), false);
  assert.equal(b.setFusee(40), false);
  assert.equal(b.lockCalibration(), false);
  assert.equal(b.trim, 10);
});

test('keyboard P / Escape toggle pause, H toggles help, shortcuts work on sliders', () => {
  const b = newBench();
  b.beginSession();
  key(b, 'KeyP');
  assert.equal(b.fsm.state, STATE.PAUSED);
  key(b, 'KeyP');
  assert.equal(b.fsm.state, STATE.PLAYING);
  key(b, 'Escape');
  assert.equal(b.fsm.state, STATE.PAUSED);
  key(b, 'KeyH');
  assert.equal(b.fsm.state, STATE.HELP);
  key(b, 'Escape');
  assert.equal(b.fsm.state, STATE.PAUSED);
  key(b, 'Escape');
  assert.equal(b.fsm.state, STATE.PLAYING);
  b.onKeyDown({ code: 'KeyP', preventDefault() {}, target: { tagName: 'INPUT', type: 'range' } });
  assert.equal(b.fsm.state, STATE.PAUSED, 'range inputs do not swallow shortcuts');
  b.resume();
  b.onKeyDown({ code: 'KeyP', preventDefault() {}, target: { tagName: 'INPUT', type: 'text' } });
  assert.equal(b.fsm.state, STATE.PLAYING, 'text inputs keep their keys');
});

test('hub PAUSE and RESUME messages freeze and release the bench', () => {
  const b = newBench();
  b.beginSession();
  b.onMessage({ data: { type: 'ARCADEVERSE_PAUSE' } });
  assert.equal(b.fsm.state, STATE.PAUSED);
  b.onMessage({ data: { type: 'ARCADEVERSE_RESUME' } });
  assert.equal(b.fsm.state, STATE.PLAYING);
  b.onMessage({ data: null });
  b.onMessage({ data: { type: 7 } });
  assert.equal(b.fsm.state, STATE.PLAYING);
});

// ---- Gameplay and restart --------------------------------------------------
test('lock calibration certifies, scores, enables Next and advances the voyage', () => {
  const nextBtn = { disabled: true };
  const b = new Bench(fakeCanvas(), { btnNext: nextBtn }, { storage: memoryStorage() });
  b.beginSession();
  b.setTrim(50);
  b.lockCalibration();
  assert.equal(b.certified, false, 'voyage 1 at 4 C cannot hold drift with +50 trim');
  assert.equal(b.streak, 0);
  certifyCurrent(b);
  b.lockCalibration();
  assert.equal(b.certified, true);
  assert.equal(nextBtn.disabled, false);
  assert.equal(b.streak, 0, 'second attempt does not extend the first-try streak');
  assert.ok(b.store.stats.scores[0] >= 40);
  assert.equal(b.store.stats.bestVoyage, 1);
  assert.ok(b.nextVoyage());
  assert.equal(b.voyIdx, 1);
  assert.equal(nextBtn.disabled, true);
});

test('first-try certifications build the best streak', () => {
  const b = newBench();
  b.beginSession();
  for (let i = 0; i < 3; i++) {
    certifyCurrent(b);
    b.lockCalibration();
    b.nextVoyage();
  }
  assert.equal(b.streak, 3);
  assert.equal(b.store.stats.bestStreak, 3);
});

test('certifying voyage 12 ends the run in GAME_OVER and counts one completed run', () => {
  const b = newBench();
  b.beginSession();
  for (let i = 0; i < CC.VOYAGES.length; i++) {
    certifyCurrent(b);
    b.lockCalibration();
    if (i < CC.VOYAGES.length - 1) b.nextVoyage();
  }
  assert.equal(b.fsm.state, STATE.OVER);
  assert.equal(b.store.stats.runsCompleted, 1);
  assert.equal(b.store.stats.bestVoyage, 12);
  assert.equal(b.store.stats.bestScore > 12 * 39, true);
  const steps = b.benchSteps;
  run(b, 0, 20);
  assert.equal(b.benchSteps, steps, 'bench stops after the run ends');
});

test('R and restart purge sliders, clocks, streak and tones and return to PLAYING', () => {
  const b = newBench();
  b.beginSession();
  b.audioCtx = fakeAudio();
  run(b, 0, 80);
  b.setTrim(33);
  b.setFusee(55);
  b.playTone(500, 'sine', 0.1);
  b.streak = 4;
  b.voyIdx = 5;
  b.pause('x');
  key(b, 'KeyR');
  assert.equal(b.fsm.state, STATE.PLAYING);
  assert.equal(b.voyIdx, 0);
  assert.equal(b.trim, 0);
  assert.equal(b.fusee, 75);
  assert.equal(b.osc, 0);
  assert.equal(b.benchSteps, 0);
  assert.equal(b.streak, 0);
  assert.equal(b.voices.length, 0);
});

// ---- Audio -----------------------------------------------------------------
test('pause suspends the AudioContext, resume restores it, mute silences tones', () => {
  const b = newBench();
  b.beginSession();
  const ctx = (b.audioCtx = fakeAudio());
  b.pause('p');
  assert.equal(ctx.state, 'suspended');
  b.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 0, 'no tones while frozen');
  b.resume();
  assert.equal(ctx.state, 'running');
  b.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
  b.setMuted(true);
  assert.equal(ctx.oscillators[0].stopped, true);
  b.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
});

test('the balance wheel ticks once per half swing and not while paused', () => {
  const b = newBench();
  b.beginSession();
  const ctx = (b.audioCtx = fakeAudio());
  run(b, 0, 200);
  const ticks = ctx.oscillators.length;
  assert.ok(ticks >= 3 && ticks <= 8, 'ticks: ' + ticks);
  b.pause('p');
  run(b, 10000, 100);
  assert.equal(ctx.oscillators.length, ticks);
});

test('hub audio config and set-volume messages update and persist mute and volume', () => {
  const store = memoryStorage();
  const b = newBench(store);
  b.onMessage({ data: { type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.4 } });
  assert.equal(b.muted, true);
  assert.equal(b.volume, 0.4);
  b.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 5 } });
  assert.equal(b.volume, 1);
  b.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 'loud' } });
  assert.equal(b.volume, 1);
  const saved = JSON.parse(store.getItem(STATS_KEY));
  assert.equal(saved.audio.muted, true);
  assert.equal(saved.audio.volume, 1);
});

// ---- Stats persistence -----------------------------------------------------
test('empty storage loads defaults', () => {
  const s = new StatsStore(memoryStorage());
  assert.deepEqual(s.load(), CC.defaultStats());
  assert.equal(s.recovered, false);
});

test('corrupted JSON, wrong version and wrong shapes fall back to defaults', () => {
  ['{broken', '123', 'null', '[]', '{"v":2}', '{"v":0,"bestVoyage":3}', '"x"'].forEach((text) => {
    const s = new StatsStore(memoryStorage({ [STATS_KEY]: text }));
    assert.deepEqual(s.load(), CC.defaultStats(), text);
    assert.equal(s.recovered, true, text);
  });
});

test('stats fields are clamped and the score is recomputed from untrusted storage', () => {
  const raw = JSON.stringify({
    v: 1, bestVoyage: 999, bestStreak: -2, bestScore: 123456, runsCompleted: 'many',
    scores: [100, 500, -5, 'x', 60], audio: { muted: 'yes', volume: 9 }
  });
  const st = new StatsStore(memoryStorage({ [STATS_KEY]: raw })).load();
  assert.equal(st.bestVoyage, CC.VOYAGES.length);
  assert.equal(st.bestStreak, 0);
  assert.equal(st.runsCompleted, 0);
  assert.deepEqual(st.scores.slice(0, 5), [100, 100, 0, 0, 60]);
  assert.equal(st.bestScore, 260);
  assert.equal(st.audio.muted, false);
  assert.equal(st.audio.volume, 1);
});

test('blocked or throwing storage never throws and is reported as not saved', () => {
  const throwing = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };
  const s = new StatsStore(throwing);
  assert.deepEqual(s.load(), CC.defaultStats());
  assert.equal(s.persistent, false);
  assert.equal(s.recordCertify(0, 80, 1), false);
  assert.equal(s.stats.scores[0], 80, 'progress still kept in memory');
  const none = new StatsStore(null);
  assert.deepEqual(none.load(), CC.defaultStats());
  assert.equal(none.save(), false);

  const b = newBench(throwing);
  b.beginSession();
  certifyCurrent(b);
  assert.doesNotThrow(() => b.lockCalibration());
  assert.match(b.statsLine(), /not saved/);
});

test('recordCertify keeps the best score per voyage and reloads identically', () => {
  const s = new StatsStore(memoryStorage());
  s.load();
  s.recordCertify(0, 60, 1);
  s.recordCertify(0, 90, 2);
  s.recordCertify(0, 50, 1);
  s.recordCertify(4, 70, 3);
  assert.equal(s.stats.scores[0], 90);
  assert.equal(s.stats.bestScore, 160);
  assert.equal(s.stats.bestVoyage, 5);
  assert.equal(s.stats.bestStreak, 3);
  const again = new StatsStore(s.storage);
  assert.deepEqual(again.load(), s.stats);
});

// ---- Teardown --------------------------------------------------------------
test('ARCADEVERSE_TEARDOWN closes audio, stops voices and releases handles; idempotent', () => {
  const b = newBench();
  b.beginSession();
  const ctx = (b.audioCtx = fakeAudio());
  b.playTone(500, 'sine', 0.1);
  run(b, 0, 10);
  let removed = 0;
  b.cleanups.push(() => { removed++; });
  b.onMessage({ data: { type: 'ARCADEVERSE_TEARDOWN' } });
  assert.equal(b.destroyed, true);
  assert.equal(ctx.state, 'closed');
  assert.equal(ctx.oscillators[0].stopped, true);
  assert.equal(b.audioCtx, null);
  assert.equal(removed, 1);
  assert.equal(b.fsm.listeners.length, 0);
  assert.equal(b.tick(99999), 0);
  b.destroy();
  assert.equal(removed, 1);
});
