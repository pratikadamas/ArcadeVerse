/**
 * Chrono Heist session layer tests: state machine, deterministic freeze/resume,
 * versioned stats recovery, audio suspend/resume and lifecycle teardown.
 * Run: node --test scripts/test-chrono-heist-session.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const CH = require(path.join(__dirname, '..', 'games', 'chrono-heist_babin', 'game.js'));
const { Game, SessionFSM, FixedClock, StatsStore, STATE, STATS_KEY, STEP_MS } = CH;

function fakeCanvas() {
  return { width: 880, height: 520, getContext: () => ({}) };
}

function memoryStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    map
  };
}

function fakeAudio() {
  const ctx = {
    state: 'running',
    calls: [],
    currentTime: 0,
    destination: {},
    suspend() { this.calls.push('suspend'); this.state = 'suspended'; return Promise.resolve(); },
    resume() { this.calls.push('resume'); this.state = 'running'; return Promise.resolve(); },
    close() { this.calls.push('close'); this.state = 'closed'; return Promise.resolve(); },
    createOscillator() {
      const osc = {
        stopped: false,
        type: '',
        frequency: { setValueAtTime() {} },
        connect() {},
        start() {},
        stop() { osc.stopped = true; }
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    },
    oscillators: []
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

// ---- State machine --------------------------------------------------------
test('FSM starts in START and follows START -> PLAYING -> PAUSED -> PLAYING', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.state, STATE.START);
  assert.equal(fsm.go(STATE.PLAYING), true);
  assert.equal(fsm.go(STATE.PAUSED), true);
  assert.equal(fsm.go(STATE.PLAYING), true);
  assert.equal(fsm.go(STATE.OVER), true);
  assert.equal(fsm.go(STATE.PLAYING), true);
});

test('FSM rejects illegal transitions and same-state moves', () => {
  const fsm = new SessionFSM();
  assert.equal(fsm.go(STATE.PAUSED), false);
  assert.equal(fsm.go(STATE.OVER), false);
  assert.equal(fsm.go(STATE.START), false);
  assert.equal(fsm.state, STATE.START);
  fsm.go(STATE.PLAYING);
  assert.equal(fsm.go(STATE.PLAYING), false);
  fsm.go(STATE.PAUSED);
  assert.equal(fsm.go(STATE.OVER), false);
});

test('HELP_MODAL returns to the state it was opened from', () => {
  const fsm = new SessionFSM();
  fsm.go(STATE.PLAYING);
  fsm.go(STATE.PAUSED);
  assert.equal(fsm.toggleHelp(), true);
  assert.equal(fsm.state, STATE.HELP);
  assert.equal(fsm.returnTo, STATE.PAUSED);
  assert.equal(fsm.go(STATE.OVER), false, 'help may only close back or start play');
  assert.equal(fsm.toggleHelp(), true);
  assert.equal(fsm.state, STATE.PAUSED);
  assert.equal(fsm.returnTo, null);
});

test('FSM notifies listeners with target, origin and reason', () => {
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

test('overlayChain stacks help over the overlay it was opened from', () => {
  assert.deepEqual(CH.overlayChain(STATE.START, null), ['help']);
  assert.deepEqual(CH.overlayChain(STATE.PLAYING, null), []);
  assert.deepEqual(CH.overlayChain(STATE.PAUSED, null), ['pause']);
  assert.deepEqual(CH.overlayChain(STATE.OVER, null), ['over']);
  assert.deepEqual(CH.overlayChain(STATE.HELP, STATE.PLAYING), ['help']);
  assert.deepEqual(CH.overlayChain(STATE.HELP, STATE.PAUSED), ['pause', 'help']);
  assert.deepEqual(CH.overlayChain(STATE.HELP, STATE.OVER), ['over', 'help']);
  assert.deepEqual(CH.overlayChain(STATE.HELP, STATE.START), ['help']);
});

test('nextFocusIndex wraps in both directions and handles empty lists', () => {
  assert.equal(CH.nextFocusIndex(0, 0, false), -1);
  assert.equal(CH.nextFocusIndex(3, 0, false), 1);
  assert.equal(CH.nextFocusIndex(3, 2, false), 0);
  assert.equal(CH.nextFocusIndex(3, 0, true), 2);
  assert.equal(CH.nextFocusIndex(3, -1, false), 0);
  assert.equal(CH.nextFocusIndex(3, -1, true), 2);
});

// ---- Fixed clock ----------------------------------------------------------
test('FixedClock runs whole steps and keeps the remainder', () => {
  const clock = new FixedClock(STEP_MS, 6);
  assert.equal(clock.advance(1000, true), 0, 'first frame only records the timestamp');
  assert.equal(clock.advance(1000 + STEP_MS * 2 + 1, true), 2);
});

test('FixedClock clamps long frames and caps catch-up steps', () => {
  const clock = new FixedClock(STEP_MS, 4);
  clock.advance(0, true);
  assert.equal(clock.advance(60000, true), 4, 'a long stall is clamped to 100 ms and capped at 4 steps');
  assert.equal(clock.acc, 0, 'the remaining backlog is dropped, not replayed');
  assert.equal(clock.advance(60017, true), 1);
});

test('FixedClock produces zero steps and forgets time while not running', () => {
  const clock = new FixedClock(STEP_MS, 6);
  clock.advance(0, true);
  assert.equal(clock.advance(500, false), 0);
  assert.equal(clock.last, null);
  assert.equal(clock.advance(900, true), 0, 'resume frame never jumps');
});

// ---- Pause / resume determinism -------------------------------------------
test('pausing freezes frame, stage time and loop recording; resume has no time jump', () => {
  const g = newGame();
  g.beginSession();
  let t = run(g, 0, 12);
  const frame = g.frameIndex;
  const time = g.stageTime;
  const recorded = g.currentRecording.length;
  assert.ok(frame >= 8, 'simulation advanced while playing');

  assert.equal(g.pause('test'), true);
  t = run(g, t + 5000, 30);
  assert.equal(g.frameIndex, frame);
  assert.equal(g.stageTime, time);
  assert.equal(g.currentRecording.length, recorded);

  g.resume();
  t += 120000; // the tab was away for two minutes
  assert.equal(g.tick(t), 0, 'first frame after resume only re-anchors the clock');
  assert.equal(g.frameIndex, frame);
  g.tick(t + 17);
  assert.equal(g.frameIndex, frame + 1, 'exactly one step after one frame, no jump');
});

test('input is dropped on pause so keys cannot stick across a freeze', () => {
  const g = newGame();
  g.beginSession();
  g.onKeyDown({ code: 'KeyD', preventDefault() {}, target: {} });
  assert.equal(g.keys.KeyD, true);
  g.pause('blur');
  assert.deepEqual(g.keys, {});
  g.onKeyDown({ code: 'KeyD', preventDefault() {}, target: {} });
  assert.equal(g.keys.KeyD, undefined, 'movement ignored while paused');
});

test('keyboard P and Escape toggle pause, H toggles help', () => {
  const g = newGame();
  g.beginSession();
  const press = (code, extra) => g.onKeyDown(Object.assign({ code, preventDefault() {}, target: {} }, extra));
  press('KeyP');
  assert.equal(g.fsm.state, STATE.PAUSED);
  press('KeyP');
  assert.equal(g.fsm.state, STATE.PLAYING);
  press('Escape');
  assert.equal(g.fsm.state, STATE.PAUSED);
  press('KeyH');
  assert.equal(g.fsm.state, STATE.HELP);
  press('Escape');
  assert.equal(g.fsm.state, STATE.PAUSED);
  press('Escape');
  assert.equal(g.fsm.state, STATE.PLAYING);
});

test('R records a ghost only while playing; Shift+R restarts the stage', () => {
  const g = newGame();
  const press = (code, extra) => g.onKeyDown(Object.assign({ code, preventDefault() {}, target: {} }, extra));
  press('KeyR');
  assert.equal(g.clones.length, 0, 'R is ignored on the start screen');
  g.beginSession();
  run(g, 0, 45);
  press('KeyR');
  assert.equal(g.clones.length, 1);
  press('KeyR', { shiftKey: true });
  assert.equal(g.clones.length, 0);
  assert.equal(g.frameIndex, 0);
  assert.equal(g.fsm.state, STATE.PLAYING);
});

test('hub PAUSE and RESUME messages freeze and release the session', () => {
  const g = newGame();
  g.beginSession();
  g.onMessage({ data: { type: 'ARCADEVERSE_PAUSE' } });
  assert.equal(g.fsm.state, STATE.PAUSED);
  g.onMessage({ data: { type: 'ARCADEVERSE_RESUME' } });
  assert.equal(g.fsm.state, STATE.PLAYING);
  g.onMessage({ data: null });
  g.onMessage({ data: { type: 42 } });
  assert.equal(g.fsm.state, STATE.PLAYING);
});

test('vault win moves to GAME_OVER once and stops stepping', () => {
  const g = newGame();
  g.beginSession();
  g.player.x = g.vault.x;
  g.player.y = g.vault.y;
  run(g, 0, 4);
  assert.equal(g.fsm.state, STATE.OVER);
  const frame = g.frameIndex;
  run(g, 1000, 30);
  assert.equal(g.frameIndex, frame);
  assert.equal(g.store.stats.runsCompleted, 1);
  assert.equal(g.store.stats.bestStage, 1);
  assert.equal(g.store.stats.stars[0], 3);
});

test('restart purges clones, recording, input, voices and returns to PLAYING', () => {
  const g = newGame();
  g.beginSession();
  g.audioCtx = fakeAudio();
  run(g, 0, 55);
  g.requestRewind();
  g.playTone(300, 'sine', 0.1);
  g.keys.KeyA = true;
  g.pause('x');
  g.restartStage();
  assert.equal(g.fsm.state, STATE.PLAYING);
  assert.equal(g.clones.length, 0);
  assert.equal(g.currentRecording.length, 0);
  assert.equal(g.frameIndex, 0);
  assert.deepEqual(g.keys, {});
  assert.equal(g.voices.length, 0);
});

// ---- Audio ----------------------------------------------------------------
test('pause suspends the AudioContext, resume restores it, muted state is respected', () => {
  const g = newGame();
  g.beginSession();
  const ctx = (g.audioCtx = fakeAudio());
  g.pause('p');
  assert.equal(ctx.state, 'suspended');
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 0, 'no tones while frozen');
  g.resume();
  assert.equal(ctx.state, 'running');
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
  g.setMuted(true);
  assert.equal(ctx.oscillators[0].stopped, true);
  g.playTone(440, 'sine', 0.1);
  assert.equal(ctx.oscillators.length, 1);
});

test('hub audio config and set-volume messages update mute and volume', () => {
  const store = memoryStorage();
  const g = newGame(store);
  g.onMessage({ data: { type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.4 } });
  assert.equal(g.muted, true);
  assert.equal(g.volume, 0.4);
  g.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 2 } });
  assert.equal(g.volume, 1);
  g.onMessage({ data: { type: 'ARCADEVERSE_SET_VOLUME', volume: 'loud' } });
  assert.equal(g.volume, 1);
  const saved = JSON.parse(store.getItem(STATS_KEY));
  assert.equal(saved.audio.muted, true);
  assert.equal(saved.audio.volume, 1);
});

// ---- Stats persistence ----------------------------------------------------
test('stats load defaults for empty storage', () => {
  const s = new StatsStore(memoryStorage());
  assert.deepEqual(s.load(), CH.defaultStats());
  assert.equal(s.recovered, false);
});

test('corrupted JSON, wrong version and wrong shapes fall back to defaults', () => {
  const bad = ['{not json', '123', 'null', '[]', '{"v":99}', '{"v":0,"bestStage":3}', '"text"'];
  bad.forEach((text) => {
    const s = new StatsStore(memoryStorage({ [STATS_KEY]: text }));
    assert.deepEqual(s.load(), CH.defaultStats(), 'payload ' + text);
    assert.equal(s.recovered, true, 'payload ' + text);
  });
});

test('stats fields are clamped and recomputed from untrusted storage', () => {
  const raw = JSON.stringify({
    v: 1,
    bestStage: 500,
    bestStreak: -4,
    bestScore: 99999,
    runsCompleted: 'many',
    stars: [3, 9, -1, 'x', 2],
    audio: { muted: 'yes', volume: 7 }
  });
  const s = new StatsStore(memoryStorage({ [STATS_KEY]: raw }));
  const st = s.load();
  assert.equal(st.bestStage, CH.STAGES.length);
  assert.equal(st.bestStreak, 0);
  assert.equal(st.runsCompleted, 0);
  assert.deepEqual(st.stars.slice(0, 5), [3, 3, 0, 0, 2]);
  assert.equal(st.bestScore, 8, 'score is derived from stars, never trusted');
  assert.equal(st.audio.muted, false);
  assert.equal(st.audio.volume, 1);
});

test('blocked or throwing storage never throws and reports not persistent', () => {
  const throwing = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };
  const s = new StatsStore(throwing);
  assert.deepEqual(s.load(), CH.defaultStats());
  assert.equal(s.persistent, false);
  assert.equal(s.recordClear(0, 3, 1), false);
  assert.equal(s.stats.runsCompleted, 1, 'progress is kept in memory');

  const none = new StatsStore(null);
  assert.deepEqual(none.load(), CH.defaultStats());
  assert.equal(none.save(), false);

  const g = newGame(throwing);
  g.beginSession();
  g.player.x = g.vault.x;
  g.player.y = g.vault.y;
  run(g, 0, 4);
  assert.equal(g.fsm.state, STATE.OVER);
  assert.match(g.statsLine(), /not saved/);
});

test('recordClear keeps best stars, best streak and stage progress', () => {
  const s = new StatsStore(memoryStorage());
  s.load();
  s.recordClear(0, 2, 1);
  s.recordClear(0, 3, 2);
  s.recordClear(0, 2, 1);
  s.recordClear(3, 3, 3);
  assert.equal(s.stats.stars[0], 3);
  assert.equal(s.stats.bestScore, 6);
  assert.equal(s.stats.bestStage, 4);
  assert.equal(s.stats.bestStreak, 3);
  assert.equal(s.stats.runsCompleted, 4);
  const reloaded = new StatsStore(s.storage);
  assert.deepEqual(reloaded.load(), s.stats);
});

// ---- Teardown -------------------------------------------------------------
test('ARCADEVERSE_TEARDOWN closes audio, stops voices and clears state', () => {
  const g = newGame();
  g.beginSession();
  const ctx = (g.audioCtx = fakeAudio());
  g.playTone(500, 'sine', 0.1);
  run(g, 0, 6);
  let removed = 0;
  g.cleanups.push(() => { removed++; });
  g.onMessage({ data: { type: 'ARCADEVERSE_TEARDOWN' } });
  assert.equal(g.destroyed, true);
  assert.equal(ctx.state, 'closed');
  assert.equal(ctx.oscillators[0].stopped, true);
  assert.equal(g.audioCtx, null);
  assert.equal(removed, 1);
  assert.equal(g.clones.length, 0);
  assert.equal(g.currentRecording.length, 0);
  assert.equal(g.fsm.listeners.length, 0);
  assert.equal(g.tick(99999), 0, 'no stepping after teardown');
  g.destroy();
  assert.equal(removed, 1, 'destroy is idempotent');
});
