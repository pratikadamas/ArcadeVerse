const test = require('node:test');
const assert = require('node:assert');
const lab = require('../assets/js/reynolds-steering-lab.js');

const {
  RULES, V, mulberry32, wrapDelta, wrapCoord, SpatialHash, bruteForceNeighbors, createWorld, rebuildHash,
  separationForce, alignmentForce, cohesionForce, seekForce, fleeForce, avoidanceForce, computeForces, step
} = lab;

const DT = 1 / 60;

function emptyWorld(boids, extra) {
  const w = createWorld(Object.assign({ seed: 3, count: 0, obstacles: false, predator: false }, extra || {}));
  w.boids = boids.map((b) => Object.assign({ vx: 0, vy: 0, cooldown: 0 }, b));
  rebuildHash(w);
  return w;
}

function finiteWorld(w) {
  const vals = [];
  for (const b of w.boids) vals.push(b.x, b.y, b.vx, b.vy);
  vals.push(w.predator.x, w.predator.y, w.predator.vx, w.predator.vy);
  return vals.every(Number.isFinite);
}

test('wrapDelta returns the shortest toroidal difference', () => {
  assert.strictEqual(wrapDelta(10, 30, 100), 20);
  assert.strictEqual(wrapDelta(95, 5, 100), 10);
  assert.strictEqual(wrapDelta(5, 95, 100), -10);
  assert.strictEqual(wrapCoord(-1, 100), 99);
  assert.strictEqual(wrapCoord(100, 100), 0);
});

test('mulberry32 is deterministic', () => {
  const a = mulberry32(5), b = mulberry32(5);
  for (let i = 0; i < 20; i++) assert.strictEqual(a(), b());
});

test('spatial hash neighbor queries match brute force across seeds and radii', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rand = mulberry32(seed);
    const w = 640, h = 420;
    const items = [];
    const n = 20 + Math.floor(rand() * 120);
    for (let i = 0; i < n; i++) items.push({ x: rand() * w, y: rand() * h });
    // Force a few boids onto and across the seams.
    items.push({ x: 0, y: 0 }, { x: w - 0.001, y: h - 0.001 }, { x: 0, y: h - 1 });
    for (const radius of [10, 24, 60, 100, 150]) {
      const hash = new SpatialHash(w, h, radius);
      hash.build(items);
      for (let i = 0; i < items.length; i++) {
        const fast = hash.query(items, items[i].x, items[i].y, radius, i);
        const slow = bruteForceNeighbors(items, i, radius, w, h);
        assert.deepStrictEqual(fast, slow, 'seed ' + seed + ' radius ' + radius + ' boid ' + i);
      }
    }
  }
});

test('hash finds neighbors across the world edge', () => {
  const items = [{ x: 2, y: 100 }, { x: 638, y: 100 }, { x: 320, y: 100 }];
  const hash = new SpatialHash(640, 420, 40);
  hash.build(items);
  assert.deepStrictEqual(hash.query(items, 2, 100, 40, 0), [1]);
});

test('hash works on a world smaller than three cells wide', () => {
  const items = [{ x: 10, y: 10 }, { x: 90, y: 90 }, { x: 50, y: 50 }];
  const hash = new SpatialHash(100, 100, 60);
  hash.build(items);
  for (let i = 0; i < items.length; i++) {
    assert.deepStrictEqual(hash.query(items, items[i].x, items[i].y, 60, i), bruteForceNeighbors(items, i, 60, 100, 100));
  }
});

test('separation only reacts inside the separation radius and pushes away', () => {
  const w = emptyWorld([{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 100 + 40, y: 100 }], { separationRadius: 24 });
  const f = separationForce(w, 0, [1, 2]);
  assert.ok(f.x < 0, 'pushed away from the close neighbor on its right');
  assert.ok(Math.abs(f.y) < 1e-9);
  // Only the far neighbor (distance 40 > 24): no separation.
  const g = separationForce(w, 0, [2]);
  assert.deepStrictEqual(g, { x: 0, y: 0 });
});

test('separation boundary: neighbor exactly at the radius is excluded, just inside is included', () => {
  const w = emptyWorld([{ x: 100, y: 100 }, { x: 124, y: 100 }, { x: 123.9, y: 200 }], { separationRadius: 24 });
  assert.deepStrictEqual(separationForce(w, 0, [1]), { x: 0, y: 0 });
  w.boids[1].x = 123.9;
  assert.ok(separationForce(w, 0, [1]).x < 0);
});

