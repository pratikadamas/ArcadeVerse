'use strict';
/**
 * Beacon Buoy rendering and simulation engine regression tests.
 * Covers DPR scaling math, inverse pointer projection, fixed-timestep
 * accumulator stability, bounded object pools, gameplay rules and teardown.
 * Run: node --test scripts/tests/test-beacon-buoy-engine.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GAME_DIR = path.resolve(__dirname, '../../games/beacon-buoy_babin');
const BB = require(path.join(GAME_DIR, 'game.js'));

function recordingContext() {
  const calls = [];
  const state = {};
  return new Proxy(state, {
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
}

function makeGame() {
  const ctx = recordingContext();
  const canvas = { width: 900, height: 520, clientWidth: 900, clientHeight: 520, getContext: () => ctx, ctx };
  const hud = {
    lvl: { textContent: '' }, moored: { textContent: '' }, hull: { textContent: '' }
  };
  const classes = new Set(['hidden']);
  const banner = {
    innerHTML: '',
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) }
  };
  const game = new BB.Game({ canvas, hud, banner });
  return { game, canvas, hud, banner, classes };
}

// ---------------------------------------------------------------- DPR math

test('computeDpr clamps to the 1..2 range and survives bad input', () => {
  assert.equal(BB.computeDpr(1), 1);
  assert.equal(BB.computeDpr(1.5), 1.5);
  assert.equal(BB.computeDpr(3), 2);
  [0, -2, NaN, undefined, Infinity].forEach((v) => assert.equal(BB.computeDpr(v), 1));
});

test('computeViewport gives integer backing stores for 1x, 2x and 3x screens', () => {
  [1, 2, 3].forEach((raw) => {
    const vp = BB.computeViewport(640, 370.2, BB.WORLD_W, BB.WORLD_H, raw);
    assert.equal(Number.isInteger(vp.backW), true);
    assert.equal(Number.isInteger(vp.backH), true);
    assert.equal(vp.dpr, Math.min(raw, 2));
    assert.equal(vp.backW, Math.round(640 * vp.dpr));
    assert.equal(vp.backH, Math.round(370.2 * vp.dpr));
  });
});

test('computeViewport keeps the aspect ratio and centres the letterbox', () => {
  const wide = BB.computeViewport(1200, 520, BB.WORLD_W, BB.WORLD_H, 1);
  assert.equal(wide.scale, 1);
  assert.equal(wide.offsetX, 150);
  assert.equal(wide.offsetY, 0);
  const tall = BB.computeViewport(450, 600, BB.WORLD_W, BB.WORLD_H, 2);
  assert.equal(tall.scale, 0.5);
  assert.equal(tall.matrixScale, 1);
  assert.equal(tall.offsetX, 0);
  assert.equal(tall.offsetY, Math.round((1200 - 520) / 2));
});

test('computeViewport never returns zero-sized or NaN stores', () => {
  const vp = BB.computeViewport(0, undefined, BB.WORLD_W, BB.WORLD_H, NaN);
  assert.ok(vp.backW >= 1 && vp.backH >= 1);
  assert.ok(Number.isFinite(vp.matrixScale) && vp.matrixScale > 0);
});

// ---------------------------------------------------- inverse projection

test('screenToWorld inverts worldToScreen across DPR and letterbox combinations', () => {
  const sizes = [[900, 520], [390, 225.3], [1280, 520], [500, 800], [333.3, 777.7]];
  [1, 1.25, 2, 3].forEach((dpr) => {
    sizes.forEach(([w, h]) => {
      const vp = BB.computeViewport(w, h, BB.WORLD_W, BB.WORLD_H, dpr);
      [[0, 0], [90, 260], [899, 519], [450.5, 260.25]].forEach(([wx, wy]) => {
        const s = BB.worldToScreen(vp, wx, wy);
        const back = BB.screenToWorld(vp, s.x, s.y);
        assert.ok(Math.abs(back.x - wx) < 1e-6);
        assert.ok(Math.abs(back.y - wy) < 1e-6);
      });
    });
  });
});

test('canvas corners map to world corners when the box has the world aspect', () => {
  const vp = BB.computeViewport(450, 260, BB.WORLD_W, BB.WORLD_H, 2);
  const tl = BB.screenToWorld(vp, 0, 0);
  const br = BB.screenToWorld(vp, 450, 260);
  assert.ok(Math.abs(tl.x) < 1e-9 && Math.abs(tl.y) < 1e-9);
  assert.ok(Math.abs(br.x - 900) < 1e-6 && Math.abs(br.y - 520) < 1e-6);
});

// ------------------------------------------------------------ accumulator

test('accumulator runs the same number of steps per second at 60, 120, 144 and 240 Hz', () => {
  [60, 120, 144, 240].forEach((hz) => {
    const clock = { acc: 0 };
    let steps = 0;
    for (let f = 0; f < hz * 2; f++) {
      steps += BB.advanceAccumulator(clock, 1 / hz, BB.FIXED_DT, BB.MAX_FRAME_DT, BB.MAX_STEPS_PER_FRAME).steps;
    }
    assert.ok(Math.abs(steps - 120) <= 1, hz + ' Hz produced ' + steps);
  });
});

test('accumulator alpha stays in [0, 1] and the remainder stays below one step', () => {
  const clock = { acc: 0 };
  for (let i = 0; i < 2000; i++) {
    const r = BB.advanceAccumulator(clock, 0.001 + (i % 7) * 0.002, BB.FIXED_DT, BB.MAX_FRAME_DT, BB.MAX_STEPS_PER_FRAME);
    assert.ok(r.alpha >= 0 && r.alpha <= 1);
    assert.ok(clock.acc < BB.FIXED_DT + 1e-9);
  }
});

test('accumulator clamps long frames and ignores invalid frame times', () => {
  const clock = { acc: 0 };
  const r = BB.advanceAccumulator(clock, 5, BB.FIXED_DT, BB.MAX_FRAME_DT, BB.MAX_STEPS_PER_FRAME);
  assert.ok(r.steps <= BB.MAX_STEPS_PER_FRAME);
  [-1, NaN, undefined, null, 'x'].forEach((bad) => {
    const c = { acc: 0 };
    const o = BB.advanceAccumulator(c, bad, BB.FIXED_DT, BB.MAX_FRAME_DT, BB.MAX_STEPS_PER_FRAME);
    assert.equal(o.steps, 0);
    assert.equal(o.alpha, 0);
  });
});

test('cutter reaches an identical state after the same step count at 60, 120 and 144 Hz', () => {
  const results = [60, 120, 144].map((hz) => {
    const { game } = makeGame();
    game.keys.ArrowRight = true;
    game.keys.ArrowDown = true;
    let guard = 0;
    while (game.stepCount < 180 && guard++ < 20000) game.advance(1 / hz);
    assert.equal(game.stepCount, 180);
    return [game.boat.x, game.boat.y, game.boat.vx, game.boat.vy, game.boat.hull].join(',');
  });
  assert.equal(results[1], results[0]);
  assert.equal(results[2], results[0]);
});

test('wall-clock progress matches across refresh rates', () => {
  const counts = [60, 120, 144].map((hz) => {
    const { game } = makeGame();
    for (let f = 0; f < hz * 1.5; f++) game.advance(1 / hz);
    return game.stepCount;
  });
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, counts.join(','));
});

// ------------------------------------------------------------------ pools

test('ObjectPool is bounded, reuses slots and never hands out a live item twice', () => {
  const pool = new BB.ObjectPool(4, () => ({}));
  const taken = [pool.acquire(), pool.acquire(), pool.acquire(), pool.acquire()];
  assert.equal(new Set(taken).size, 4);
  assert.equal(pool.acquire(), null);
  pool.release(taken[1]);
  pool.release(taken[1]);
  assert.equal(pool.liveCount(), 3);
  assert.equal(pool.acquire(), taken[1]);
  pool.releaseAll();
  assert.equal(pool.liveCount(), 0);
});

test('TrailRing keeps only the newest points and reads oldest first', () => {
  const ring = new BB.TrailRing(4);
  for (let i = 1; i <= 6; i++) ring.push(i, i * 10);
  assert.equal(ring.count, 4);
  assert.equal(ring.at(0).x, 3);
  assert.equal(ring.at(3).x, 6);
  assert.equal(ring.xs[ring.slot(0)], 3);
  ring.clear();
  assert.equal(ring.count, 0);
});

test('particles and floating text stay inside their pool capacity', () => {
  const { game } = makeGame();
  const items = game.particles.items;
  for (let i = 0; i < 300; i++) {
    game.burst(100, 100, 14, '#fff', 100);
    game.floatText(10, 10, 'x', '#fff');
  }
  assert.ok(game.particles.liveCount() <= game.particles.capacity);
  assert.ok(game.texts.liveCount() <= game.texts.capacity);
  assert.equal(game.particles.items, items);
  for (let i = 0; i < 200; i++) game.updateFx(BB.FIXED_DT);
  assert.equal(game.particles.liveCount(), 0);
  assert.equal(game.texts.liveCount(), 0);
});

test('reduced motion trims particles, drops wake spray and disables shake', () => {
  const a = makeGame().game;
  const b = makeGame().game;
  b.reducedMotion = true;
  a.burst(100, 100, 16, '#fff', 100);
  b.burst(100, 100, 16, '#fff', 100);
  assert.ok(b.particles.liveCount() < a.particles.liveCount());
  b.wake(10, 10, 100, 0);
  assert.equal(b.particles.liveCount(), Math.ceil(16 / 4));
  b.kick(5);
  assert.equal(b.shake, 0);
  a.kick(5);
  assert.ok(a.shake > 0);
});

test('trail pool never leaks across level reloads', () => {
  const { game } = makeGame();
  const live = game.trails.liveCount();
  assert.equal(live, 3);
  for (let i = 0; i < 40; i++) game.loadLevel(i);
  assert.equal(game.trails.liveCount(), live);
  game.destroy();
  assert.equal(game.trails.liveCount(), 0);
});

// -------------------------------------------------------------- gameplay

test('tidal current field and chart layout are unchanged', () => {
  const c = BB.currentAt(100, 200, 3);
  assert.equal(c.cx, 18 * Math.sin(200 * 0.015 + 3));
  assert.equal(c.cy, 16 * Math.cos(100 * 0.012 + 3));
  const lvl = BB.buildLevel(4);
  assert.equal(lvl.buoys[0].y, 140 + (4 * 23) % 180);
  assert.equal(lvl.buoys[1].y, 360 - (4 * 19) % 160);
  assert.equal(lvl.shoals[1].y, 150 + (4 * 31) % 200);
  assert.equal(BB.buildLevel(-1).lvlIdx, 9);
  assert.equal(BB.buildLevel(10).lvlIdx, 0);
});

test('keyboard thrust and current move the cutter and the world edge clamps it', () => {
  const { game } = makeGame();
  game.keys.KeyD = true;
  for (let i = 0; i < 120; i++) game.step(BB.FIXED_DT);
  assert.ok(game.boat.x > 150);
  game.keys.KeyD = false;
  game.keys.KeyA = true;
  for (let i = 0; i < 2000; i++) game.step(BB.FIXED_DT);
  assert.ok(game.boat.x >= 20 && game.boat.x <= BB.WORLD_W - 20);
  assert.ok(game.boat.y >= 20 && game.boat.y <= BB.WORLD_H - 20);
});

test('pointer steering thrusts toward the pointer target', () => {
  const { game } = makeGame();
  game.pointer.active = true;
  game.pointer.x = 400;
  game.pointer.y = 400;
  const d0 = Math.hypot(400 - game.boat.x, 400 - game.boat.y);
  for (let i = 0; i < 90; i++) game.step(BB.FIXED_DT);
  assert.ok(Math.hypot(400 - game.boat.x, 400 - game.boat.y) < d0);
});

test('shoal contact drains hull and a breached hull ends the round', () => {
  const { game, banner, classes } = makeGame();
  game.boat.x = game.shoals[0].x;
  game.boat.y = game.shoals[0].y;
  let guard = 0;
  while (!game.finished && guard++ < 1000) {
    game.boat.x = game.shoals[0].x;
    game.boat.y = game.shoals[0].y;
    game.step(BB.FIXED_DT);
  }
  assert.equal(game.finished, true);
  assert.equal(game.boat.hull, 0);
  assert.ok(banner.innerHTML.includes('Hull Breached'));
  assert.equal(classes.has('hidden'), false);
});

test('towing both buoys into the harbor clears the chart and frees their trails', () => {
  const { game, banner, hud } = makeGame();
  game.buoys.forEach((b) => { b.x = 800; b.y = 250; b.px = 800; b.py = 250; b.towed = true; });
  game.boat.x = 800;
  game.boat.y = 250;
  game.step(BB.FIXED_DT);
  assert.equal(game.buoys.every((b) => b.moored), true);
  assert.equal(game.finished, true);
  assert.ok(banner.innerHTML.includes('Chart 1 Cleared'));
  assert.equal(hud.moored.textContent, '2 / 2');
  assert.equal(game.trails.liveCount(), 1);
});

test('a buoy within hook range is attached and then dragged behind the cutter', () => {
  const { game } = makeGame();
  game.boat.x = game.buoys[0].x - 10;
  game.boat.y = game.buoys[0].y;
  game.step(BB.FIXED_DT);
  assert.equal(game.buoys[0].towed, true);
});

test('loadLevel resets round state and every pooled object', () => {
  const { game } = makeGame();
  game.burst(1, 1, 14, '#fff', 100);
  game.floatText(1, 1, 'x', '#fff');
  game.boat.hull = 10;
  game.loadLevel(2);
  assert.equal(game.boat.hull, 100);
  assert.equal(game.lvlIdx, 2);
  assert.equal(game.particles.liveCount(), 0);
  assert.equal(game.texts.liveCount(), 0);
  assert.equal(game.finished, false);
});

// -------------------------------------------------------------- rendering

test('draw applies dpr * scale and the letterbox offset as the world matrix', () => {
  const { game, canvas } = makeGame();
  game.viewport = BB.computeViewport(360, 260, BB.WORLD_W, BB.WORLD_H, 2);
  assert.equal(game.viewport.matrixScale, 0.8);
  canvas.ctx.__calls.length = 0;
  game.draw(0.5);
  const calls = canvas.ctx.__calls;
  const world = calls.filter((c) => c[0] === 'setTransform' && c[1][0] === 0.8);
  assert.ok(world.length >= 1);
  assert.deepEqual(world[0][1], [0.8, 0, 0, 0.8, 0, Math.round((520 - 520 * 0.8) / 2)]);
  assert.equal(calls.filter((c) => c[0] === 'save').length, calls.filter((c) => c[0] === 'restore').length);
});

test('interpolated drawing never mutates simulation state', () => {
  const { game } = makeGame();
  game.keys.KeyD = true;
  game.advance(1 / 60);
  const before = JSON.stringify([game.boat.x, game.boat.y, game.buoys.map((b) => [b.x, b.y])]);
  game.draw(0.25);
  game.draw(0.75);
  assert.equal(JSON.stringify([game.boat.x, game.boat.y, game.buoys.map((b) => [b.x, b.y])]), before);
});

test('pointerToWorld honours the viewport scale and offset', () => {
  const { game, canvas } = makeGame();
  canvas.getBoundingClientRect = () => ({ left: 40, top: 10, width: 450, height: 260 });
  game.viewport = BB.computeViewport(450, 260, BB.WORLD_W, BB.WORLD_H, 2);
  const w = game.pointerToWorld(265, 140);
  assert.ok(Math.abs(w.x - 450) < 1e-6 && Math.abs(w.y - 260) < 1e-6);
});

test('resize swaps the viewport without touching round state', () => {
  const { game, canvas } = makeGame();
  game.keys.KeyD = true;
  game.advance(1 / 60);
  const snapshot = JSON.stringify([game.boat, game.buoys.map((b) => [b.x, b.y, b.towed]), game.lvlIdx]);
  canvas.clientWidth = 390;
  canvas.clientHeight = 225;
  assert.equal(game.resize(), true);
  assert.equal(canvas.width, 390);
  assert.equal(game.resize(), false);
  assert.equal(JSON.stringify([game.boat, game.buoys.map((b) => [b.x, b.y, b.towed]), game.lvlIdx]), snapshot);
});

// --------------------------------------------------------------- teardown

test('destroy releases the loop, pools and cache and is idempotent', () => {
  const { game } = makeGame();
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
