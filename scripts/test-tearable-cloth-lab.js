const test = require('node:test');
const assert = require('node:assert');
const lab = require('../assets/js/tearable-cloth-lab.js');

const {
  mulberry32, segmentsIntersect, heatColor, createCloth, stepCloth, relax, measureStrain,
  tearOverstretched, nearestNode, grabNode, releaseNode, dragNode, cutSegment,
  maxStrain, energy, pieces, finiteState, windAccel, triggerGust, FIXED_DT
} = lab;

const BOUNDS = { x0: 4, y0: 4, x1: 636, y1: 434 };

function makeCloth(extra) {
  return createCloth(Object.assign({
    cols: 30, rows: 20, spacing: 15, originX: 100, originY: 30, pin: 'top', seed: 2399, bounds: BOUNDS
  }, extra || {}));
}

function pinnedSnapshot(c) {
  const out = [];
  for (let i = 0; i < c.count; i++) if (c.invMass[i] === 0) out.push([i, c.x[i], c.y[i]]);
  return out;
}

function findLink(c, a, b) {
  return c.links.find((L) => (L.a === a && L.b === b) || (L.a === b && L.b === a));
}

test('seeded PRNG and cloth construction are deterministic', () => {
  const r1 = mulberry32(7), r2 = mulberry32(7);
  for (let i = 0; i < 100; i++) assert.strictEqual(r1(), r2());
  const a = makeCloth(), b = makeCloth(), c2 = makeCloth({ seed: 5 });
  assert.deepStrictEqual(a.links.map((l) => l.yieldStrain), b.links.map((l) => l.yieldStrain));
  assert.notDeepStrictEqual(a.links.map((l) => l.yieldStrain), c2.links.map((l) => l.yieldStrain));
});

test('link topology: warp, weft and shear counts for a cols x rows grid', () => {
  const c = makeCloth();
  const count = (t) => c.links.filter((l) => l.type === t).length;
  assert.strictEqual(count('warp'), 29 * 20);
  assert.strictEqual(count('weft'), 30 * 19);
  assert.strictEqual(count('shear'), 2 * 29 * 19);
  assert.ok(c.links.every((l) => Math.abs(l.rest - (l.type === 'shear' ? 15 * Math.SQRT2 : 15)) < 1e-9));
  const noShear = makeCloth({ shear: false });
  assert.strictEqual(noShear.links.filter((l) => l.type === 'shear').length, 0);
});

test('anisotropy: yield strain and stiffness ordered warp > weft > shear', () => {
  const c = makeCloth();
  const mean = (t, f) => {
    const ls = c.links.filter((l) => l.type === t);
    return ls.reduce((s, l) => s + l[f], 0) / ls.length;
  };
  assert.ok(mean('warp', 'yieldStrain') > mean('weft', 'yieldStrain'));
  assert.ok(mean('weft', 'yieldStrain') > mean('shear', 'yieldStrain'));
  assert.ok(mean('warp', 'stiffness') > mean('weft', 'stiffness'));
  assert.ok(mean('weft', 'stiffness') > mean('shear', 'stiffness'));
  // jitter stays inside the declared band
  for (const l of c.links) {
    const base = c.material[l.type].yieldStrain;
    assert.ok(l.yieldStrain >= base * 0.919 && l.yieldStrain <= base * 1.081);
  }
});

test('tear threshold: a link tears just above its yield strain and not just below', () => {
  for (const type of ['warp', 'weft', 'shear']) {
    for (const factor of [0.95, 0.999, 1.001, 1.05]) {
      const c = createCloth({ cols: 3, rows: 3, spacing: 10, pin: 'none', seed: 1, material: {
        warp: { stiffness: 0.9, yieldStrain: 0.5 }, weft: { stiffness: 0.9, yieldStrain: 0.4 },
        shear: { stiffness: 0.5, yieldStrain: 0.3 }, jitter: 0
      } });
      const L = c.links.find((l) => l.type === type);
      // stretch exactly this link along its own axis by moving node b
      const dx = c.x[L.b] - c.x[L.a], dy = c.y[L.b] - c.y[L.a];
      const target = L.rest * (1 + L.yieldStrain * factor);
      const k = target / L.rest;
      c.x[L.b] = c.x[L.a] + dx * k;
      c.y[L.b] = c.y[L.a] + dy * k;
      measureStrain(c);
      assert.ok(Math.abs(L.strain - L.yieldStrain * factor) < 1e-9);
      L.broken = false;
      tearOverstretched(c);
      assert.strictEqual(L.broken, factor > 1, type + ' factor ' + factor);
    }
  }
});

