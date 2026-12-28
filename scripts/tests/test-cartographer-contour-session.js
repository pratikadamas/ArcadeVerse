/**
 * Session FSM, clock freeze, stats schema recovery and hub audio parsing for
 * games/cartographer-contour_babin123456 (run: node --test scripts/tests/test-cartographer-contour-session.js)
 */
const test = require('node:test');
const assert = require('node:assert');
const CC = require('../../games/cartographer-contour_babin123456/game.js');

function makeSession() {
  const t = { now: 1000 };
  const log = [];
  const session = CC.createSession({ now: () => t.now, onChange: (a, b) => log.push(a + '>' + b) });
  return { t, log, session };
}

test('module loads without a DOM and exposes the core', () => {
  assert.strictEqual(typeof CC.createSession, 'function');
  assert.deepStrictEqual(Object.keys(CC.STATES), ['START', 'PLAYING', 'PAUSED', 'HELP_MODAL', 'GAME_OVER']);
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
  assert.strictEqual(session.state, 'HELP_MODAL');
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
  assert.strictEqual(b.session.state, 'HELP_MODAL');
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

test('clock freezes while paused and resumes without an elapsed-time jump', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 200;
  assert.strictEqual(session.tick(), 200);
  session.pause();
  t.now += 60000; // a minute passes while paused
  assert.strictEqual(session.tick(), 200, 'no time accrues while paused');
  session.resume();
  assert.strictEqual(session.tick(), 200, 'resuming adds nothing');
  t.now += 100;
  assert.strictEqual(session.tick(), 300);
});

test('time spent in the help dialog is not counted', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 150;
  session.openHelp();
  t.now += 30000;
  session.closeHelp();
  t.now += 50;
  assert.strictEqual(session.tick(), 200);
});

test('a stalled frame is capped instead of adding a huge step', () => {
  const { t, session } = makeSession();
  session.begin();
  t.now += 5000;
  assert.strictEqual(session.tick(), CC.MAX_FRAME_MS);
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
  const { t, session, log } = makeSession();
  session.begin();
  t.now += 200;
  session.tick();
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
  assert.ok(log.length > 0);
});

test('stats default when storage is empty, blocked or corrupted', () => {
  const defaults = CC.defaultStats();
  assert.deepStrictEqual(CC.loadStats(null), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => null }), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => { throw new Error('SecurityError'); } }), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => '{not json' }), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => '[1,2,3]' }), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => '"text"' }), defaults);
  assert.deepStrictEqual(CC.loadStats({ getItem: () => 'null' }), defaults);
});

test('stats with an unknown version are reset and bad fields are repaired', () => {
  assert.deepStrictEqual(CC.sanitizeStats({ v: 99, bestScore: 500 }), CC.defaultStats());
  const fixed = CC.sanitizeStats({
    v: 1, bestScore: -5, bestStage: 400, bestAccuracy: 'high', bestTimeMs: NaN, runsCompleted: 2.6, muted: 'yes', volume: 9,
  });
  assert.strictEqual(fixed.bestScore, 0);
  assert.strictEqual(fixed.bestStage, 12);
  assert.strictEqual(fixed.bestAccuracy, 0);
  assert.strictEqual(fixed.bestTimeMs, 0);
  assert.strictEqual(fixed.runsCompleted, 3);
  assert.strictEqual(fixed.muted, false);
  assert.strictEqual(fixed.volume, 1);
});

test('saveStats round-trips and survives a throwing setItem', () => {
  const mem = {};
  const storage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
  const stats = CC.applyRun(CC.defaultStats(), { score: 640, stage: 8, accuracy: 91, timeMs: 0, completed: false });
  assert.strictEqual(CC.saveStats(storage, stats), true);
  assert.strictEqual(typeof mem[CC.STORE_KEY], 'string');
  assert.deepStrictEqual(CC.loadStats(storage), stats);
  const blocked = { setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.strictEqual(CC.saveStats(blocked, stats), false);
  assert.strictEqual(CC.saveStats(null, stats), false);
});

test('applyRun keeps the best values and counts only completed runs', () => {
  let s = CC.defaultStats();
  s = CC.applyRun(s, { score: 300, stage: 4, accuracy: 80, timeMs: 0, completed: false });
  assert.strictEqual(s.runsCompleted, 0);
  s = CC.applyRun(s, { score: 200, stage: 2, accuracy: 70, timeMs: 0, completed: false });
  assert.strictEqual(s.bestScore, 300);
  assert.strictEqual(s.bestStage, 4);
  s = CC.applyRun(s, { score: 1000, stage: 12, accuracy: 95, timeMs: 240000, completed: true });
  assert.strictEqual(s.runsCompleted, 1);
  assert.strictEqual(s.bestTimeMs, 240000);
  s = CC.applyRun(s, { score: 900, stage: 12, accuracy: 90, timeMs: 300000, completed: true });
  assert.strictEqual(s.runsCompleted, 2);
  assert.strictEqual(s.bestTimeMs, 240000, 'a slower run does not replace the fastest');
  assert.strictEqual(s.bestScore, 1000);
});

test('hub audio messages are parsed and clamped; other messages are ignored', () => {
  assert.deepStrictEqual(CC.parseHubAudio({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.4 }), { muted: true, volume: 0.4 });
  assert.deepStrictEqual(CC.parseHubAudio({ type: 'ARCADEVERSE_VOLUME_SYNC', volume: 7 }), { volume: 1 });
  assert.deepStrictEqual(CC.parseHubAudio({ type: 'AV_MUTE_CHANGE', payload: { muted: false } }), { muted: false });
  assert.strictEqual(CC.parseHubAudio({ type: 'AV_MUTE_CHANGE' }), null);
  assert.strictEqual(CC.parseHubAudio({ type: 'ARCADEVERSE_PAUSE' }), null);
  assert.strictEqual(CC.parseHubAudio({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: 'x', volume: 'y' }), null);
  assert.strictEqual(CC.parseHubAudio(null), null);
  assert.strictEqual(CC.parseHubAudio('ARCADEVERSE_AUDIO_CONFIG'), null);
});

test('formatTime renders m:ss', () => {
  assert.strictEqual(CC.formatTime(0), '0:00');
  assert.strictEqual(CC.formatTime(59999), '0:59');
  assert.strictEqual(CC.formatTime(61000), '1:01');
  assert.strictEqual(CC.formatTime(-5), '0:00');
});
