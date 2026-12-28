'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const gameDir = path.join(__dirname, '..', '..', 'games', 'capstan-warp_pratik');
const game = require(path.join(gameDir, 'game.js'));
const { STATES } = game;

function memoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    raw: () => map.get(game.STATS_KEY)
  };
}

test('session starts at START and follows the documented transitions', () => {
  const seen = [];
  const s = game.createSession({ onChange: (to, from) => seen.push(from + '>' + to) });
  assert.strictEqual(s.state, STATES.START);
  assert.strictEqual(s.pause(), false, 'cannot pause before the run starts');
  assert.ok(s.start());
  assert.ok(s.pause());
  assert.strictEqual(s.state, STATES.PAUSED);
  assert.ok(s.openHelp());
  assert.strictEqual(s.state, STATES.HELP_MODAL);
  assert.ok(s.closeHelp());
  assert.strictEqual(s.state, STATES.PAUSED, 'help returns to the state that opened it');
  assert.ok(s.resume());
  assert.ok(s.finish());
  assert.strictEqual(s.state, STATES.GAME_OVER);
  assert.strictEqual(s.pause(), false);
  assert.ok(s.restart());
  assert.strictEqual(s.state, STATES.PLAYING);
  assert.deepStrictEqual(seen.slice(0, 3), ['START>PLAYING', 'PLAYING>PAUSED', 'PAUSED>HELP_MODAL']);
});

test('help opened from START and GAME_OVER returns to the same state', () => {
  const s = game.createSession();
  assert.ok(s.openHelp());
  assert.ok(s.closeHelp());
  assert.strictEqual(s.state, STATES.START);
  s.start();
  s.finish();
  s.openHelp();
  s.closeHelp();
  assert.strictEqual(s.state, STATES.GAME_OVER);
});

test('restart is refused while the help modal is open', () => {
  const s = game.createSession();
  s.start();
  s.openHelp();
  assert.strictEqual(s.restart(), false);
  assert.strictEqual(s.state, STATES.HELP_MODAL);
});

test('clock only advances while PLAYING and does not jump after a long pause', () => {
  const s = game.createSession();
  s.start();
  assert.strictEqual(s.tick(1000), 0, 'first tick after entering PLAYING contributes nothing');
  assert.strictEqual(s.tick(1016), 16);
  assert.strictEqual(s.tick(1032), 16);
  const before = s.elapsedMs;
  s.pause();
  assert.strictEqual(s.tick(5000), 0, 'frozen while paused');
  assert.strictEqual(s.tick(60000), 0);
  assert.strictEqual(s.elapsedMs, before);
  s.resume();
  assert.strictEqual(s.tick(120000), 0, 'resume resets the reference timestamp');
  assert.strictEqual(s.tick(120016), 16);
  assert.strictEqual(s.elapsedMs, before + 16);
});

test('a single stalled frame is clamped', () => {
  const s = game.createSession();
  s.start();
  s.tick(0);
  assert.strictEqual(s.tick(10000), 100);
});

test('help modal also freezes the clock', () => {
  const s = game.createSession();
  s.start();
  s.tick(0);
  s.tick(50);
  s.openHelp();
  assert.strictEqual(s.tick(9000), 0);
  s.closeHelp();
  assert.strictEqual(s.tick(20000), 0);
  assert.strictEqual(s.elapsedMs, 50);
});

test('simulation timers fire only when stepped and can be cleared', () => {
  const t = game.createTimers();
  let fired = 0;
  t.after(100, () => { fired += 1; });
  t.after(500, () => { fired += 10; });
  t.step(60);
  assert.strictEqual(fired, 0);
  t.step(60);
  assert.strictEqual(fired, 1);
  assert.strictEqual(t.size, 1);
  t.clear();
  t.step(1000);
  assert.strictEqual(fired, 1);
  assert.strictEqual(t.size, 0);
});

test('stats default when storage is empty', () => {
  const store = game.createStatsStore(() => memoryStorage());
  assert.deepStrictEqual(store.load(), game.defaultStats());
  assert.strictEqual(store.memoryOnly, false);
});