test('compression never tears a link', () => {
  const c = makeCloth({ pin: 'none' });
  for (let i = 0; i < c.count; i++) { c.x[i] = 300 + (c.x[i] - 300) * 0.2; c.y[i] = 200 + (c.y[i] - 200) * 0.2; }
  measureStrain(c);
  assert.ok(c.links.every((l) => l.strain < 0));
  assert.strictEqual(tearOverstretched(c), 0);
});

test('tearScale shifts the threshold', () => {
  const c = createCloth({ cols: 2, rows: 2, spacing: 10, pin: 'none', shear: false, tearScale: 0.5, material: {
    warp: { stiffness: 0.9, yieldStrain: 0.5 }, weft: { stiffness: 0.9, yieldStrain: 0.5 },
    shear: { stiffness: 0.5, yieldStrain: 0.5 }, jitter: 0
  } });
  const L = findLink(c, 0, 1);
  c.x[1] = c.x[0] + 10 * 1.3;
  measureStrain(c);
  assert.strictEqual(tearOverstretched(c) >= 1, true);
  assert.ok(L.broken);
  c.tearScale = 2;
  const c2 = createCloth({ cols: 2, rows: 2, spacing: 10, pin: 'none', shear: false, tearScale: 2, material: c.material });
  c2.x[1] = c2.x[0] + 10 * 1.3;
  measureStrain(c2);
  tearOverstretched(c2);
  assert.ok(!findLink(c2, 0, 1).broken);
});

test('pinned nodes are exactly immobile under gravity, wind, gusts, pulls, tearing and bounds', () => {
  const c = makeCloth();
  const before = pinnedSnapshot(c);
  assert.ok(before.length > 5);
  const free = nearestNode(c, 300, 300);
  assert.ok(grabNode(c, free));
  triggerGust(c);
  for (let f = 0; f < 600; f++) {
    dragNode(c, c.x[free] + 6, c.y[free] + 8, 9);
    stepCloth(c, FIXED_DT, 500);
  }
  releaseNode(c);
  for (let f = 0; f < 200; f++) stepCloth(c, FIXED_DT, 500);
  assert.ok(c.tornTotal > 0, 'scenario must include tearing');
  const after = pinnedSnapshot(c);
  assert.deepStrictEqual(after, before);
  assert.ok(c.invMass.every((m) => m === 0 || m === 1));
});

test('pinned nodes cannot be grabbed and keep zero velocity', () => {
  const c = makeCloth();
  assert.strictEqual(grabNode(c, 0), false);
  assert.strictEqual(c.held, -1);
  for (let f = 0; f < 60; f++) stepCloth(c, FIXED_DT, 300);
  assert.strictEqual(c.x[0], c.px[0]);
  assert.strictEqual(c.y[0], c.py[0]);
});

test('hanging cloth settles without tearing and stays inside bounds', () => {
  const c = makeCloth();
  for (let f = 0; f < 600; f++) stepCloth(c, FIXED_DT, 0);
  assert.strictEqual(c.tornTotal, 0);
  assert.ok(maxStrain(c) < 0.1, 'sag strain ' + maxStrain(c));
  for (let i = 0; i < c.count; i++) {
    assert.ok(c.x[i] >= BOUNDS.x0 - 1e-9 && c.x[i] <= BOUNDS.x1 + 1e-9);
    assert.ok(c.y[i] >= BOUNDS.y0 - 1e-9 && c.y[i] <= BOUNDS.y1 + 1e-9);
  }
});

