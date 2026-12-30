/**
 * Session FSM, clock freeze, scoring, stats schema recovery and hub audio parsing for
 * games/catapult-counterpoise_babin (run: node --test scripts/tests/test-catapult-counterpoise-session.js)
 */
const test = require('node:test');
const assert = require('node:assert');
const CP = require('../../games/catapult-counterpoise_babin/game.js');

function makeSession() {
  const t = { now: 1000 };
  const log = [];
  const session = CP.createSession({ now: () => t.now, onChange: (a, b) => log.push(a + '>' + b) });
  return { t, log, session };
}

test('module loads without a DOM and exposes the core', () => {
  assert.strictEqual(typeof CP.createSession, 'function');
  assert.deepStrictEqual(Object.keys(CP.STATES), ['START', 'PLAYING', 'PAUSED', 'HELP_MODAL', 'GAME_OVER']);
  assert.strictEqual(CP.LEVEL_COUNT, 12);
});

test('FSM follows START -> PLAYING -> PAUSED -> HELP_MODAL -> GAME_OVER rules', () => {
  const { session, log } = makeSession();
  assert.strictEqual(session.state, 'START');
  assert.strictEqual(session.pause(), false, 'cannot pause before starting');
  assert.strictEqual(session.finish(), false, 'cannot finish before starting');
  assert.strictEqual(session.begin(), true);
  assert.strictEqual(session.begin(), false, 'begin only works from START');
  assert.strictEqual(session.pause(), true);
  assert.strictEqual(session.state, 'PAUSED');
  assert.strictEqual(session.openHelp(), true);
  assert.strictEqual(session.pause(), false, 'no pause from help');
  assert.strictEqual(session.closeHelp(), true);
  assert.strictEqual(session.state, 'PAUSED', 'help returns to where it was opened');
  assert.strictEqual(session.resume(), true);
  assert.strictEqual(session.finish(), true);
  assert.strictEqual(session.state, 'GAME_OVER');
  assert.strictEqual(session.pause(), false);
  assert.deepStrictEqual(log, [
    'START>PLAYING', 'PLAYING>PAUSED', 'PAUSED>HELP_MODAL', 'HELP_MODAL>PAUSED', 'PAUSED>PLAYING', 'PLAYING>GAME_OVER',
  ]);
});

test('help opened from START and PLAYING returns to the same state', () => {
  const a = makeSession();
  a.session.openHelp();
  a.session.closeHelp();
  assert.strictEqual(a.session.state, 'START');
  const b = makeSession();
  b.session.begin();
  b.session.openHelp();
  b.session.closeHelp();
  assert.strictEqual(b.session.state, 'PLAYING');
});

test('togglePause flips only between PLAYING and PAUSED', () => {
  const { session } = makeSession();
  assert.strictEqual(session.togglePause(), false);
  session.begin();
  assert.strictEqual(session.togglePause(), true);
  assert.strictEqual(session.state, 'PAUSED');
  assert.strictEqual(session.togglePause(), true);
  assert.strictEqual(session.state, 'PLAYING');
  session.openHelp();
  assert.strictEqual(session.togglePause(), false);
});

test('physics step is zero while paused and resumes without a time jump', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 16;
  assert.strictEqual(session.step(), 16);
  session.pause();
  t.now += 60000; // a minute passes while paused
  assert.strictEqual(session.step(), 0, 'no step while paused');
  assert.strictEqual(session.clock.elapsedMs, 16);
  session.resume();
  assert.strictEqual(session.step(), 0, 'first step after resume is zero, not a one minute jump');
  t.now += 16;
  assert.strictEqual(session.step(), 16);
  assert.strictEqual(session.clock.elapsedMs, 32);
});

test('time spent in the help dialog is not counted', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 150;
  session.openHelp(); // stops the clock and banks the 150 ms
  t.now += 30000;
  session.closeHelp();
  t.now += 50;
  session.step();
  assert.strictEqual(session.clock.elapsedMs, 200);
});

test('a stalled frame is capped instead of adding a huge step', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 5000;
  assert.strictEqual(session.step(), CP.MAX_FRAME_MS);
});

test('autoPause freezes a live game and redirects help to PAUSED', () => {
  const live = makeSession();
  live.session.begin();
  assert.strictEqual(live.session.autoPause(), true);
  assert.strictEqual(live.session.state, 'PAUSED');
  assert.strictEqual(live.session.autoPause(), false, 'already paused');

  const help = makeSession();
  help.session.begin();
  help.session.openHelp();
  assert.strictEqual(help.session.autoPause(), true);
  help.session.closeHelp();
  assert.strictEqual(help.session.state, 'PAUSED', 'never drops back into a running game');

  const start = makeSession();
  assert.strictEqual(start.session.autoPause(), false);
  assert.strictEqual(start.session.state, 'START');
});

test('restart resets the clock from PLAYING, PAUSED and GAME_OVER but not from help', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 200;
  session.step();
  assert.strictEqual(session.restart(), true);
  assert.strictEqual(session.state, 'PLAYING');
  assert.strictEqual(session.clock.elapsedMs, 0);
  t.now += 100;
  session.pause();
  assert.strictEqual(session.restart(), true);
  assert.strictEqual(session.clock.elapsedMs, 0);
  assert.strictEqual(session.state, 'PLAYING');
  session.finish();
  assert.strictEqual(session.restart(), true);
  assert.strictEqual(session.state, 'PLAYING');
  session.openHelp();
  assert.strictEqual(session.restart(), false);
  assert.strictEqual(session.state, 'HELP_MODAL');
});

