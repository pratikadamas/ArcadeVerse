const test = require('node:test');
const assert = require('node:assert');
const lab = require('../assets/js/maxwell-boltzmann-gas.js');

const {
  mulberry32, mbPdf, mbCdf, mbBinProbabilities, speedHistogram, totalVariation,
  createGas, step, collidePair, pairTime, candidatePairs,
  kineticEnergy, momentum, temperature, speedsOf, minGap
} = lab;

function radiusFor(n) { return Math.sqrt(0.15 * 1.6 / (Math.PI * n)); }

function twoDisks(p1, v1, p2, v2, m1, m2, r) {
  const g = createGas({ n: 2, width: 10, height: 10, radius: r || 0.5, speed: 0, seed: 1, zeroDrift: false });
  g.x[0] = p1[0]; g.y[0] = p1[1]; g.x[1] = p2[0]; g.y[1] = p2[1];
  g.vx[0] = v1[0]; g.vy[0] = v1[1]; g.vx[1] = v2[0]; g.vy[1] = v2[1];
  g.m[0] = m1 || 1; g.m[1] = m2 || 1;
  return g;
}

test('mulberry32 is deterministic and in [0,1)', () => {
  const a = mulberry32(5), b = mulberry32(5);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.strictEqual(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('Maxwell-Boltzmann theory: pdf integrates to 1 and matches the exact CDF', () => {
  const m = 1.3, kT = 0.7;
  let sum = 0;
  const dv = 1e-4;
  for (let v = dv / 2; v < 12; v += dv) sum += mbPdf(v, m, kT) * dv;
  assert.ok(Math.abs(sum - 1) < 1e-6, 'integral ' + sum);
  // CDF equals the numerical integral of the pdf.
  let acc = 0;
  for (let v = dv / 2; v < 1.7; v += dv) acc += mbPdf(v, m, kT) * dv;
  assert.ok(Math.abs(acc - mbCdf(1.7, m, kT)) < 1e-6);
  // Bin probabilities sum to the CDF at vmax.
  const bins = mbBinProbabilities(40, 3, m, kT);
  assert.ok(Math.abs(bins.reduce((s, x) => s + x, 0) - mbCdf(3, m, kT)) < 1e-12);
  assert.strictEqual(mbPdf(-1, m, kT), 0);
  assert.strictEqual(mbCdf(0, m, kT), 0);
});

test('Maxwell-Boltzmann theory: mode, mean, rms and mean energy in 2D', () => {
  const m = 2, kT = 0.9;
  const dv = 1e-4;
  let mean = 0, m2 = 0, best = 0, bestV = 0;
  for (let v = dv / 2; v < 14; v += dv) {
    const f = mbPdf(v, m, kT);
    mean += v * f * dv; m2 += v * v * f * dv;
    if (f > best) { best = f; bestV = v; }
  }
  assert.ok(Math.abs(bestV - Math.sqrt(kT / m)) < 2e-4, 'mode');
  assert.ok(Math.abs(mean - Math.sqrt(Math.PI * kT / (2 * m))) < 1e-6, 'mean');
  assert.ok(Math.abs(m2 - 2 * kT / m) < 1e-6, '<v^2> = 2kT/m');
  assert.ok(Math.abs(0.5 * m * m2 - kT) < 1e-6, 'mean KE per disk = kT');
  assert.ok(Math.abs(mean / Math.sqrt(m2) - Math.sqrt(Math.PI) / 2) < 1e-6);
});

test('head-on equal masses exchange velocities exactly', () => {
  const g = twoDisks([2, 5], [3, 0], [4, 5], [-1, 0], 1, 1);
  assert.ok(collidePair(g, 0, 1));
  assert.strictEqual(g.vx[0], -1); assert.strictEqual(g.vx[1], 3);
  assert.strictEqual(g.vy[0], 0); assert.strictEqual(g.vy[1], 0);
});

test('oblique collision of equal masses with a stationary target: outgoing velocities are perpendicular', () => {
  // Contact normal at 30 degrees, impactor along +x.
  const th = Math.PI / 6;
  const g = twoDisks([0, 0], [2, 0], [Math.cos(th), Math.sin(th)], [0, 0], 1, 1, 0.5);
  assert.ok(collidePair(g, 0, 1));
  const dot = g.vx[0] * g.vx[1] + g.vy[0] * g.vy[1];
  assert.ok(Math.abs(dot) < 1e-15);
  // Target leaves along the normal with speed v cos(theta); impactor keeps v sin(theta).
  assert.ok(Math.abs(Math.hypot(g.vx[1], g.vy[1]) - 2 * Math.cos(th)) < 1e-14);
  assert.ok(Math.abs(Math.hypot(g.vx[0], g.vy[0]) - 2 * Math.sin(th)) < 1e-14);
});

test('exact kinetic energy and momentum conservation for each of 20000 random collisions (random masses)', () => {
  const rand = mulberry32(42);
  let worstE = 0, worstP = 0, worstL = 0;
  for (let k = 0; k < 20000; k++) {
    const ang = rand() * Math.PI * 2;
    const m1 = 0.2 + rand() * 5, m2 = 0.2 + rand() * 5;
    const g = twoDisks([5, 5], [(rand() - 0.5) * 6, (rand() - 0.5) * 6],
      [5 + Math.cos(ang), 5 + Math.sin(ang)], [(rand() - 0.5) * 6, (rand() - 0.5) * 6], m1, m2, 0.5);
    const e0 = kineticEnergy(g), p0 = momentum(g);
    // Total angular momentum about the origin also stays unchanged (central impulse).
    const L = () => g.m[0] * (g.x[0] * g.vy[0] - g.y[0] * g.vx[0]) + g.m[1] * (g.x[1] * g.vy[1] - g.y[1] * g.vx[1]);
    const l0 = L();
    const did = collidePair(g, 0, 1);
    if (!did) {
      // Not approaching: nothing may change.
      assert.strictEqual(kineticEnergy(g), e0);
      continue;
    }
    const p1 = momentum(g);
    worstE = Math.max(worstE, Math.abs(kineticEnergy(g) - e0) / e0);
    worstP = Math.max(worstP, Math.hypot(p1.x - p0.x, p1.y - p0.y) / Math.max(1e-12, Math.hypot(p0.x, p0.y)));
    worstL = Math.max(worstL, Math.abs(L() - l0) / Math.max(1e-9, Math.abs(l0)));
  }
  assert.ok(worstE < 1e-13, 'energy rel err ' + worstE);
  assert.ok(worstP < 1e-12, 'momentum rel err ' + worstP);
  assert.ok(worstL < 1e-9, 'angular momentum rel err ' + worstL);
});

test('relative speed along the normal reverses (coefficient of restitution 1)', () => {
  const rand = mulberry32(7);
  for (let k = 0; k < 2000; k++) {
    const ang = rand() * Math.PI * 2;
    const g = twoDisks([5, 5], [rand() * 4 - 2, rand() * 4 - 2], [5 + Math.cos(ang), 5 + Math.sin(ang)], [rand() * 4 - 2, rand() * 4 - 2], 1 + rand(), 1 + rand(), 0.5);
    const nx = Math.cos(ang), ny = Math.sin(ang);
    const before = (g.vx[0] - g.vx[1]) * nx + (g.vy[0] - g.vy[1]) * ny;
    if (!collidePair(g, 0, 1)) { assert.ok(before <= 0); continue; }
    const after = (g.vx[0] - g.vx[1]) * nx + (g.vy[0] - g.vy[1]) * ny;
    assert.ok(Math.abs(after + before) < 1e-12);
    assert.ok(after < 0);
  }
});

test('pairTime solves |d + w t| = r1 + r2 analytically', () => {
  // Head-on: gap 3, closing speed 2 -> t = 1.5.
  const g = twoDisks([1, 5], [1, 0], [5, 5], [-1, 0], 1, 1, 0.5); // centres 4 apart, contact at 1 -> gap 3
  assert.ok(Math.abs(pairTime(g, 0, 1) - 1.5) < 1e-14);
  // Receding and parallel give Infinity.
  const h = twoDisks([1, 5], [-1, 0], [5, 5], [1, 0], 1, 1, 0.5);
  assert.strictEqual(pairTime(h, 0, 1), Infinity);
  // Miss: impact parameter 1.2 > R = 1.
  const miss = twoDisks([0, 5], [1, 0], [10, 6.2], [0, 0], 1, 1, 0.5);
  assert.strictEqual(pairTime(miss, 0, 1), Infinity);
  // Grazing known answer: impact parameter 0.6, R = 1 -> approach along x until dx = 0.8.
  const gr = twoDisks([0, 5], [2, 0], [10, 5.6], [0, 0], 1, 1, 0.5);
  assert.ok(Math.abs(pairTime(gr, 0, 1) - (10 - 0.8) / 2) < 1e-12);
  // Advancing exactly pairTime puts the centres exactly R apart.
  const t = pairTime(gr, 0, 1);
  const dx = gr.x[1] - (gr.x[0] + gr.vx[0] * t), dy = gr.y[1] - gr.y[0];
  assert.ok(Math.abs(Math.hypot(dx, dy) - 1) < 1e-12);
});

test('a wall bounce reverses the normal velocity at the analytic time and conserves speed', () => {
  const g = createGas({ n: 1, width: 4, height: 4, radius: 0.25, speed: 0, seed: 1, zeroDrift: false });
  g.x[0] = 1; g.y[0] = 2; g.vx[0] = 2; g.vy[0] = 0.5;
  // Hits x = 4 - 0.25 after (3.75 - 1) / 2 = 1.375 s; at t = 2 it has bounced for 0.625 s.
  step(g, 2);
  assert.ok(Math.abs(g.x[0] - (3.75 - 2 * 0.625)) < 1e-12, 'x ' + g.x[0]);
  assert.strictEqual(g.vx[0], -2);
  assert.strictEqual(g.vy[0], 0.5);
  assert.ok(g.wallHits >= 1);
});

test('step: energy is conserved to round-off and discs never overlap or leave the box', () => {
  const n = 120;
  const g = createGas({ n, radius: radiusFor(n), seed: 11 });
  const e0 = kineticEnergy(g);
  let worstGap = Infinity;
  for (let k = 0; k < 400; k++) {
    step(g, 1 / 60);
    if (k % 20 === 0) worstGap = Math.min(worstGap, minGap(g));
  }
  assert.ok(g.collisions > 3000, 'collisions ' + g.collisions);
  assert.ok(Math.abs(kineticEnergy(g) / e0 - 1) < 1e-11, 'drift ' + (kineticEnergy(g) / e0 - 1));
  assert.ok(worstGap > -1e-9, 'overlap ' + worstGap);
  for (let i = 0; i < n; i++) {
    assert.ok(g.x[i] >= g.rad[i] - 1e-9 && g.x[i] <= g.W - g.rad[i] + 1e-9);
    assert.ok(g.y[i] >= g.rad[i] - 1e-9 && g.y[i] <= g.H - g.rad[i] + 1e-9);
  }
  assert.ok(Math.abs(g.time - 400 / 60) < 1e-9);
});

test('per-collision conservation inside step(): drive events one at a time through a tiny gas', () => {
  // Without walls in play (large box, short time) total momentum is conserved exactly too.
  const g = createGas({ n: 30, width: 40, height: 40, radius: 0.5, speed: 1, seed: 3 });
  // Compact the cluster so collisions happen quickly.
  for (let i = 0; i < g.n; i++) { g.x[i] = 20 + (i % 6 - 2.5) * 1.3; g.y[i] = 20 + (Math.floor(i / 6) - 2) * 1.3; }
  const p0 = momentum(g), e0 = kineticEnergy(g);
  step(g, 3);
  assert.ok(g.collisions > 10);
  assert.strictEqual(g.wallHits, 0);
  const p1 = momentum(g);
  assert.ok(Math.hypot(p1.x - p0.x, p1.y - p0.y) < 1e-12);
  assert.ok(Math.abs(kineticEnergy(g) / e0 - 1) < 1e-12);
});

test('spatial hash never misses a pair that touches within the step', () => {
  const rand = mulberry32(99);
  for (let trial = 0; trial < 40; trial++) {
    const n = 40 + Math.floor(rand() * 60);
    const g = createGas({ n, radius: radiusFor(n) * 0.9, seed: 100 + trial, speed: 0.5 + rand() * 2 });
    const dt = 0.01 + rand() * 0.05;
    const vb = Math.sqrt(2 * kineticEnergy(g) / g.m[0]);
    const pairs = candidatePairs(g, 2 * vb * dt);
    const have = new Set();
    for (let p = 0; p < pairs.length; p += 2) have.add(pairs[p] * 100000 + pairs[p + 1]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const t = pairTime(g, i, j);
        if (t <= dt) assert.ok(have.has(i * 100000 + j), 'missed pair ' + i + ',' + j + ' t=' + t);
      }
    }
  }
});

test('brute-force cross check: the hashed event loop and a no-hash reference give the same trajectory', () => {
  function reference(g, dt) {
    // Same event loop with every pair as a candidate.
    let remaining = dt;
    for (let guard = 0; remaining > 0 && guard < 100000; guard++) {
      let tBest = Infinity, kind = 0, a = -1, b = -1;
      for (let i = 0; i < g.n; i++) for (let j = i + 1; j < g.n; j++) {
        const t = pairTime(g, i, j);
        if (t < tBest) { tBest = t; kind = 1; a = i; b = j; }
      }
      for (let i = 0; i < g.n; i++) { const t = lab.wallTime(g, i); if (t < tBest) { tBest = t; kind = 2; a = i; } }
      if (tBest > remaining) { for (let i = 0; i < g.n; i++) { g.x[i] += g.vx[i] * remaining; g.y[i] += g.vy[i] * remaining; } g.time += remaining; return; }
      for (let i = 0; i < g.n; i++) { g.x[i] += g.vx[i] * tBest; g.y[i] += g.vy[i] * tBest; }
      g.time += tBest; remaining -= tBest;
      if (kind === 1) { collidePair(g, a, b); g.collisions++; }
      else {
        const ri = g.rad[a];
        if ((g.vx[a] > 0 && g.x[a] >= g.W - ri - 1e-12) || (g.vx[a] < 0 && g.x[a] <= ri + 1e-12)) { g.vx[a] = -g.vx[a]; g.x[a] = Math.min(g.W - ri, Math.max(ri, g.x[a])); }
        if ((g.vy[a] > 0 && g.y[a] >= g.H - ri - 1e-12) || (g.vy[a] < 0 && g.y[a] <= ri + 1e-12)) { g.vy[a] = -g.vy[a]; g.y[a] = Math.min(g.H - ri, Math.max(ri, g.y[a])); }
        g.wallHits++;
      }
    }
  }
  const n = 60;
  const A = createGas({ n, radius: radiusFor(n), seed: 21 });
  const B = createGas({ n, radius: radiusFor(n), seed: 21 });
  for (let k = 0; k < 30; k++) { step(A, 0.02); reference(B, 0.02); }
  assert.strictEqual(A.collisions, B.collisions);
  assert.strictEqual(A.wallHits, B.wallHits);
  for (let i = 0; i < n; i++) {
    assert.ok(Math.abs(A.x[i] - B.x[i]) < 1e-12 && Math.abs(A.vx[i] - B.vx[i]) < 1e-12);
  }
});

test('same seed gives the same trajectory, different seed does not', () => {
  const mk = (seed) => { const g = createGas({ n: 50, radius: radiusFor(50), seed }); for (let k = 0; k < 50; k++) step(g, 1 / 60); return g; };
  const a = mk(5), b = mk(5), c = mk(6);
  for (let i = 0; i < 50; i++) { assert.strictEqual(a.x[i], b.x[i]); assert.strictEqual(a.vy[i], b.vy[i]); }
  assert.ok(Math.abs(a.x[0] - c.x[0]) > 1e-6 || Math.abs(a.x[1] - c.x[1]) > 1e-6);
});

test('time reversal: flipping every velocity retraces the path (short run)', () => {
  const n = 25;
  const g = createGas({ n, radius: radiusFor(n), seed: 8 });
  const x0 = Float64Array.from(g.x), y0 = Float64Array.from(g.y);
  for (let k = 0; k < 30; k++) step(g, 1 / 120);
  assert.ok(g.collisions > 0);
  for (let i = 0; i < n; i++) { g.vx[i] = -g.vx[i]; g.vy[i] = -g.vy[i]; }
  for (let k = 0; k < 30; k++) step(g, 1 / 120);
  let worst = 0;
  for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(g.x[i] - x0[i]), Math.abs(g.y[i] - y0[i]));
  assert.ok(worst < 1e-6, 'retrace error ' + worst);
});

test('initial state: equal speeds, zero drift, kT = m v0^2 / 2, no overlaps', () => {
  const n = 200;
  const g = createGas({ n, radius: radiusFor(n), seed: 4, speed: 1.7 });
  const sp = speedsOf(g);
  let ratioDev = 0;
  // Drift removal rescales, so speeds are only approximately equal; the energy is exact.
  assert.ok(Math.abs(temperature(g) - 0.5 * 1.7 * 1.7) < 1e-12);
  const p = momentum(g);
  assert.ok(Math.hypot(p.x, p.y) < 1e-9);
  assert.ok(minGap(g) > 0);
  const exact = createGas({ n, radius: radiusFor(n), seed: 4, speed: 1.7, zeroDrift: false });
  const se = speedsOf(exact);
  for (let i = 0; i < n; i++) ratioDev = Math.max(ratioDev, Math.abs(se[i] - 1.7));
  assert.ok(ratioDev < 1e-12);
  assert.ok(sp.length === n);
});

test('relaxation: all disks at one speed relax into the Maxwell-Boltzmann distribution', () => {
  const n = 200, nb = 25, vmax = 3.2;
  const g = createGas({ n, radius: radiusFor(n), seed: 2397, speed: 1 });
  const kT = temperature(g);
  const theory = mbBinProbabilities(nb, vmax, 1, kT);
  const ke0 = kineticEnergy(g);

  const ratio = () => { const s = speedsOf(g); let a = 0, b = 0; for (const v of s) { a += v; b += v * v; } return (a / n) / Math.sqrt(b / n); };
  const tv0 = totalVariation(speedHistogram(g.vx, g.vy, nb, vmax), theory);
  assert.ok(tv0 > 0.6, 'initial TV ' + tv0);
  assert.ok(ratio() > 0.999, 'initial <v>/rms ' + ratio());

  // Burn in for 12 simulated time units (about 190 collisions per disk), then average snapshots.
  for (let k = 0; k < 480; k++) step(g, 0.025);
  assert.ok(2 * g.collisions / n > 100);
  const acc = new Array(nb).fill(0);
  let snaps = 0, ratioSum = 0;
  for (let k = 0; k < 240; k++) {
    step(g, 0.025);
    if (k % 2 === 0) {
      speedHistogram(g.vx, g.vy, nb, vmax).forEach((v, i) => { acc[i] += v; });
      ratioSum += ratio();
      snaps++;
    }
  }
  const avg = acc.map((v) => v / snaps);
  const tv = totalVariation(avg, theory);
  assert.ok(tv < 0.05, 'relaxed TV ' + tv);
  assert.ok(tv < tv0 / 10);
  const r = ratioSum / snaps;
  assert.ok(Math.abs(r - Math.sqrt(Math.PI) / 2) < 0.02, '<v>/rms ' + r);
  // Energy was conserved throughout.
  assert.ok(Math.abs(kineticEnergy(g) / ke0 - 1) < 1e-10);
  // The theory curve uses the conserved kT: it did not change.
  assert.ok(Math.abs(temperature(g) - kT) < 1e-10);
});

test('relaxation also from a hot/cold start with the same kT target', () => {
  const n = 200, nb = 25, vmax = 3.6;
  const speeds = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 0 : Math.SQRT2));
  const g = createGas({ n, radius: radiusFor(n), seed: 5, speeds });
  const kT = temperature(g);
  assert.ok(Math.abs(kT - 0.5) < 1e-12);
  const theory = mbBinProbabilities(nb, vmax, 1, kT);
  const tv0 = totalVariation(speedHistogram(g.vx, g.vy, nb, vmax), theory);
  for (let k = 0; k < 480; k++) step(g, 0.025);
  const acc = new Array(nb).fill(0);
  let snaps = 0;
  for (let k = 0; k < 240; k++) { step(g, 0.025); if (k % 2 === 0) { speedHistogram(g.vx, g.vy, nb, vmax).forEach((v, i) => { acc[i] += v; }); snaps++; } }
  const tv = totalVariation(acc.map((v) => v / snaps), theory);
  assert.ok(tv < 0.06 && tv < tv0 / 5, 'tv ' + tv + ' from ' + tv0);
});