test('constraint convergence: relaxation removes strain from a perturbed pinned cloth', () => {
  const c = makeCloth({ pin: 'corners', gravity: 0, material: {
    warp: { stiffness: 0.95, yieldStrain: 50 }, weft: { stiffness: 0.8, yieldStrain: 50 },
    shear: { stiffness: 0.45, yieldStrain: 50 }, jitter: 0
  } });
  const rnd = mulberry32(42);
  for (let i = 0; i < c.count; i++) {
    if (c.invMass[i] === 0) continue;
    c.x[i] += (rnd() - 0.5) * 8; c.y[i] += (rnd() - 0.5) * 8;
  }
  const rms = () => {
    measureStrain(c);
    let s = 0;
    for (const L of c.links) s += L.strain * L.strain;
    return Math.sqrt(s / c.links.length);
  };
  const start = rms();
  assert.ok(start > 0.05);
  let prev = start;
  for (let round = 0; round < 8; round++) {
    for (let k = 0; k < 25; k++) relax(c);
    const now = rms();
    assert.ok(now <= prev * 1.0001, 'rms strain must not grow, round ' + round);
    prev = now;
  }
  assert.ok(prev < start * 0.02, 'rms strain ' + start + ' -> ' + prev);
  for (let k = 0; k < 1500; k++) relax(c);
  assert.ok(rms() < 1e-3);
});

test('energy bounds: released pre-stretched cloth never gains energy and dissipates', () => {
  const c = makeCloth({ pin: 'topCorners', gravity: 0, damping: 0.99, material: {
    warp: { stiffness: 0.95, yieldStrain: 50 }, weft: { stiffness: 0.8, yieldStrain: 50 },
    shear: { stiffness: 0.45, yieldStrain: 50 }, jitter: 0
  } });
  // pull the bottom row sideways and down, then release
  const rnd = mulberry32(11);
  for (let i = 0; i < c.count; i++) {
    if (c.invMass[i] === 0) continue;
    const r = Math.floor(i / c.cols);
    c.x[i] += (rnd() - 0.5) * 2 + r * 0.6;
    c.y[i] += r * 0.9;
    c.px[i] = c.x[i]; c.py[i] = c.y[i];
  }
  const e0 = energy(c, false).total;
  assert.ok(e0 > 0);
  let peak = e0;
  const samples = [];
  for (let f = 0; f < 900; f++) {
    stepCloth(c, FIXED_DT, 0);
    const e = energy(c, false).total;
    assert.ok(Number.isFinite(e));
    peak = Math.max(peak, e);
    if (f % 100 === 99) samples.push(e);
  }
  assert.ok(peak <= e0 * 1.25, 'peak ' + peak + ' vs start ' + e0);
  assert.ok(samples[samples.length - 1] < e0 * 0.5, 'final ' + samples[samples.length - 1]);
});

test('energy with gravity: total mechanical energy of a falling free cloth stays bounded', () => {
  const c = makeCloth({ pin: 'top', damping: 0.998 });
  const e0 = energy(c, true).total;
  let worst = -Infinity;
  for (let f = 0; f < 240; f++) {
    stepCloth(c, FIXED_DT, 0);
    worst = Math.max(worst, energy(c, true).total);
  }
  // Hanging from the top, the cloth only converts potential into kinetic
  // and elastic energy and sheds it to damping: it cannot exceed the start.
  assert.ok(worst <= e0 + Math.abs(e0) * 0.02 + 1, 'worst ' + worst + ' start ' + e0);
});

