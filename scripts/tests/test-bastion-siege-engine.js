'use strict';
/**
 * Bastion Siege rendering and simulation engine regression tests.
 * Covers DPR scaling math, inverse pointer projection, fixed-timestep
 * accumulator stability, bounded object pools and teardown.
 * Run: node --test scripts/tests/test-bastion-siege-engine.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GAME_DIR = path.resolve(__dirname, '../../games/bastion-siege_babin');
const BS = require(path.join(GAME_DIR, 'game.js'));

function recordingContext() {
  const calls = [];
  const state = {};
  const ctx = new Proxy(state, {
    get(target, prop) {
      if (prop === '__calls') return calls;
      if (prop in target) return target[prop];
      return (...args) => { calls.push([prop, args]); };
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    }
  });
  return ctx;
}

function stubCanvas() {
  const ctx = recordingContext();
  return { width: 1000, height: 560, clientWidth: 1000, clientHeight: 560, getContext: () => ctx, ctx };
}

function makeGame() {
  const canvas = stubCanvas();
  const game = new BS.Game(canvas, {});
  return { game, canvas };
}

function shoot(game) {
  game.ammoType = 'boulder';
  game.dragPos = { x: 40, y: 530 };
  game.fireProjectile();
}

// ---------------------------------------------------------------- DPR math

test('computeDpr clamps to the 1..2 range and survives bad input', () => {
  assert.equal(BS.computeDpr(1), 1);
  assert.equal(BS.computeDpr(1.5), 1.5);
  assert.equal(BS.computeDpr(2), 2);
  assert.equal(BS.computeDpr(3), 2);
  assert.equal(BS.computeDpr(0), 1);
  assert.equal(BS.computeDpr(-4), 1);
  assert.equal(BS.computeDpr(NaN), 1);
  assert.equal(BS.computeDpr(undefined), 1);
  assert.equal(BS.computeDpr(Infinity), 1);
});

test('computeViewport gives integer backing stores for 1x, 2x and 3x screens', () => {
  [1, 2, 3].forEach((raw) => {
    const vp = BS.computeViewport(640, 358.4, BS.WORLD_W, BS.WORLD_H, raw);
    assert.equal(Number.isInteger(vp.backW), true);
    assert.equal(Number.isInteger(vp.backH), true);
    assert.equal(vp.dpr, Math.min(raw, 2));
    assert.equal(vp.backW, Math.round(640 * vp.dpr));
    assert.equal(vp.backH, Math.round(358.4 * vp.dpr));
    assert.ok(Math.abs(vp.matrixScale - vp.dpr * 0.64) < 1e-9);
  });
});

test('computeViewport keeps the aspect ratio and centres the letterbox', () => {
  const wide = BS.computeViewport(1400, 560, BS.WORLD_W, BS.WORLD_H, 1);
  assert.equal(wide.scale, 1);
  assert.equal(wide.offsetX, 200);
  assert.equal(wide.offsetY, 0);

  const tall = BS.computeViewport(500, 600, BS.WORLD_W, BS.WORLD_H, 2);
  assert.equal(tall.scale, 0.5);
  assert.equal(tall.matrixScale, 1);
  assert.equal(tall.offsetX, 0);
  assert.equal(tall.offsetY, Math.round((1200 - 560) / 2));
});

test('computeViewport never returns zero-sized or NaN stores', () => {
  const vp = BS.computeViewport(0, undefined, BS.WORLD_W, BS.WORLD_H, NaN);
  assert.ok(vp.backW >= 1 && vp.backH >= 1);
  assert.ok(Number.isFinite(vp.matrixScale) && vp.matrixScale > 0);
});

// ---------------------------------------------------- inverse projection

test('screenToWorld inverts worldToScreen across DPR and letterbox combinations', () => {
  const sizes = [[1000, 560], [390, 218.4], [1280, 560], [500, 800], [333.3, 777.7]];
  [1, 1.25, 2, 3].forEach((dpr) => {
    sizes.forEach(([w, h]) => {
      const vp = BS.computeViewport(w, h, BS.WORLD_W, BS.WORLD_H, dpr);
      [[0, 0], [140, 450], [999, 559], [500.5, 280.25]].forEach(([wx, wy]) => {
        const s = BS.worldToScreen(vp, wx, wy);
        const back = BS.screenToWorld(vp, s.x, s.y);
        assert.ok(Math.abs(back.x - wx) < 1e-6, 'x ' + wx + ' @' + dpr + ' ' + w);
        assert.ok(Math.abs(back.y - wy) < 1e-6, 'y ' + wy + ' @' + dpr + ' ' + h);
      });
    });
  });
});

test('screenToWorld maps the canvas corners to the world corners when there is no letterbox', () => {
  const vp = BS.computeViewport(500, 280, BS.WORLD_W, BS.WORLD_H, 2);
  const tl = BS.screenToWorld(vp, 0, 0);
  const br = BS.screenToWorld(vp, 500, 280);
  assert.ok(Math.abs(tl.x) < 1e-9 && Math.abs(tl.y) < 1e-9);
  assert.ok(Math.abs(br.x - 1000) < 1e-6 && Math.abs(br.y - 560) < 1e-6);
});

test('pointer in the letterbox bars lands outside the world rectangle', () => {
  const vp = BS.computeViewport(1400, 560, BS.WORLD_W, BS.WORLD_H, 1);
  assert.ok(BS.screenToWorld(vp, 10, 100).x < 0);
  assert.ok(BS.screenToWorld(vp, 1390, 100).x > BS.WORLD_W);
});

// ------------------------------------------------------------ accumulator

test('accumulator runs the same number of steps per second at 60, 120 and 144 Hz', () => {
  [60, 120, 144, 240].forEach((hz) => {
    const clock = { acc: 0 };
    let steps = 0;
    for (let f = 0; f < hz * 2; f++) {
      steps += BS.advanceAccumulator(clock, 1 / hz, BS.FIXED_DT, BS.MAX_FRAME_DT, BS.MAX_STEPS_PER_FRAME).steps;
    }
    assert.ok(Math.abs(steps - 120) <= 1, hz + ' Hz produced ' + steps + ' steps');
  });
});

test('accumulator alpha stays in [0, 1] and the remainder stays below one step', () => {
  const clock = { acc: 0 };
  for (let i = 0; i < 2000; i++) {
    const r = BS.advanceAccumulator(clock, 0.001 + (i % 7) * 0.002, BS.FIXED_DT, BS.MAX_FRAME_DT, BS.MAX_STEPS_PER_FRAME);
    assert.ok(r.alpha >= 0 && r.alpha <= 1);
    assert.ok(clock.acc < BS.FIXED_DT + 1e-9);
  }
});

test('accumulator clamps long frames and avoids the spiral of death', () => {
  const clock = { acc: 0 };
  const r = BS.advanceAccumulator(clock, 5, BS.FIXED_DT, BS.MAX_FRAME_DT, BS.MAX_STEPS_PER_FRAME);
  assert.ok(r.steps <= BS.MAX_STEPS_PER_FRAME);
  assert.ok(r.steps * BS.FIXED_DT <= BS.MAX_FRAME_DT + BS.FIXED_DT);
  const again = BS.advanceAccumulator(clock, 0, BS.FIXED_DT, BS.MAX_FRAME_DT, BS.MAX_STEPS_PER_FRAME);
  assert.ok(again.steps <= 1);
});

test('accumulator ignores negative, NaN and missing frame times', () => {
  const clock = { acc: 0 };
  [-1, NaN, undefined, null, 'x'].forEach((bad) => {
    const r = BS.advanceAccumulator(clock, bad, BS.FIXED_DT, BS.MAX_FRAME_DT, BS.MAX_STEPS_PER_FRAME);
    assert.equal(r.steps, 0);
    assert.equal(r.alpha, 0);
  });
});

test('simulation reaches an identical state after the same number of steps at any refresh rate', () => {
  const results = [60, 120, 144].map((hz) => {
    const { game } = makeGame();
    shoot(game);
    let guard = 0;
    while (game.stepCount < 90 && guard++ < 10000) game.advance(1 / hz);
    assert.equal(game.stepCount, 90);
    const p = game.projectiles[0] || { x: NaN, y: NaN };
    return [p.x, p.y, game.blocks.map((b) => b.hp + ':' + b.x.toFixed(6) + ':' + b.y.toFixed(6)).join('|')];
  });
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(results[2], results[0]);
});

test('wall-clock progress matches across refresh rates (same step count after 1.5 s)', () => {
  const counts = [60, 120, 144].map((hz) => {
    const { game } = makeGame();
    for (let f = 0; f < hz * 1.5; f++) game.advance(1 / hz);
    return game.stepCount;
  });
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, counts.join(','));
});

// ------------------------------------------------------------------ pools

test('ObjectPool is bounded, reuses slots and never hands out a live item twice', () => {
  const pool = new BS.ObjectPool(4, () => ({ v: 0 }));
  const taken = [pool.acquire(), pool.acquire(), pool.acquire(), pool.acquire()];
  assert.equal(new Set(taken).size, 4);
  assert.equal(pool.acquire(), null);
  assert.equal(pool.liveCount(), 4);
  pool.release(taken[2]);
  pool.release(taken[2]);
  assert.equal(pool.liveCount(), 3);
  assert.equal(pool.acquire(), taken[2]);
  pool.releaseAll();
  assert.equal(pool.liveCount(), 0);
  assert.equal(pool.items.length, 4);
});

test('ObjectPool.update releases items when the callback returns false', () => {
  const pool = new BS.ObjectPool(6, () => ({ life: 0 }));
  for (let i = 0; i < 6; i++) pool.acquire().life = i;
  pool.update((it) => it.life >= 3);
  assert.equal(pool.liveCount(), 3);
});

test('TrailRing keeps only the newest points and reads oldest first', () => {
  const ring = new BS.TrailRing(4);
  for (let i = 1; i <= 6; i++) ring.push(i, i * 10);
  assert.equal(ring.count, 4);
  assert.equal(ring.at(0).x, 3);
  assert.equal(ring.at(3).x, 6);
  ring.clear();
  assert.equal(ring.count, 0);
});

test('particle bursts stay inside the pool capacity and never grow the arrays', () => {
  const { game } = makeGame();
  const items = game.particles.items;
  const cap = game.particles.capacity;
  for (let i = 0; i < 200; i++) game.burst(100 + i, 100, 14, '#fff', 200);
  assert.ok(game.particles.liveCount() <= cap);
  assert.equal(game.particles.items, items);
  assert.equal(game.particles.items.length, cap);
});

test('floating text pool is bounded as well', () => {
  const { game } = makeGame();
  for (let i = 0; i < 200; i++) game.floatText(10, 10, '-' + i, '#fff');
  assert.ok(game.texts.liveCount() <= game.texts.capacity);
});

test('particles expire and return to the pool', () => {
  const { game } = makeGame();
  game.burst(100, 100, 14, '#fff', 200);
  assert.ok(game.particles.liveCount() > 0);
  for (let i = 0; i < 120; i++) game.updateFx(BS.FIXED_DT);
  assert.equal(game.particles.liveCount(), 0);
});

test('reduced motion trims particles, disables shake and flash', () => {
  const a = makeGame().game;
  const b = makeGame().game;
  b.reducedMotion = true;
  a.burst(100, 100, 16, '#fff', 200);
  b.burst(100, 100, 16, '#fff', 200);
  assert.ok(b.particles.liveCount() < a.particles.liveCount());
  b.kick(8);
  assert.equal(b.shake, 0);
  a.kick(8);
  assert.ok(a.shake > 0);
});

test('spent projectiles give their trail back to the pool', () => {
  const { game } = makeGame();
  shoot(game);
  assert.equal(game.trails.liveCount(), 1);
  for (let i = 0; i < 1500 && game.projectiles.length; i++) game.step(BS.FIXED_DT);
  assert.equal(game.projectiles.length, 0);
  assert.equal(game.trails.liveCount(), 0);
});

test('cluster split swaps the parent trail for three pooled trails', () => {
  const { game } = makeGame();
  game.ammoType = 'cluster';
  game.dragPos = { x: 40, y: 530 };
  game.fireProjectile();
  game.step(BS.FIXED_DT);
  game.triggerClusterSplit();
  assert.equal(game.projectiles.filter((p) => p.active).length, 3);
  game.step(BS.FIXED_DT);
  assert.equal(game.trails.liveCount(), 3);
});

test('loadLevel resets effects and releases every pooled object', () => {
  const { game } = makeGame();
  shoot(game);
  game.burst(1, 1, 14, '#fff', 100);
  game.floatText(1, 1, 'x', '#fff');
  game.loadLevel(2);
  assert.equal(game.trails.liveCount(), 0);
  assert.equal(game.particles.liveCount(), 0);
  assert.equal(game.texts.liveCount(), 0);
  assert.equal(game.projectiles.length, 0);
});

// -------------------------------------------------------------- rendering

test('draw applies dpr * scale and the letterbox offset as the world matrix and balances save/restore', () => {
  const { game, canvas } = makeGame();
  game.viewport = BS.computeViewport(400, 280, BS.WORLD_W, BS.WORLD_H, 2);
  assert.equal(game.viewport.matrixScale, 0.8);
  canvas.ctx.__calls.length = 0;
  game.draw(0.5);
  const calls = canvas.ctx.__calls;
  const world = calls.filter((c) => c[0] === 'setTransform' && c[1][0] === 0.8);
  assert.ok(world.length >= 1, 'world matrix not applied');
  assert.deepEqual(world[0][1], [0.8, 0, 0, 0.8, 0, 56]);
  assert.deepEqual(calls.find((c) => c[0] === 'setTransform')[1], [1, 0, 0, 1, 0, 0]);
  const saves = calls.filter((c) => c[0] === 'save').length;
  const restores = calls.filter((c) => c[0] === 'restore').length;
  assert.equal(saves, restores);
});

test('interpolated drawing never mutates simulation state', () => {
  const { game } = makeGame();
  shoot(game);
  game.advance(1 / 60);
  const before = JSON.stringify(game.projectiles.map((p) => [p.x, p.y]));
  game.draw(0.25);
  game.draw(0.75);
  assert.equal(JSON.stringify(game.projectiles.map((p) => [p.x, p.y])), before);
});

test('pointerToWorld honours the viewport and the camera offset', () => {
  const { game, canvas } = makeGame();
  canvas.getBoundingClientRect = () => ({ left: 50, top: 20, width: 500, height: 280 });
  game.viewport = BS.computeViewport(500, 280, BS.WORLD_W, BS.WORLD_H, 2);
  game.cameraX = 0;
  const w = game.pointerToWorld(300, 160);
  assert.ok(Math.abs(w.x - 500) < 1e-6 && Math.abs(w.y - 280) < 1e-6);
  game.cameraX = 100;
  assert.ok(Math.abs(game.pointerToWorld(300, 160).x - 600) < 1e-6);
});

test('resize keeps game state while swapping the viewport', () => {
  const { game, canvas } = makeGame();
  shoot(game);
  game.advance(1 / 60);
  const snapshot = JSON.stringify([game.projectiles.map((p) => [p.x, p.y]), game.shotsLeft, game.blocks.map((b) => b.hp)]);
  canvas.clientWidth = 390;
  canvas.clientHeight = 218;
  game.resize();
  assert.equal(canvas.width, 390);
  assert.equal(JSON.stringify([game.projectiles.map((p) => [p.x, p.y]), game.shotsLeft, game.blocks.map((b) => b.hp)]), snapshot);
});

// --------------------------------------------------------------- teardown

test('destroy releases the loop, pools, caches and is idempotent', () => {
  const { game } = makeGame();
  shoot(game);
  game.burst(1, 1, 8, '#fff', 100);
  game.destroy();
  assert.equal(game.destroyed, true);
  assert.equal(game.rafId, 0);
  assert.equal(game.bgCache, null);
  assert.equal(game.particles.liveCount(), 0);
  assert.equal(game.trails.liveCount(), 0);
  assert.doesNotThrow(() => game.destroy());
  assert.doesNotThrow(() => game.draw(0));
  assert.equal(game.resize(), false);
});

test('pause and resume are safe without a browser', () => {
  const { game } = makeGame();
  assert.doesNotThrow(() => game.pause());
  assert.equal(game.paused, true);
});

// ------------------------------------------------------------------ hygiene

test('game folder keeps the four-file bundle and the source stays clean', () => {
  const files = fs.readdirSync(GAME_DIR).sort();
  assert.deepEqual(files, ['game.js', 'game.json', 'index.html', 'style.css']);
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const remote = /https?:\/\/(?!www\.w3\.org)/i;
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(GAME_DIR, f), 'utf8');
    assert.equal(emoji.test(src), false, f + ' contains an emoji');
    if (f !== 'game.json') assert.equal(remote.test(src), false, f + ' references a remote URL');
  });
});

test('lifecycle hooks required by the hub are wired in game.js', () => {
  const src = fs.readFileSync(path.join(GAME_DIR, 'game.js'), 'utf8');
  ['ResizeObserver', 'AV_RESIZE', 'ARCADEVERSE_TEARDOWN', 'ARCADEVERSE_PAUSE', 'ARCADEVERSE_RESUME', 'pagehide', 'prefers-reduced-motion', 'setTransform', 'cancelAnimationFrame']
    .forEach((token) => assert.ok(src.includes(token), token + ' missing'));
  assert.equal(/window\.(top|parent)\.location/.test(src), false);
});
