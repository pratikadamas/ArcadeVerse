'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '..', '..', 'games', 'boiler-stoker_babin123456');
const core = require(path.join(DIR, 'game.js'));

describe('Boiler Stoker session state machine', () => {
  it('starts in START and only reaches PLAYING through PLAY', () => {
    const seen = [];
    const s = core.createSession((next, prev, ev) => seen.push([prev, next, ev]));
    assert.equal(s.state, 'START');
    assert.equal(s.send('PAUSE'), false);
    assert.equal(s.send('RESUME'), false);
    assert.equal(s.send('PLAY'), true);
    assert.equal(s.state, 'PLAYING');
    assert.equal(s.isRunning, true);
    assert.deepEqual(seen, [['START', 'PLAYING', 'PLAY']]);
  });

  it('freezes on PAUSE and HELP, and help from a live run returns to PAUSED', () => {
    const s = core.createSession();
    s.send('PLAY');
    assert.equal(s.send('PAUSE'), true);
    assert.equal(s.isRunning, false);
    assert.equal(s.send('RESUME'), true);
    assert.equal(s.send('HELP'), true);
    assert.equal(s.state, 'HELP_MODAL');
    assert.equal(s.isRunning, false);
    assert.equal(s.send('PAUSE'), false);
    assert.equal(s.send('CLOSE'), true);
    assert.equal(s.state, 'PAUSED');
  });

  it('help opened from START or GAME_OVER returns to where it was opened', () => {
    const a = core.createSession();
    a.send('HELP');
    a.send('CLOSE');
    assert.equal(a.state, 'START');
    const b = core.createSession();
    b.send('PLAY');
    b.send('FINISH');
    assert.equal(b.state, 'GAME_OVER');
    b.send('HELP');
    b.send('CLOSE');
    assert.equal(b.state, 'GAME_OVER');
    assert.equal(b.send('RESTART'), true);
    assert.equal(b.state, 'PLAYING');
  });

  it('refuses every event once disposed', () => {
    const s = core.createSession();
    s.send('PLAY');
    s.dispose();
    assert.equal(s.send('PAUSE'), false);
    assert.equal(s.isRunning, false);
  });

  it('every transition target is a declared state', () => {
    Object.values(core.TRANSITIONS).forEach((row) => {
      Object.values(row).forEach((to) => {
        if (to !== null) assert.ok(core.STATES[to], `unknown target ${to}`);
      });
    });
  });
});

describe('Boiler Stoker clock and timers', () => {
  it('returns zero elapsed time on the first tick after reset (no resume jump)', () => {
    const c = core.createClock();
    assert.equal(c.tick(1000), 0);
    assert.ok(c.tick(1016) > 0);
    c.reset();
    assert.equal(c.tick(60000), 0, 'a minute-long pause must not leak into the next frame');
    assert.ok(Math.abs(c.tick(60016) - 0.016) < 1e-9);
  });

  it('caps a single frame so a stalled tab cannot teleport the guide', () => {
    const c = core.createClock();
    c.tick(0);
    assert.equal(c.tick(5000), 0.05);
  });

  it('sim-time timers only fire when ticked and can be cancelled or cleared', () => {
    const t = core.createTimers();
    let fired = 0;
    t.after(1, () => { fired++; });
    const id = t.after(0.5, () => { fired += 10; });
    t.cancel(id);
    t.tick(0.9);
    assert.equal(fired, 0);
    t.tick(0.2);
    assert.equal(fired, 1);
    t.after(5, () => { fired++; });
    assert.equal(t.size, 1);
    t.clear();
    t.tick(10);
    assert.equal(fired, 1);
  });
});

describe('Boiler Stoker smoke pool', () => {
  it('never exceeds its fixed size and recycles on expiry or clear', () => {
    const p = core.createParticlePool(6);
    assert.equal(p.emit(0, 0, 20), 6);
    assert.equal(p.activeCount, 6);
    assert.equal(p.emit(0, 0, 3), 0);
    p.update(5);
    assert.equal(p.activeCount, 0);
    assert.equal(p.emit(0, 0, 2), 2);
    p.clear();
    assert.equal(p.activeCount, 0);
  });
});

