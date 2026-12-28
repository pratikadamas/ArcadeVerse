'use strict';
// node --test scripts/tests/test-brick-breaker-dx-session.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gameDir = path.join(__dirname, '..', '..', 'games', 'brick-breaker-dx_babin');
const core = require(path.join(gameDir, 'game.js'));
const { STATES, createSession, sanitizeStats, loadStats, saveStats, defaultStats, formatClock, STATS_KEY } = core;

test('session starts in START with a stopped clock', () => {
  const s = createSession();
  assert.equal(s.state, STATES.START);
  assert.equal(s.tick(1000), 0);
  assert.equal(s.clockMs, 0);
});

test('only legal transitions are accepted', () => {
  const s = createSession();
  assert.equal(s.pause(), false);
  assert.equal(s.finish(), false);
  assert.equal(s.resume(), false);
  assert.equal(s.start(), true);
  assert.equal(s.start(), false);
  assert.equal(s.pause(), true);
  assert.equal(s.finish(), false);
  assert.equal(s.resume(), true);
  assert.equal(s.finish(), true);
  assert.equal(s.state, STATES.GAME_OVER);
});

test('clock advances only while PLAYING and the first frame measures zero', () => {
  const s = createSession();
  s.start();
  assert.equal(s.tick(1000), 0);
  assert.equal(s.tick(1016), 16);
  assert.equal(s.tick(1032), 16);
  assert.equal(s.clockMs, 32);
});

test('pause freezes the clock and resume has no elapsed-time jump', () => {
  const s = createSession();
  s.start();
  s.tick(0);
  s.tick(50);
  s.pause();
  assert.equal(s.tick(10000), 0);
  assert.equal(s.clockMs, 50);
  s.resume();
  assert.equal(s.tick(60000), 0, 'first frame after resume must not carry the frozen gap');
  assert.equal(s.tick(60016), 16);
  assert.equal(s.clockMs, 66);
});

test('a single long frame is clamped to MAX_DT_MS', () => {
  const s = createSession();
  s.start();
  s.tick(0);
  assert.equal(s.tick(5000), core.MAX_DT_MS);
});

test('help modal freezes the clock and returns to the state it came from', () => {
  for (const [setup, expected] of [
    [(s) => s.start(), STATES.PLAYING],
    [(s) => { s.start(); s.pause(); }, STATES.PAUSED],
    [() => {}, STATES.START],
    [(s) => { s.start(); s.finish(); }, STATES.GAME_OVER]
  ]) {
    const s = createSession();
    setup(s);
    assert.equal(s.openHelp(), true);
    assert.equal(s.state, STATES.HELP_MODAL);
    assert.equal(s.openHelp(), false);
    assert.equal(s.tick(100), 0);
    assert.equal(s.closeHelp(), true);
    assert.equal(s.state, expected);
  }
});

test('restart zeroes the clock from every state except HELP_MODAL', () => {
  const s = createSession();
  s.start();
  s.tick(0);
  s.tick(80);
  assert.equal(s.restart(), true);
  assert.equal(s.clockMs, 0);
  assert.equal(s.state, STATES.PLAYING);
  s.pause();
  assert.equal(s.restart(), true);
  assert.equal(s.state, STATES.PLAYING);
  s.finish();
  assert.equal(s.restart(), true);
  assert.equal(s.state, STATES.PLAYING);
  s.openHelp();
  assert.equal(s.restart(), false);
});

test('state change callback receives previous and next state', () => {
  const seen = [];
  const s = createSession((a, b) => seen.push(`${a}>${b}`));
  s.start();
  s.pause();
  s.resume();
  assert.deepEqual(seen, ['START>PLAYING', 'PLAYING>PAUSED', 'PAUSED>PLAYING']);
});

test('sanitizeStats rejects wrong versions and non-objects', () => {
  assert.deepEqual(sanitizeStats(null), defaultStats());
  assert.deepEqual(sanitizeStats('x'), defaultStats());
  assert.deepEqual(sanitizeStats({ v: 99, bestScore: 5 }), defaultStats());
});

test('sanitizeStats clamps and coerces every field', () => {
  const out = sanitizeStats({ v: 1, bestScore: -5, bestStage: 99, bestBricks: 'x', runs: 3.9, muted: 'yes', volume: 7 });
  assert.deepEqual(out, { v: 1, bestScore: 0, bestStage: 3, bestBricks: 0, runs: 3, muted: false, volume: 1 });
});

test('loadStats survives corrupted JSON and throwing storage', () => {
  assert.deepEqual(loadStats({ getItem: () => '{not json' }), defaultStats());
  assert.deepEqual(loadStats({ getItem: () => { throw new Error('SecurityError'); } }), defaultStats());
  assert.deepEqual(loadStats({ getItem: () => null }), defaultStats());
});

test('saveStats round-trips and reports a blocked or full storage', () => {
  const mem = {};
  const ok = { setItem: (k, v) => { mem[k] = v; }, getItem: (k) => mem[k] };
  assert.equal(saveStats(ok, { v: 1, bestScore: 420, bestStage: 2, bestBricks: 31, runs: 1, muted: true, volume: 0.5 }), true);
  assert.ok(STATS_KEY in mem);
  assert.equal(loadStats(ok).bestScore, 420);
  assert.equal(loadStats(ok).muted, true);
  assert.equal(saveStats({ setItem: () => { throw new Error('QuotaExceeded'); } }, defaultStats()), false);
});

test('clock formats as m:ss and a single frame is capped at 50 ms', () => {
  assert.equal(formatClock(65000), '1:05');
  assert.equal(formatClock(0), '0:00');
  assert.equal(core.MAX_DT_MS, 50);
  assert.equal(core.MAX_STAGE, 3);
});

test('default volume keeps the original master gain', () => {
  assert.equal(defaultStats().volume, 1);
});

test('game.js wires pause keys, visibility, blur, hub bridge and teardown', () => {
  const src = fs.readFileSync(path.join(gameDir, 'game.js'), 'utf8');
  for (const needle of ['visibilitychange', "'blur'", 'ARCADEVERSE_TEARDOWN', 'ARCADEVERSE_VOLUME_SYNC', 'ARCADEVERSE_AUDIO_CONFIG', 'AV_INIT_SESSION', 'ARCADEVERSE_GAME_OVER', 'freeze()', 'thaw()', 'suspend()', 'this.ctx.close()', 'cancelAnimationFrame']) {
    assert.ok(src.includes(needle), `missing ${needle}`);
  }
});

test('game folder keeps exactly the four allowed files', () => {
  assert.deepEqual(fs.readdirSync(gameDir).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
});