test('breachScore rewards fewer shots with a floor', () => {
  assert.strictEqual(CP.breachScore(1), 600);
  assert.strictEqual(CP.breachScore(2), 450);
  assert.strictEqual(CP.breachScore(3), 300);
  assert.strictEqual(CP.breachScore(4), 150);
  assert.strictEqual(CP.breachScore(5), 100);
  assert.strictEqual(CP.breachScore(40), 100);
  assert.strictEqual(CP.breachScore(0), 600);
});

test('stats default when storage is empty, blocked or corrupted', () => {
  const defaults = CP.defaultStats();
  assert.deepStrictEqual(CP.loadStats(null), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => null }), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => { throw new Error('SecurityError'); } }), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => '{not json' }), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => '[1,2,3]' }), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => '"text"' }), defaults);
  assert.deepStrictEqual(CP.loadStats({ getItem: () => 'null' }), defaults);
});

test('stats with an unknown version are reset and bad fields are repaired', () => {
  assert.deepStrictEqual(CP.sanitizeStats({ v: 2, bestScore: 500 }), CP.defaultStats());
  const fixed = CP.sanitizeStats({
    v: 1, bestScore: -5, bestStage: 400, bestStreak: 'many', bestTimeMs: NaN, runsCompleted: 2.6, muted: 'yes', volume: 9,
  });
  assert.strictEqual(fixed.bestScore, 0);
  assert.strictEqual(fixed.bestStage, 12);
  assert.strictEqual(fixed.bestStreak, 0);
  assert.strictEqual(fixed.bestTimeMs, 0);
  assert.strictEqual(fixed.runsCompleted, 3);
  assert.strictEqual(fixed.muted, false);
  assert.strictEqual(fixed.volume, 1);
});

test('saveStats round-trips and survives a throwing setItem', () => {
  const mem = {};
  const storage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
  const stats = CP.applyRun(CP.defaultStats(), { score: 1500, stage: 4, streak: 3, timeMs: 0, completed: false });
  assert.strictEqual(CP.saveStats(storage, stats), true);
  assert.strictEqual(typeof mem[CP.STORE_KEY], 'string');
  assert.deepStrictEqual(CP.loadStats(storage), stats);
  const blocked = { setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.strictEqual(CP.saveStats(blocked, stats), false);
  assert.strictEqual(CP.saveStats(null, stats), false);
});

test('applyRun keeps the best values and counts only completed campaigns', () => {
  let s = CP.defaultStats();
  s = CP.applyRun(s, { score: 900, stage: 3, streak: 2, timeMs: 0, completed: false });
  assert.strictEqual(s.runsCompleted, 0);
  s = CP.applyRun(s, { score: 400, stage: 1, streak: 1, timeMs: 0, completed: false });
  assert.strictEqual(s.bestScore, 900);
  assert.strictEqual(s.bestStage, 3);
  assert.strictEqual(s.bestStreak, 2);
  s = CP.applyRun(s, { score: 5000, stage: 12, streak: 7, timeMs: 240000, completed: true });
  assert.strictEqual(s.runsCompleted, 1);
  assert.strictEqual(s.bestTimeMs, 240000);
  s = CP.applyRun(s, { score: 4000, stage: 12, streak: 4, timeMs: 300000, completed: true });
  assert.strictEqual(s.runsCompleted, 2);
  assert.strictEqual(s.bestTimeMs, 240000, 'a slower run does not replace the fastest');
  assert.strictEqual(s.bestScore, 5000);
});

test('hub audio messages are parsed and clamped; other messages are ignored', () => {
  assert.deepStrictEqual(CP.parseHubAudio({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.4 }), { muted: true, volume: 0.4 });
  assert.deepStrictEqual(CP.parseHubAudio({ type: 'ARCADEVERSE_VOLUME_SYNC', volume: -3 }), { volume: 0 });
  assert.deepStrictEqual(CP.parseHubAudio({ type: 'AV_MUTE_CHANGE', payload: { muted: false } }), { muted: false });
  assert.strictEqual(CP.parseHubAudio({ type: 'AV_MUTE_CHANGE' }), null);
  assert.strictEqual(CP.parseHubAudio({ type: 'ARCADEVERSE_PAUSE' }), null);
  assert.strictEqual(CP.parseHubAudio({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: 'x', volume: 'y' }), null);
  assert.strictEqual(CP.parseHubAudio(null), null);
  assert.strictEqual(CP.parseHubAudio('ARCADEVERSE_AUDIO_CONFIG'), null);
});

test('formatTime renders m:ss', () => {
  assert.strictEqual(CP.formatTime(0), '0:00');
  assert.strictEqual(CP.formatTime(59999), '0:59');
  assert.strictEqual(CP.formatTime(61000), '1:01');
  assert.strictEqual(CP.formatTime(-5), '0:00');
});