describe('Boiler Stoker boiler physics (unchanged rules)', () => {
  it('has ten levels with rising distance and grade', () => {
    assert.equal(core.LEVELS.length, 10);
    assert.equal(core.LEVELS[0].distance, 800);
    assert.equal(core.LEVELS[9].distance, 800 + 9 * 120);
    assert.ok(core.LEVELS[9].grade > core.LEVELS[0].grade);
  });

  it('drains water without the injector and fails below the crown-sheet limit', () => {
    const sim = core.createSim();
    sim.score = 40; sim.streak = 2;
    let outcome = null;
    for (let i = 0; i < 4000 && !outcome; i++) outcome = core.stepSim(sim, 0.05);
    assert.equal(outcome, 'fail');
    assert.equal(sim.failed, true);
    assert.equal(sim.streak, 0);
    assert.equal(sim.score, 40, 'a failed run keeps points already earned');
    assert.equal(core.stepSim(sim, 0.05), null, 'no stepping after failure');
  });

  it('keeps pressure inside 20..220 PSI and water inside 0..100', () => {
    const sim = core.createSim();
    sim.injector = true; sim.coal = 100; sim.damper = 100; sim.cutoff = 0;
    for (let i = 0; i < 2000; i++) core.stepSim(sim, 0.05);
    assert.ok(sim.psi <= 220 && sim.psi >= 20);
    assert.ok(sim.water <= 100 && sim.water >= 0);
  });

  it('reaches the summit, scores it, and builds a streak', () => {
    const sim = core.createSim();
    sim.injector = true; sim.coal = 100; sim.damper = 100; sim.cutoff = 70;
    let outcome = null;
    for (let i = 0; i < 20000 && !outcome; i++) {
      core.shovelCoal(sim);
      outcome = core.stepSim(sim, 0.05);
    }
    assert.equal(outcome, 'summit');
    assert.equal(sim.won, true);
    assert.equal(sim.dist, core.LEVELS[0].distance);
    assert.equal(sim.streak, 1);
    assert.equal(sim.bestStreak, 1);
    assert.equal(sim.score, 100 + 50 + Math.round(sim.water));
  });

  it('reports complete on the last level', () => {
    const sim = core.createSim();
    core.loadLevel(sim, 9);
    assert.equal(sim.bestLevel, 10);
    sim.injector = true; sim.coal = 100; sim.damper = 100; sim.cutoff = 100;
    let outcome = null;
    for (let i = 0; i < 40000 && !outcome; i++) {
      core.shovelCoal(sim);
      outcome = core.stepSim(sim, 0.05);
    }
    assert.equal(outcome, 'complete');
  });

  it('loadLevel resets a run but keeps the player damper and cutoff', () => {
    const sim = core.createSim();
    sim.damper = 33; sim.cutoff = 77; sim.psi = 30; sim.water = 5; sim.injector = true; sim.failed = true;
    core.loadLevel(sim, 3);
    assert.equal(sim.levelIdx, 3);
    assert.equal(sim.psi, 145);
    assert.equal(sim.water, 65);
    assert.equal(sim.injector, false);
    assert.equal(sim.failed, false);
    assert.equal(sim.damper, 33);
    assert.equal(sim.cutoff, 77);
  });

  it('shovelCoal caps at 100', () => {
    const sim = core.createSim();
    for (let i = 0; i < 10; i++) core.shovelCoal(sim);
    assert.equal(sim.coal, 100);
  });
});

describe('Boiler Stoker hub audio bridge', () => {
  it('reads volume sync, audio config, mute change and set-volume messages', () => {
    assert.deepEqual(core.parseHubAudio({ type: 'ARCADEVERSE_VOLUME_SYNC', muted: true, volume: 0.25 }), { muted: true, volume: 0.25 });
    assert.deepEqual(core.parseHubAudio({ type: 'ARCADEVERSE_AUDIO_CONFIG', muted: false, volume: 3 }), { muted: false, volume: 1 });
    assert.deepEqual(core.parseHubAudio({ type: 'AV_MUTE_CHANGE', payload: { muted: true } }), { muted: true });
    assert.deepEqual(core.parseHubAudio({ type: 'ARCADEVERSE_SET_VOLUME', volume: -2 }), { volume: 0 });
  });

  it('ignores unrelated or malformed messages', () => {
    assert.equal(core.parseHubAudio(null), null);
    assert.equal(core.parseHubAudio('x'), null);
    assert.equal(core.parseHubAudio({ type: 'OTHER', muted: true }), null);
    assert.equal(core.parseHubAudio({ type: 'AV_MUTE_CHANGE', payload: 'bad' }), null);
    assert.equal(core.parseHubAudio({ type: 'ARCADEVERSE_VOLUME_SYNC', muted: 'yes', volume: 'loud' }), null);
  });
});

