const test = require('node:test');
const assert = require('node:assert');
const V = require('../assets/js/void-cluster-bluenoise.js');

const SIZES = [8, 16, 32];
const SEEDS = [1, 7, 2394];

test('rank matrix is exactly a permutation of 0..N^2-1', () => {
  for (const n of SIZES) {
    for (const seed of SEEDS) {
      const g = V.generateVoidCluster(n, seed);
      assert.strictEqual(g.rank.length, n * n);
      const sorted = Array.from(g.rank).sort((a, b) => a - b);
      for (let i = 0; i < sorted.length; i++) assert.strictEqual(sorted[i], i, 'n=' + n + ' seed=' + seed);
      assert.ok(V.isPermutation(g.rank));
    }
  }
});

test('generation is deterministic per seed and differs across seeds', () => {
  for (const n of SIZES) {
    const a = V.generateVoidCluster(n, 5);
    const b = V.generateVoidCluster(n, 5);
    const c = V.generateVoidCluster(n, 6);
    assert.deepStrictEqual(Array.from(a.rank), Array.from(b.rank));
    assert.notDeepStrictEqual(Array.from(a.rank), Array.from(c.rank));
  }
});

test('threshold map is normalised and monotone in rank', () => {
  const g = V.generateVoidCluster(16, 3);
  for (let i = 0; i < g.rank.length; i++) {
    assert.ok(g.threshold[i] > 0 && g.threshold[i] < 1);
    assert.ok(Math.abs(g.threshold[i] - (g.rank[i] + 0.5) / 256) < 1e-6);
  }
});

test('pattern at every level has exactly level pixels on (uniform density)', () => {
  for (const n of [8, 16]) {
    const g = V.generateVoidCluster(n, 11);
    const total = n * n;
    for (let t = 0; t <= total; t++) {
      const p = V.thresholdPattern(g.rank, t);
      let ones = 0;
      for (let i = 0; i < total; i++) ones += p[i];
      assert.strictEqual(ones, t);
    }
  }
  assert.strictEqual(V.levelFromGrey(0, 1024), 0);
  assert.strictEqual(V.levelFromGrey(255, 1024), 1024);
});

test('energy field is toroidally symmetric', () => {
  const n = 16;
  const g = V.generateVoidCluster(n, 9);
  const pat = V.thresholdPattern(g.rank, 40);
  const e = V.energyField(pat, n);
  // Cyclic shift of the pattern shifts the energy by the same amount.
  const sx = 5;
  const sy = 11;
  const shifted = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) shifted[((y + sy) % n) * n + ((x + sx) % n)] = pat[y * n + x];
  }
  const e2 = V.energyField(shifted, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const a = e[y * n + x];
      const b = e2[((y + sy) % n) * n + ((x + sx) % n)];
      assert.ok(Math.abs(a - b) < 1e-9);
    }
  }
  // A single point has the same energy at opposite wrapped offsets.
  const one = new Uint8Array(n * n);
  one[0] = 1;
  const f = V.energyField(one, n);
  assert.ok(Math.abs(f[1] - f[n - 1]) < 1e-12);
  assert.ok(Math.abs(f[n] - f[(n - 1) * n]) < 1e-12);
  assert.ok(Math.abs(f[0] - 1) < 1e-12);
});

test('kernel offsets cover the torus without double counting', () => {
  for (const n of [4, 8, 16]) {
    const k = V.gaussianKernel(n, 1.5);
    const seen = new Set();
    for (let i = 0; i < k.value.length; i++) {
      const key = k.dy[i] * n + k.dx[i];
      assert.ok(!seen.has(key));
      seen.add(key);
    }
    const one = new Uint8Array(n * n);
    one[0] = 1;
    const f = V.energyField(one, n, 1.5);
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i];
    assert.ok(Math.abs(sum - k.total) < 1e-9);
  }
});