test('pulling a node tears links in a cascade and the result is deterministic', () => {
  function pull(scale, frames) {
    const c = makeCloth({ tearScale: scale });
    for (let f = 0; f < 200; f++) stepCloth(c, FIXED_DT, 0);
    const n = nearestNode(c, 320, 200);
    assert.ok(grabNode(c, n));
    let firstTear = -1, pulled = 0;
    for (let f = 0; f < (frames || 300); f++) {
      pulled += dragNode(c, c.x[n], c.y[n] + 6, 6);
      const t = stepCloth(c, FIXED_DT, 0);
      if (t > 0 && firstTear < 0) firstTear = pulled;
    }
    return { torn: c.tornTotal, firstTear, p: pieces(c), ok: finiteState(c) };
  }
  const a = pull(1), b = pull(1);
  assert.deepStrictEqual(a, b);
  assert.ok(a.ok);
  assert.ok(a.torn >= 10, 'cascade of tears: ' + a.torn);
  assert.ok(a.firstTear > 8, 'does not tear before it is loaded: ' + a.firstTear);
  assert.ok(a.p.pieces >= 2 || a.p.loose >= 1, 'cloth separates');
  // a lower threshold tears more
  const weak = pull(0.5);
  assert.ok(weak.torn > a.torn);
  // a gentle pull is survived by the default cloth (6 px) and a strong cloth (30 px)
  assert.strictEqual(pull(6, 5).torn, 0);
  assert.strictEqual(pull(1, 1).torn, 0);
});

test('anisotropic tearing: stretching along the warp survives longer than along the weft', () => {
  function stretchUntilTear(axis) {
    const c = createCloth({ cols: 12, rows: 12, spacing: 14, originX: 100, originY: 60, pin: 'none', seed: 3, gravity: 0, damping: 0.99 });
    const driven = [], fixed = [];
    for (let r = 0; r < c.rows; r++) {
      for (let col = 0; col < c.cols; col++) {
        const i = r * c.cols + col;
        const side = axis === 'x' ? col : r;
        const last = axis === 'x' ? c.cols - 1 : c.rows - 1;
        if (side === 0) fixed.push(i);
        if (side === last) driven.push(i);
      }
    }
    for (const i of fixed.concat(driven)) c.invMass[i] = 0;
    const length = 11 * 14;
    for (let f = 0; f < 4000; f++) {
      for (const i of driven) { if (axis === 'x') c.x[i] += 0.1; else c.y[i] += 0.1; }
      stepCloth(c, FIXED_DT, 0);
      if (c.tornTotal > 0) return ((f + 1) * 0.1) / length;
    }
    return Infinity;
  }
  const alongWarp = stretchUntilTear('x');
  const alongWeft = stretchUntilTear('y');
  assert.ok(Number.isFinite(alongWarp) && Number.isFinite(alongWeft));
  assert.ok(alongWarp > alongWeft * 1.05, 'warp ' + alongWarp + ' weft ' + alongWeft);
});

test('blade: cutting a vertical line breaks exactly the crossed links and splits the cloth', () => {
  const c = makeCloth({ pin: 'none' });
  // x = 100 + 10.5 * 15 lies between column 10 and 11
  const x = 100 + 10.5 * 15;
  const cut = cutSegment(c, x, 0, x, 400);
  // 20 warp links plus 2 shear links in each of 19 row gaps
  assert.strictEqual(cut, 20 + 2 * 19);
  assert.strictEqual(c.tornTotal, cut);
  const p = pieces(c);
  assert.strictEqual(p.pieces, 2);
  assert.strictEqual(cutSegment(c, x, 0, x, 400), 0, 'already cut');
  // a cut that misses the cloth does nothing
  assert.strictEqual(cutSegment(c, 0, 0, 10, 10), 0);
});

test('segment intersection known answers', () => {
  assert.ok(segmentsIntersect(0, 0, 10, 10, 0, 10, 10, 0));
  assert.ok(!segmentsIntersect(0, 0, 4, 4, 0, 10, 10, 0));
  assert.ok(segmentsIntersect(0, 0, 10, 0, 5, 0, 15, 0), 'collinear overlap');
  assert.ok(!segmentsIntersect(0, 0, 4, 0, 5, 0, 15, 0), 'collinear disjoint');
  assert.ok(!segmentsIntersect(0, 0, 10, 0, 0, 1, 10, 1), 'parallel');
  assert.ok(segmentsIntersect(0, 0, 10, 0, 10, 0, 10, 5), 'touching endpoint');
});