describe('Boiler Stoker versioned stats storage', () => {
  const memory = (initial) => {
    const data = new Map(initial ? [[core.STORAGE_KEY, initial]] : []);
    return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => { data.set(k, String(v)); }, data };
  };

  it('returns defaults when nothing is stored', () => {
    assert.deepEqual(core.loadStats(() => memory()), core.defaultStats());
  });

  it('round-trips a valid record', () => {
    const store = memory();
    const stats = Object.assign(core.defaultStats(), { bestScore: 1234, bestStreak: 9, bestLevel: 4, runsCompleted: 2, muted: true, volume: 0.3 });
    assert.equal(core.saveStats(() => store, stats), true);
    assert.deepEqual(core.loadStats(() => store), stats);
  });

  it('recovers from corrupt JSON, wrong shapes and unknown versions', () => {
    ['{not json', '[]', 'null', '42', JSON.stringify({ v: 99, bestScore: 5 }), JSON.stringify({ bestScore: 5 })].forEach((bad) => {
      assert.deepEqual(core.loadStats(() => memory(bad)), core.defaultStats(), bad);
    });
  });

  it('clamps hostile or out-of-range fields', () => {
    const out = core.sanitizeStats({ v: 1, bestScore: -5, bestStreak: 'x', bestLevel: 999, runsCompleted: 1.9, muted: 'true', volume: 7 });
    assert.equal(out.bestScore, 0);
    assert.equal(out.bestStreak, 0);
    assert.equal(out.bestLevel, core.LEVELS.length);
    assert.equal(out.runsCompleted, 1);
    assert.equal(out.muted, false);
    assert.equal(out.volume, 1);
  });

  it('survives blocked storage (getter throws) and failing writes', () => {
    const blocked = () => { throw new Error('SecurityError'); };
    assert.deepEqual(core.loadStats(blocked), core.defaultStats());
    assert.equal(core.saveStats(blocked, core.defaultStats()), false);
    const full = () => ({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } });
    assert.equal(core.saveStats(full, core.defaultStats()), false);
    assert.equal(core.saveStats(() => null, core.defaultStats()), false);
  });

  it('merges a run into the personal bests and counts completed runs only', () => {
    const sim = core.createSim();
    sim.score = 500; sim.bestStreak = 7; sim.bestLevel = 3;
    const abandoned = core.mergeRun(core.defaultStats(), sim, false);
    assert.equal(abandoned.bestScore, 500);
    assert.equal(abandoned.runsCompleted, 0);
    const done = core.mergeRun(abandoned, sim, true);
    assert.equal(done.runsCompleted, 1);
    sim.score = 100;
    assert.equal(core.mergeRun(done, sim, false).bestScore, 500, 'a lower run never lowers the best');
  });
});

describe('Boiler Stoker markup and bundle', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(DIR, 'game.js'), 'utf8');
  const css = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');

  it('keeps the four-file bundle', () => {
    assert.deepEqual(fs.readdirSync(DIR).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
  });

  it('declares modal dialogs with labels and a controls legend', () => {
    assert.match(html, /id="session-overlay"[^>]*role="dialog"[^>]*aria-modal="true"/);
    assert.match(html, /id="help-modal"[^>]*role="dialog"[^>]*aria-modal="true"/);
    assert.match(html, /<caption>Controls<\/caption>/);
    ['btn-pause', 'btn-mute', 'btn-help', 'btn-reset', 'hud-best', 'hud-score'].forEach((id) => assert.ok(html.includes(`id="${id}"`), id));
  });

  it('wires lifecycle, pause shortcuts and storage safety in game.js', () => {
    ['ARCADEVERSE_TEARDOWN', 'visibilitychange', "'blur'", 'AbortController', 'suspend()', 'ARCADEVERSE_REQUEST_AUDIO_CONFIG'].forEach((needle) => {
      assert.ok(js.includes(needle), needle);
    });
    assert.ok(/lower === 'p'/.test(js) && /key === 'Escape'/.test(js));
  });

  it('honours reduced motion and uses no emoji or external resources', () => {
    assert.ok(css.includes('prefers-reduced-motion'));
    assert.ok(js.includes('prefers-reduced-motion'));
    const all = html + js + css;
    assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all), false);
    assert.equal(/https?:\/\//.test(js + css), false);
    assert.equal(/<script[^>]+src="https?:/.test(html), false);
  });
});