test('Boltzmann H-function (relative entropy to theory) falls from the monoenergetic start', () => {
  const n = 200, nb = 25, vmax = 3.2;
  const g = createGas({ n, radius: radiusFor(n), seed: 77, speed: 1 });
  const theory = mbBinProbabilities(nb, vmax, 1, temperature(g));
  const kl = () => {
    const h = speedHistogram(g.vx, g.vy, nb, vmax);
    let s = 0;
    for (let i = 0; i < nb; i++) if (h[i] > 0) s += h[i] * Math.log(h[i] / theory[i]);
    return s;
  };
  const early = kl();
  for (let k = 0; k < 120; k++) step(g, 0.025);
  const mid = kl();
  assert.ok(early > 1.5, 'early ' + early);
  assert.ok(mid < early / 4, 'mid ' + mid + ' early ' + early);
});

test('speedHistogram sums to 1 and totalVariation is a metric on simple inputs', () => {
  const h = speedHistogram([1, 0, 3], [0, 2, 4], 5, 6);
  assert.ok(Math.abs(h.reduce((s, x) => s + x, 0) - 1) < 1e-12);
  assert.strictEqual(totalVariation([1, 0], [0, 1]), 1);
  assert.strictEqual(totalVariation([0.5, 0.5], [0.5, 0.5]), 0);
});