test('drag rate limit moves the held node by at most maxStep and holds it kinematic', () => {
  const c = makeCloth();
  const n = nearestNode(c, 300, 200);
  grabNode(c, n);
  assert.strictEqual(c.invMass[n], 0);
  const x0 = c.x[n], y0 = c.y[n];
  const moved = dragNode(c, x0 + 300, y0, 7);
  assert.ok(Math.abs(moved - 7) < 1e-9);
  assert.ok(Math.abs(c.x[n] - (x0 + 7)) < 1e-9);
  for (let f = 0; f < 10; f++) stepCloth(c, FIXED_DT, 0);
  assert.strictEqual(c.x[n], x0 + 7, 'solver does not move the held node');
  releaseNode(c);
  assert.strictEqual(c.invMass[n], 1);
  assert.strictEqual(c.held, -1);
});

test('wind field: zero strength is zero, gusts add force and decay', () => {
  const c = makeCloth();
  assert.deepStrictEqual(windAccel(c, 200, 200, 1, 0), { ax: 0, ay: 0 });
  const calm = windAccel(c, 200, 200, 1, 200);
  triggerGust(c);
  const gust = windAccel(c, 200, 200, 1, 200);
  assert.ok(gust.ax > calm.ax);
  for (let f = 0; f < 300; f++) stepCloth(c, FIXED_DT, 0);
  assert.strictEqual(c.gust.boost, 0);
  for (let i = 0; i < 200; i++) {
    const w = windAccel(c, i * 3, i * 2, i * 0.1, 400);
    assert.ok(Number.isFinite(w.ax) && Number.isFinite(w.ay));
  }
});

test('heat colour ramp: endpoints, monotone red channel and no NaN', () => {
  assert.strictEqual(heatColor(0), 'rgb(37,99,235)');
  assert.strictEqual(heatColor(1), 'rgb(239,68,68)');
  assert.strictEqual(heatColor(-5), heatColor(0));
  assert.strictEqual(heatColor(9), heatColor(1));
  assert.strictEqual(heatColor(NaN), heatColor(0));
  assert.ok(/^rgb\(\d+,\d+,\d+\)$/.test(heatColor(0.37)));
});

test('no NaN or Infinity after seeded random pulls, cuts, wind and bounds abuse', () => {
  for (const seed of [1, 2, 3]) {
    const rnd = mulberry32(seed);
    const c = makeCloth({ seed, pin: ['top', 'corners', 'grid', 'left'][seed % 4] });
    let held = -1;
    for (let f = 0; f < 1200; f++) {
      if (f % 90 === 0) {
        releaseNode(c);
        held = nearestNode(c, 100 + rnd() * 440, 40 + rnd() * 300);
        grabNode(c, held);
      }
      if (c.held >= 0) dragNode(c, rnd() * 640, rnd() * 440, 12);
      if (f % 150 === 0) cutSegment(c, rnd() * 640, rnd() * 440, rnd() * 640, rnd() * 440);
      if (f % 200 === 0) triggerGust(c);
      stepCloth(c, FIXED_DT, rnd() * 700);
      assert.ok(finiteState(c), 'finite positions at frame ' + f);
    }
    for (const L of c.links) assert.ok(Number.isFinite(L.strain));
    const e = energy(c, true);
    assert.ok(Number.isFinite(e.total));
  }
});

test('fragment counting: pieces, detached pieces and loose nodes', () => {
  const c = makeCloth();
  assert.deepStrictEqual(pieces(c), { pieces: 1, detached: 0, loose: 0, total: 1 });
  // cut a horizontal band through the middle: lower half is detached
  const y = 30 + 9.5 * 15;
  cutSegment(c, 0, y, 700, y);
  const p = pieces(c);
  assert.strictEqual(p.pieces, 2);
  assert.strictEqual(p.detached, 1);
  // isolate a single node
  const c2 = makeCloth({ pin: 'none' });
  const n = 5 * c2.cols + 5;
  for (const L of c2.links) if (L.a === n || L.b === n) L.broken = true;
  const q = pieces(c2);
  assert.strictEqual(q.loose, 1);
  assert.strictEqual(q.pieces, 1);
});

test('browser-only code is guarded: module loads under node without a DOM', () => {
  assert.strictEqual(typeof lab.mount, 'function');
  assert.strictEqual(typeof window, 'undefined');
});