test('bayer matrix is a permutation and white noise matrix is a permutation', () => {
  for (const n of [2, 4, 8, 16, 32]) assert.ok(V.isPermutation(V.bayerMatrix(n)));
  for (const n of [8, 16, 32]) assert.ok(V.isPermutation(V.whiteNoiseMatrix(n, 3)));
  assert.deepStrictEqual(Array.from(V.bayerMatrix(2)), [0, 2, 3, 1]);
  assert.throws(() => V.bayerMatrix(6), RangeError);
});

test('invalid sizes are rejected', () => {
  assert.throws(() => V.generateVoidCluster(1, 1), RangeError);
  assert.throws(() => V.generateVoidCluster(65, 1), RangeError);
  assert.throws(() => V.generateVoidCluster(8.5, 1), RangeError);
});

test('fft2d of an impulse is flat and of a constant is a single bin', () => {
  const n = 8;
  const re = new Float64Array(n * n);
  const im = new Float64Array(n * n);
  re[0] = 1;
  V.fft2d(re, im, n);
  for (let i = 0; i < n * n; i++) {
    assert.ok(Math.abs(re[i] - 1) < 1e-9 && Math.abs(im[i]) < 1e-9);
  }
  const c = new Float64Array(n * n).fill(2);
  const ci = new Float64Array(n * n);
  V.fft2d(c, ci, n);
  assert.ok(Math.abs(c[0] - 2 * n * n) < 1e-9);
  for (let i = 1; i < n * n; i++) assert.ok(Math.abs(c[i]) < 1e-9);
});

test('blue-noise sanity: larger neighbour distances than white noise at 10-20% density', () => {
  const n = 32;
  const total = n * n;
  const seeds = [1, 2, 3, 4, 5];
  for (const frac of [0.1, 0.15, 0.2]) {
    const t = Math.round(total * frac);
    let blueMin = 0;
    let whiteMin = 0;
    let blueMean = 0;
    let whiteMean = 0;
    for (const s of seeds) {
      const bp = V.thresholdPattern(V.generateVoidCluster(n, s).rank, t);
      const wp = V.thresholdPattern(V.whiteNoiseMatrix(n, s), t);
      blueMin += V.minToroidalDistance(bp, n);
      whiteMin += V.minToroidalDistance(wp, n);
      blueMean += V.meanNearestDistance(bp, n);
      whiteMean += V.meanNearestDistance(wp, n);
    }
    const k = seeds.length;
    assert.ok(blueMin / k >= whiteMin / k, 'min: blue ' + blueMin / k + ' white ' + whiteMin / k + ' at ' + frac);
    assert.ok(blueMean / k > whiteMean / k + 0.3, 'mean: blue ' + blueMean / k + ' white ' + whiteMean / k + ' at ' + frac);
    if (frac === 0.1) assert.ok(blueMin / k > whiteMin / k, 'strict min distance gain at 10%');
  }
});

test('radial spectrum shows low-frequency suppression for blue noise', () => {
  const n = 32;
  const t = Math.round(n * n * 0.15);
  const blue = V.blueNoiseStats(V.generateVoidCluster(n, 4).rank, n, t);
  const white = V.blueNoiseStats(V.whiteNoiseMatrix(n, 4), n, t);
  assert.ok(blue.lowFreqRatio < 0.4, 'blue low ' + blue.lowFreqRatio);
  assert.ok(white.lowFreqRatio > 0.5, 'white low ' + white.lowFreqRatio);
  assert.ok(blue.lowFreqRatio < white.lowFreqRatio / 2);
  assert.ok(Math.abs(blue.density - 0.15) < 0.01);
});

test('32 x 32 generation is fast and 64 x 64 completes', () => {
  const s = Date.now();
  V.generateVoidCluster(32, 1);
  assert.ok(Date.now() - s < 2000, 'took ' + (Date.now() - s) + ' ms');
  const g = V.generateVoidCluster(64, 1);
  assert.ok(V.isPermutation(g.rank));
});