test('stats round trip with versioning', () => {
  const backing = memoryStorage();
  const a = game.createStatsStore(() => backing);
  a.load();
  assert.strictEqual(a.recordProgress({ score: 480, streak: 7, cleared: 3 }), true);
  a.recordCompletion();
  a.setAudio(true, 0.4);
  assert.strictEqual(JSON.parse(backing.raw()).version, game.STATS_VERSION);
  const b = game.createStatsStore(() => backing);
  const s = b.load();
  assert.strictEqual(s.bestScore, 480);
  assert.strictEqual(s.bestStreak, 7);
  assert.strictEqual(s.bestBerth, 3);
  assert.strictEqual(s.runsCompleted, 1);
  assert.deepStrictEqual(s.audio, { muted: true, volume: 0.4 });
  assert.strictEqual(b.recordProgress({ score: 100, streak: 1, cleared: 1 }), false);
  assert.strictEqual(b.stats.bestScore, 480, 'bests never go down');
});

test('corrupted JSON recovers to defaults', () => {
  const store = game.createStatsStore(() => memoryStorage({ [game.STATS_KEY]: '{not json' }));
  assert.deepStrictEqual(store.load(), game.defaultStats());
  assert.strictEqual(store.recovered, true);
});

test('invalid field types and ranges are sanitised', () => {
  const bad = JSON.stringify({
    version: 1, bestScore: 'lots', bestStreak: -5, bestBerth: 9999, runsCompleted: 2.9,
    audio: { muted: 'yes', volume: 7 }
  });
  const { stats } = game.sanitizeStats(JSON.parse(bad));
  assert.strictEqual(stats.bestScore, 0);
  assert.strictEqual(stats.bestStreak, 0);
  assert.strictEqual(stats.bestBerth, game.BERTHS.length);
  assert.strictEqual(stats.runsCompleted, 2);
  assert.strictEqual(stats.audio.muted, false);
  assert.strictEqual(stats.audio.volume, 1);
  [null, [], 5, 'x', true].forEach((v) => {
    assert.deepStrictEqual(game.sanitizeStats(v).stats, game.defaultStats());
  });
});

test('an old or future schema version is migrated, not trusted blindly', () => {
  const r = game.sanitizeStats({ version: 99, bestScore: 50, extra: 'ignored' });
  assert.strictEqual(r.recovered, true);
  assert.strictEqual(r.stats.version, game.STATS_VERSION);
  assert.strictEqual(r.stats.bestScore, 50);
  assert.strictEqual('extra' in r.stats, false);
});

test('blocked localStorage falls back to memory without throwing', () => {
  const store = game.createStatsStore(() => { throw new Error('SecurityError'); });
  assert.doesNotThrow(() => store.load());
  assert.strictEqual(store.memoryOnly, true);
  assert.doesNotThrow(() => store.recordProgress({ score: 10, streak: 1, cleared: 1 }));
  assert.strictEqual(store.stats.bestScore, 10);
});