test('separation works across the toroidal seam', () => {
  const w = emptyWorld([{ x: 3, y: 100 }, { x: 638, y: 100 }], { separationRadius: 24 });
  const f = separationForce(w, 0, [1]);
  assert.ok(f.x > 0, 'neighbor is on the left through the seam, so push right');
});

test('closer neighbors push harder than farther ones', () => {
  const near = emptyWorld([{ x: 100, y: 100 }, { x: 106, y: 100 }], { separationRadius: 24, maxForce: 1e6 });
  const far = emptyWorld([{ x: 100, y: 100 }, { x: 120, y: 100 }], { separationRadius: 24, maxForce: 1e6 });
  // Boid at rest: the unclamped steer equals desired speed regardless, so compare via two sources.
  const two = emptyWorld([{ x: 100, y: 100 }, { x: 104, y: 100 }, { x: 80, y: 100 }], { separationRadius: 24, maxForce: 1e6 });
  const f = separationForce(two, 0, [1, 2]);
  assert.ok(f.x < 0, 'closer right neighbor dominates the farther left one');
  assert.ok(separationForce(near, 0, [1]).x < 0 && separationForce(far, 0, [1]).x < 0);
});

test('alignment steers velocity toward the neighbor average', () => {
  const w = emptyWorld([{ x: 100, y: 100, vx: 0, vy: 40 }, { x: 110, y: 100, vx: 80, vy: 0 }, { x: 100, y: 110, vx: 80, vy: 0 }]);
  const f = alignmentForce(w, 0, [1, 2]);
  assert.ok(f.x > 0);
  assert.ok(f.y < 0, 'cancels the existing +y velocity');
  assert.deepStrictEqual(alignmentForce(w, 0, []), { x: 0, y: 0 });
});

test('cohesion steers toward the local centre, including across the seam', () => {
  const w = emptyWorld([{ x: 100, y: 100 }, { x: 140, y: 100 }, { x: 140, y: 120 }]);
  const f = cohesionForce(w, 0, [1, 2]);
  assert.ok(f.x > 0 && f.y > 0);
  const s = emptyWorld([{ x: 636, y: 100 }, { x: 4, y: 100 }]);
  assert.ok(cohesionForce(s, 0, [1]).x > 0, 'neighbor is 8 px to the right through the seam');
});

test('seek points toward the target and slows on arrival', () => {
  const w = emptyWorld([{ x: 100, y: 100 }]);
  w.target = { x: 300, y: 100 };
  const far = seekForce(w, 0);
  assert.ok(far.x > 0);
  w.target = { x: 100, y: 100 };
  assert.deepStrictEqual(seekForce(w, 0), { x: 0, y: 0 });
  w.boids[0].vx = 50;
  w.target = { x: 110, y: 100 };
  assert.ok(seekForce(w, 0).x < 0, 'moving fast and close to the target: brakes');
});

test('flee pushes away from the predator only inside the flee radius', () => {
  const w = emptyWorld([{ x: 200, y: 200 }], { predator: true, fleeRadius: 100 });
  w.predator = { x: 160, y: 200, vx: 0, vy: 0, rest: 0 };
  assert.ok(fleeForce(w, 0).x > 0);
  w.predator.x = 50;
  assert.deepStrictEqual(fleeForce(w, 0), { x: 0, y: 0 });
  w.predatorEnabled = false;
  w.predator.x = 190;
  assert.deepStrictEqual(fleeForce(w, 0), { x: 0, y: 0 });
});

test('obstacle avoidance deflects a boid heading at an obstacle', () => {
  const w = emptyWorld([{ x: 100, y: 200, vx: 80, vy: 0 }], { obstacles: false });
  w.obstacles = [{ x: 150, y: 210, r: 20 }];
  const f = avoidanceForce(w, 0);
  assert.ok(f.y < 0, 'obstacle is slightly below the path, so steer up');
  w.obstacles = [{ x: 150, y: 400, r: 20 }];
  assert.deepStrictEqual(avoidanceForce(w, 0), { x: 0, y: 0 });
});

test('every rule force and the total are clamped to maxForce', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const w = createWorld({ seed, count: 80, maxForce: 55, maxSpeed: 120 });
    w.weights.seek = 4;
    w.weights.sep = 4;
    w.target = { x: 10, y: 10 };
    for (let s = 0; s < 40; s++) {
      step(w, DT);
      for (let i = 0; i < w.boids.length; i++) {
        const f = w.forces[i];
        for (const k of RULES) {
          assert.ok(V.len(f.raw[k]) <= w.maxForce + 1e-9, 'raw ' + k);
        }
        assert.ok(V.len(f.total) <= w.maxForce + 1e-9, 'total');
      }
    }
  }
});

