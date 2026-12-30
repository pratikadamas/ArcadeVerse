'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '..', '..', 'games', 'bobbin-traverser_Babin123456');
const core = require(path.join(DIR, 'game.js'));

describe('Bobbin Traverser session state machine', () => {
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

describe('Bobbin Traverser clock and timers', () => {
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

describe('Bobbin Traverser particle pool', () => {
  it('never exceeds its fixed size and recycles on expiry or clear', () => {
    const p = core.createParticlePool(8);
    assert.equal(p.burst(0, 0, 20), 8);
    assert.equal(p.activeCount, 8);
    assert.equal(p.burst(0, 0, 4), 0);
    p.update(2);
    assert.equal(p.activeCount, 0);
    assert.equal(p.burst(0, 0, 3), 3);
    p.clear();
    assert.equal(p.activeCount, 0);
  });
});

describe('Bobbin Traverser winding rules (unchanged scoring)', () => {
  it('scores a clean flange reversal and counts the layer', () => {
    const sim = core.createSim();
    sim.guideX = core.RIGHT_X - 20;
    const res = core.reverseSim(sim);
    assert.equal(res.kind, 'clean');
    assert.equal(sim.layers, 1);
    assert.equal(sim.score, 90 + 15);
    assert.equal(sim.dir, -1);
    assert.equal(sim.streak, 1);
  });

  it('penalises an early reversal and resets the streak', () => {
    const sim = core.createSim();
    sim.score = 100;
    sim.streak = 3;
    const res = core.reverseSim(sim);
    assert.equal(res.kind, 'early');
    assert.equal(sim.score, 85);
    assert.equal(sim.streak, 0);
  });

  it('never lets the score go negative on a pile-up', () => {
    const sim = core.createSim();
    sim.guideX = core.RIGHT_X - 11;
    const hit = core.stepSim(sim, 0.05, 95);
    assert.equal(hit, 'pile-right');
    assert.equal(sim.score, 0);
    assert.equal(sim.dir, -1);
  });

  it('advances the coil after four layers and finishes after the tenth coil', () => {
    const sim = core.createSim();
    let last;
    for (let coil = 1; coil <= core.STAGES; coil++) {
      for (let layer = 0; layer < core.LAYERS_PER_COIL; layer++) {
        sim.guideX = sim.dir === 1 ? core.RIGHT_X - 20 : core.LEFT_X + 20;
        last = core.reverseSim(sim);
      }
      assert.equal(last.coilComplete, true);
      assert.equal(last.finished, coil === core.STAGES);
    }
    assert.equal(sim.stage, core.STAGES);
    assert.equal(sim.bestStage, core.STAGES);
    assert.equal(sim.bestStreak, core.STAGES * core.LAYERS_PER_COIL);
  });
});

describe('Bobbin Traverser hub audio bridge', () => {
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

describe('Bobbin Traverser versioned stats storage', () => {
  const memory = (initial) => {
    const data = new Map(initial ? [[core.STORAGE_KEY, initial]] : []);
    return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => { data.set(k, String(v)); }, data };
  };

  it('returns defaults when nothing is stored', () => {
    assert.deepEqual(core.loadStats(() => memory()), core.defaultStats());
  });

  it('round-trips a valid record', () => {
    const store = memory();
    const stats = Object.assign(core.defaultStats(), { bestScore: 1234, bestStreak: 9, bestStage: 4, runsCompleted: 2, muted: true, volume: 0.3 });
    assert.equal(core.saveStats(() => store, stats), true);
    assert.deepEqual(core.loadStats(() => store), stats);
  });

  it('recovers from corrupt JSON, wrong shapes and unknown versions', () => {
    ['{not json', '[]', 'null', '42', JSON.stringify({ v: 99, bestScore: 5 }), JSON.stringify({ bestScore: 5 })].forEach((bad) => {
      assert.deepEqual(core.loadStats(() => memory(bad)), core.defaultStats(), bad);
    });
  });

  it('clamps hostile or out-of-range fields', () => {
    const out = core.sanitizeStats({ v: 1, bestScore: -5, bestStreak: 'x', bestStage: 999, runsCompleted: 1.9, muted: 'true', volume: 7 });
    assert.equal(out.bestScore, 0);
    assert.equal(out.bestStreak, 0);
    assert.equal(out.bestStage, core.STAGES);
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
    sim.score = 500; sim.bestStreak = 7; sim.bestStage = 3;
    const abandoned = core.mergeRun(core.defaultStats(), sim, false);
    assert.equal(abandoned.bestScore, 500);
    assert.equal(abandoned.runsCompleted, 0);
    const done = core.mergeRun(abandoned, sim, true);
    assert.equal(done.runsCompleted, 1);
    sim.score = 100;
    assert.equal(core.mergeRun(done, sim, false).bestScore, 500, 'a lower run never lowers the best');
  });
});

describe('Bobbin Traverser markup and bundle', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(DIR, 'game.js'), 'utf8');
  const css = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');

  it('keeps the four-file bundle', () => {
    assert.deepEqual(fs.readdirSync(DIR).sort(), ['game.js', 'game.json', 'index.html', 'style.css']);
  });

  it('declares modal dialogs with labels and a controls legend', () => {
    assert.match(html, /id="sessionOverlay"[^>]*role="dialog"[^>]*aria-modal="true"/);
    assert.match(html, /id="helpModal"[^>]*role="dialog"[^>]*aria-modal="true"/);
    assert.match(html, /<caption>Controls<\/caption>/);
    ['pauseBtn', 'muteBtn', 'helpBtn', 'resetBtn', 'bestDisplay'].forEach((id) => assert.ok(html.includes(`id="${id}"`), id));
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