test('throwing getItem and setItem (quota) are survived', () => {
  const angry = {
    getItem() { throw new Error('boom'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };
  const store = game.createStatsStore(() => angry);
  assert.doesNotThrow(() => store.load());
  assert.doesNotThrow(() => store.setAudio(true, 0.5));
  assert.strictEqual(store.memoryOnly, true);
  assert.strictEqual(store.stats.audio.muted, true);
});

function fakeAudioCtor(log) {
  return function FakeAudio() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.createGain = () => ({ gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
    this.createOscillator = () => ({ type: '', frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() { log.push('osc'); }, stop() {} });
    this.suspend = () => { this.state = 'suspended'; log.push('suspend'); return Promise.resolve(); };
    this.resume = () => { this.state = 'running'; log.push('resume'); return Promise.resolve(); };
    this.close = () => { this.state = 'closed'; log.push('close'); return Promise.resolve(); };
  };
}

test('audio bus suspends, resumes and closes the context', () => {
  const log = [];
  const bus = game.createAudioBus(fakeAudioCtor(log));
  assert.strictEqual(bus.state, 'none', 'no context before the first sound');
  bus.play('valve');
  assert.strictEqual(bus.state, 'running');
  bus.suspend();
  assert.strictEqual(bus.state, 'suspended');
  bus.resume();
  assert.strictEqual(bus.state, 'running');
  bus.close();
  assert.ok(log.includes('suspend') && log.includes('resume') && log.includes('close'));
  const count = log.length;
  bus.play('valve');
  assert.strictEqual(log.length, count, 'no sound after teardown');
});

test('muted audio makes no oscillators and keeps gain at zero', () => {
  const log = [];
  const bus = game.createAudioBus(fakeAudioCtor(log));
  bus.configure({ muted: true, volume: 0.5 });
  bus.play('clear');
  assert.strictEqual(log.filter((x) => x === 'osc').length, 0);
  assert.strictEqual(bus.gain, 0);
  bus.configure({ muted: false });
  assert.strictEqual(bus.gain, 0.5);
  bus.configure({ volume: 9 });
  assert.strictEqual(bus.volume, 1);
  bus.configure({ volume: NaN });
  assert.strictEqual(bus.volume, 1);
});

test('hub messages map to handlers', () => {
  const calls = [];
  const h = {
    onSession: (t) => calls.push(['session', t]),
    onPause: () => calls.push(['pause']),
    onResume: () => calls.push(['resume']),
    onTeardown: () => calls.push(['teardown']),
    onAudio: (c) => calls.push(['audio', c])
  };
  assert.strictEqual(game.handleHubMessage({ type: 'ARCADEVERSE_PAUSE' }, h), true);
  assert.strictEqual(game.handleHubMessage({ type: 'ARCADEVERSE_ESC_PAUSE' }, h), true);
  assert.strictEqual(game.handleHubMessage({ type: 'ARCADEVERSE_RESUME' }, h), true);
  assert.strictEqual(game.handleHubMessage({ type: 'ARCADEVERSE_TEARDOWN' }, h), true);
  game.handleHubMessage({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: true, volume: 0.3 }, h);
  game.handleHubMessage({ type: 'AV_MUTE_CHANGE', payload: { muted: false, volume: 0.9 } }, h);
  game.handleHubMessage({ type: 'ARCADEVERSE_SET_VOLUME', volume: 0.2 }, h);
  game.handleHubMessage({ type: 'AV_INIT_SESSION', sessionToken: 'abc' }, h);
  assert.deepStrictEqual(calls, [
    ['pause'], ['pause'], ['resume'], ['teardown'],
    ['audio', { muted: true, volume: 0.3 }],
    ['audio', { muted: false, volume: 0.9 }],
    ['audio', { volume: 0.2 }],
    ['session', 'abc']
  ]);
  [null, undefined, 5, 'x', {}, { type: 7 }, { type: 'UNKNOWN' }].forEach((v) => {
    assert.strictEqual(game.handleHubMessage(v, h), false);
  });
  assert.strictEqual(calls.length, 8);
});

test('key map drives the legend and resolves keys to actions', () => {
  assert.strictEqual(game.actionForKey('p'), 'pause');
  assert.strictEqual(game.actionForKey('P'), 'pause');
  assert.strictEqual(game.actionForKey('Escape'), 'pause');
  assert.strictEqual(game.actionForKey('r'), 'restart');
  assert.strictEqual(game.actionForKey('ArrowUp'), 'wrapsUp');
  assert.strictEqual(game.actionForKey('-'), 'wrapsDown');
  assert.strictEqual(game.actionForKey('w'), 'warp');
  assert.strictEqual(game.actionForKey('Tab'), null);
  const seen = new Set();
  game.KEYMAP.forEach((row) => row.keys.forEach((k) => {
    assert.ok(!seen.has(k), 'duplicate key ' + k);
    seen.add(k);
  }));
});

test('game folder keeps the strict four-file bundle and no emoji', () => {
  assert.deepStrictEqual(fs.readdirSync(gameDir).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
  const emoji = /[\uD83C-\uDBFF\uDC00-\uDFFF]|[\u2600-\u27BF]/;
  ['game.js', 'index.html', 'style.css'].forEach((f) => {
    assert.ok(!emoji.test(fs.readFileSync(path.join(gameDir, f), 'utf8')), f + ' contains an emoji');
  });
});

test('hold force follows the Euler-Eytelwein curve and the berth data is intact', () => {
  assert.strictEqual(game.computeHoldForce(2), Math.round(12 * Math.exp(0.22 * 2 * Math.PI * 2)));
  for (let w = 1; w < 5; w++) assert.ok(game.computeHoldForce(w + 1) > game.computeHoldForce(w));
  assert.strictEqual(game.BERTHS.length, 12);
  assert.strictEqual(game.BERTHS[0].load, 35);
  assert.strictEqual(game.BERTHS[11].load, 175);
  game.BERTHS.forEach((b) => {
    assert.ok(game.computeHoldForce(5) >= b.load, b.name + ' stays solvable with five wraps');
  });
});