test('speed never exceeds maxSpeed (boids and predator)', () => {
  const w = createWorld({ seed: 9, count: 70, maxSpeed: 80 });
  for (let s = 0; s < 300; s++) {
    step(w, DT);
    for (const b of w.boids) assert.ok(Math.hypot(b.vx, b.vy) <= w.maxSpeed + 1e-9);
    assert.ok(Math.hypot(w.predator.vx, w.predator.vy) <= w.maxSpeed * w.predatorSpeedFactor + 1e-9);
  }
});

test('positions wrap toroidally and stay in bounds', () => {
  const w = emptyWorld([{ x: 639, y: 419, vx: 80, vy: 80 }, { x: 1, y: 1, vx: -80, vy: -80 }]);
  w.weights = { sep: 0, ali: 0, coh: 0, seek: 0, flee: 0, avoid: 0 };
  for (let s = 0; s < 120; s++) {
    step(w, DT);
    for (const b of w.boids) {
      assert.ok(b.x >= 0 && b.x < w.width, 'x ' + b.x);
      assert.ok(b.y >= 0 && b.y < w.height, 'y ' + b.y);
    }
  }
  // 80 px/s * 2 s = 160 px of travel; the first boid must have wrapped.
  assert.ok(w.boids[0].x < 639);
});

test('simulation never produces NaN or Infinity, even with degenerate input', () => {
  const stacked = [];
  for (let i = 0; i < 30; i++) stacked.push({ x: 200, y: 200, vx: 0, vy: 0 });
  const w = emptyWorld(stacked, { predator: true, obstacles: true });
  w.predator.x = 200;
  w.predator.y = 200;
  w.weights.seek = 3;
  for (let s = 0; s < 300; s++) {
    step(w, DT);
    assert.ok(finiteWorld(w), 'step ' + s);
  }
  const big = createWorld({ seed: 4, count: 200, maxForce: 400, maxSpeed: 200 });
  for (let s = 0; s < 200; s++) step(big, DT);
  assert.ok(finiteWorld(big));
});

test('same seed gives identical trajectories; different seeds differ', () => {
  const a = createWorld({ seed: 21, count: 50 }), b = createWorld({ seed: 21, count: 50 }), c = createWorld({ seed: 22, count: 50 });
  for (let s = 0; s < 100; s++) { step(a, DT); step(b, DT); step(c, DT); }
  assert.deepStrictEqual(a.boids, b.boids);
  assert.deepStrictEqual(a.predator, b.predator);
  assert.notDeepStrictEqual(a.boids, c.boids);
});

test('computeForces neighbor list equals brute force after many steps', () => {
  const w = createWorld({ seed: 31, count: 90 });
  for (let s = 0; s < 60; s++) step(w, DT);
  rebuildHash(w);
  for (let i = 0; i < w.boids.length; i++) {
    const f = computeForces(w, i);
    assert.deepStrictEqual(f.neighbors, bruteForceNeighbors(w.boids, i, w.neighborRadius, w.width, w.height));
  }
});

test('weights scale each rule and zero removes it from the total', () => {
  const w = createWorld({ seed: 5, count: 40 });
  rebuildHash(w);
  const base = computeForces(w, 0);
  w.weights.sep = 0;
  const off = computeForces(w, 0);
  assert.deepStrictEqual(off.rules.sep, { x: 0, y: 0 });
  assert.deepStrictEqual(off.raw.sep, base.raw.sep);
  const sumNoSep = { x: 0, y: 0 };
  for (const k of RULES) { sumNoSep.x += off.rules[k].x; sumNoSep.y += off.rules[k].y; }
  assert.ok(Math.abs(sumNoSep.x - off.sum.x) < 1e-9 && Math.abs(sumNoSep.y - off.sum.y) < 1e-9);
});

test('predator chases and eventually catches a lone slow boid', () => {
  const w = emptyWorld([{ x: 320, y: 210, vx: 0, vy: 0 }], { predator: true, maxSpeed: 60 });
  w.weights = { sep: 0, ali: 0, coh: 0, seek: 0, flee: 0, avoid: 0 };
  w.predator = { x: 100, y: 210, vx: 0, vy: 0, rest: 0 };
  for (let s = 0; s < 600 && w.catches === 0; s++) step(w, DT);
  assert.ok(w.catches >= 1);
});

test('ASCII only source files', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const rel of ['../assets/js/reynolds-steering-lab.js', '../assets/css/reynolds-steering-lab.css', './test-reynolds-steering-lab.js']) {
    const text = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    // eslint-disable-next-line no-control-regex
    assert.ok(/^[\x00-\x7f]*$/.test(text), rel + ' has non-ASCII characters');
  }
});
