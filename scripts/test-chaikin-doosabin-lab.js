const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('../assets/js/chaikin-doosabin-lab.js');

const {
  chaikinStep, chaikinLevels, chaikinCount, bsplineLimit, convexHull, insideHull, maxDistanceToPolyline,
  validateMesh, meshStats, dooSabinCounts, doosabinStep, doosabinLevels, meshEdges, MESH_PRESETS, cloneMesh,
  rotatePoint, unrotatePoint
} = lab;

// Deterministic generator so the tests never depend on Math.random.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPoints(n, seed) {
  const r = rng(seed);
  return Array.from({ length: n }, () => [r() * 700, r() * 400]);
}

// Independent reference hull: gift wrapping (Jarvis march), unlike the lab's monotone chain.
function referenceHull(points) {
  const pts = [];
  for (const p of points) if (!pts.some((q) => q[0] === p[0] && q[1] === p[1])) pts.push(p);
  if (pts.length < 3) return pts;
  let start = pts[0];
  for (const p of pts) if (p[0] < start[0] || (p[0] === start[0] && p[1] < start[1])) start = p;
  const hull = [];
  let cur = start;
  do {
    hull.push(cur);
    let next = pts[0] === cur ? pts[1] : pts[0];
    for (const p of pts) {
      if (p === cur) continue;
      const c = (next[0] - cur[0]) * (p[1] - cur[1]) - (next[1] - cur[1]) * (p[0] - cur[0]);
      const far = Math.hypot(p[0] - cur[0], p[1] - cur[1]) > Math.hypot(next[0] - cur[0], next[1] - cur[1]);
      if (c < 0 || (c === 0 && far)) next = p;
    }
    cur = next;
  } while (cur !== start && hull.length <= pts.length);
  return hull;
}

// Containment as a convex combination test: p is inside iff it is left of (or on) every hull edge.
function insideReference(hull, p) {
  if (hull.length < 3) return true;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (c < -1e-6) return false;
  }
  return true;
}

test('ASCII only source files', () => {
  const files = [
    '../assets/js/chaikin-doosabin-lab.js',
    '../assets/css/chaikin-doosabin-lab.css',
    './test-chaikin-doosabin-lab.js'
  ];
  for (const f of files) {
    const text = fs.readFileSync(path.join(__dirname, f), 'utf8');
    for (let i = 0; i < text.length; i++) assert.ok(text.charCodeAt(i) < 128, f + ' has a non-ASCII char at ' + i);
  }
});

test('closed Chaikin vertex count is 2^k * N for every k and N', () => {
  for (let n = 1; n <= 9; n++) {
    const pts = randomPoints(n, 100 + n);
    const levels = chaikinLevels(pts, true, 6, 0.25);
    levels.forEach((lv, k) => {
      assert.strictEqual(lv.length, Math.pow(2, k) * n, 'n=' + n + ' k=' + k);
      assert.strictEqual(chaikinCount(n, true, k), lv.length);
    });
  }
});

test('open Chaikin vertex count is 2^k * (N - 2) + 2', () => {
  for (let n = 2; n <= 9; n++) {
    const levels = chaikinLevels(randomPoints(n, 200 + n), false, 6, 0.25);
    levels.forEach((lv, k) => {
      assert.strictEqual(lv.length, Math.pow(2, k) * (n - 2) + 2, 'n=' + n + ' k=' + k);
      assert.strictEqual(chaikinCount(n, false, k), lv.length);
    });
  }
  assert.strictEqual(chaikinCount(1, false, 5), 1);
  assert.strictEqual(chaikinCount(0, true, 5), 0);
});

test('one closed step cuts each edge at 1/4 and 3/4', () => {
  const out = chaikinStep([[0, 0], [4, 0], [4, 4]], true, 0.25);
  assert.deepStrictEqual(out.slice(0, 4), [[1, 0], [3, 0], [4, 1], [4, 3]]);
  assert.strictEqual(out.length, 6);
  assert.deepStrictEqual(out[4], [3, 3]);
  assert.deepStrictEqual(out[5], [1, 1]);
});

test('open Chaikin keeps both end points pinned', () => {
  const pts = [[0, 0], [10, 10], [20, 0]];
  const out = chaikinStep(pts, false, 0.25);
  assert.deepStrictEqual(out[0], [0, 0]);
  assert.deepStrictEqual(out[out.length - 1], [20, 0]);
  const levels = chaikinLevels(pts, false, 5, 0.25);
  for (const lv of levels) {
    assert.deepStrictEqual(lv[0], [0, 0]);
    assert.deepStrictEqual(lv[lv.length - 1], [20, 0]);
  }
});

test('every refined vertex lies in the convex hull of the control points', () => {
  for (const closed of [true, false]) {
    for (const ratio of [0.1, 0.25, 0.4, 0.5]) {
      for (let n = 3; n <= 12; n += 3) {
        const pts = randomPoints(n, 7 * n + Math.round(ratio * 100));
        const hull = referenceHull(pts);
        chaikinLevels(pts, closed, 5, ratio).forEach((lv, k) => {
          for (const p of lv) {
            assert.ok(insideReference(hull, p), 'closed=' + closed + ' ratio=' + ratio + ' n=' + n + ' k=' + k);
          }
        });
      }
    }
  }
});

test('lab hull agrees with the independent gift-wrapping hull', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const pts = randomPoints(5 + seed, seed);
    const a = convexHull(pts);
    const b = referenceHull(pts);
    assert.strictEqual(a.length, b.length);
    const key = (p) => p[0].toFixed(9) + ',' + p[1].toFixed(9);
    assert.deepStrictEqual(a.map(key).sort(), b.map(key).sort());
    for (const p of chaikinStep(pts, true, 0.25)) assert.ok(insideHull(a, p, 1e-7));
    assert.ok(!insideHull(a, [-50, -50], 1e-7));
  }
});

test('chaikin is deterministic and does not mutate its input', () => {
  const pts = randomPoints(6, 42);
  const copy = JSON.stringify(pts);
  const a = chaikinLevels(pts, true, 4, 0.3);
  const b = chaikinLevels(pts, true, 4, 0.3);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(pts), copy);
});

test('degenerate inputs: empty, one point, two points, duplicates', () => {
  assert.deepStrictEqual(chaikinStep([], true, 0.25), []);
  assert.deepStrictEqual(chaikinStep([], false, 0.25), []);
  assert.deepStrictEqual(chaikinStep([[3, 4]], false, 0.25), [[3, 4]]);
  const one = chaikinLevels([[3, 4]], true, 3, 0.25);
  assert.strictEqual(one[3].length, 8);
  assert.ok(one[3].every((p) => p[0] === 3 && p[1] === 4));

  const two = chaikinLevels([[0, 0], [8, 0]], false, 4, 0.25);
  two.forEach((lv) => {
    assert.strictEqual(lv.length, 2);
    assert.deepStrictEqual(lv, [[0, 0], [8, 0]]);
  });
  const twoClosed = chaikinLevels([[0, 0], [8, 0]], true, 3, 0.25);
  assert.strictEqual(twoClosed[3].length, 16);
  assert.ok(twoClosed[3].every((p) => p[1] === 0 && p[0] >= 0 && p[0] <= 8));

  const dup = [[5, 5], [5, 5], [5, 5], [5, 5]];
  const dl = chaikinLevels(dup, true, 3, 0.25);
  assert.strictEqual(dl[3].length, 32);
  assert.ok(dl[3].every((p) => p[0] === 5 && p[1] === 5));

  const partial = chaikinLevels([[0, 0], [0, 0], [10, 0], [10, 10]], true, 3, 0.25);
  assert.strictEqual(partial[3].length, 32);
  assert.ok(partial[3].every((p) => p.every(Number.isFinite)));
});

test('ratio bounds: (0, 0.5] accepted, everything else rejected', () => {
  const pts = [[0, 0], [10, 0], [10, 10]];
  for (const r of [0.0001, 0.1, 0.25, 0.5]) assert.doesNotThrow(() => chaikinStep(pts, true, r));
  for (const r of [0, -0.1, 0.5001, 1, NaN, Infinity, '0.25', null]) {
    assert.throws(() => chaikinStep(pts, true, r), RangeError, 'ratio ' + String(r));
  }
  // ratio 0.5 collapses every edge to its midpoint, both cut points coincide
  const mid = chaikinStep(pts, true, 0.5);
  assert.deepStrictEqual(mid.slice(0, 2), [[5, 0], [5, 0]]);
  assert.throws(() => chaikinLevels(pts, true, -1, 0.25), RangeError);
  assert.throws(() => chaikinLevels(pts, true, 1.5, 0.25), RangeError);
  assert.throws(() => chaikinStep([[1, 'x']], true, 0.25), TypeError);
  assert.throws(() => chaikinStep('nope', true, 0.25), TypeError);
});

test('Chaikin at 1/4 converges onto the quadratic B-spline limit curve', () => {
  const pts = [[100, 100], [400, 80], [600, 300], [350, 380], [120, 300]];
  const limit = bsplineLimit(pts, true, 256);
  assert.strictEqual(limit.length, 256 * pts.length);
  let previous = Infinity;
  for (let k = 1; k <= 6; k++) {
    const d = maxDistanceToPolyline(chaikinLevels(pts, true, k, 0.25)[k], limit);
    assert.ok(d < previous / 3, 'error should shrink about 4x per step, k=' + k + ' distance ' + d);
    previous = d;
  }
  assert.ok(previous < 0.02, 'final distance ' + previous);
  // unpinned open curves converge to the end-doubled spline, which starts and ends on the data
  const open = [[0, 0], [100, 200], [200, 0], [300, 200]];
  const ol = bsplineLimit(open, false, 256);
  assert.deepStrictEqual(ol[0], [0, 0]);
  assert.deepStrictEqual(ol[ol.length - 1], [300, 200]);
  const refined = chaikinLevels(open, false, 6, 0.25, false)[6];
  assert.ok(maxDistanceToPolyline(refined, ol) < 0.05);
});

test('shrinking: closed iterations never leave the control polygon bounding box', () => {
  const pts = [[10, 10], [200, 20], [210, 150], [20, 140]];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  for (const p of chaikinLevels(pts, true, 6, 0.25)[6]) {
    assert.ok(p[0] >= Math.min(...xs) && p[0] <= Math.max(...xs));
    assert.ok(p[1] >= Math.min(...ys) && p[1] <= Math.max(...ys));
  }
});

// ------------------------------------------------------------ Doo-Sabin

test('preset meshes are closed oriented surfaces with Euler characteristic 2', () => {
  for (const key of Object.keys(MESH_PRESETS)) {
    const s = meshStats(MESH_PRESETS[key]);
    assert.strictEqual(s.euler, 2, key);
  }
  assert.deepStrictEqual(meshStats(MESH_PRESETS.cube), { V: 8, E: 12, F: 6, euler: 2 });
  assert.deepStrictEqual(meshStats(MESH_PRESETS.prism), { V: 6, E: 9, F: 5, euler: 2 });
  assert.deepStrictEqual(meshStats(MESH_PRESETS.tetra), { V: 4, E: 6, F: 4, euler: 2 });
});

test('Doo-Sabin counts follow V=2E, E=4E, F=F+E+V and keep the Euler characteristic', () => {
  for (const key of Object.keys(MESH_PRESETS)) {
    const base = MESH_PRESETS[key];
    const cage = meshStats(base);
    const levels = doosabinLevels(base, 4);
    levels.forEach((m, k) => {
      const s = meshStats(m);
      const p = dooSabinCounts(cage, k);
      assert.deepStrictEqual(s, p, key + ' level ' + k);
      assert.strictEqual(s.euler, cage.euler);
    });
  }
  const cube = doosabinLevels(MESH_PRESETS.cube, 4).map(meshStats);
  assert.deepStrictEqual(cube[1], { V: 24, E: 48, F: 26, euler: 2 });
  assert.deepStrictEqual(cube[2], { V: 96, E: 192, F: 98, euler: 2 });
  assert.deepStrictEqual(cube[4], { V: 1536, E: 3072, F: 1538, euler: 2 });
});

test('Doo-Sabin faces: quads per edge, n-gons per vertex, every new vertex has valence 4', () => {
  const m = doosabinStep(MESH_PRESETS.prism);
  const sizes = m.faces.map((f) => f.length).sort((a, b) => a - b);
  // prism: 2 triangles + 3 quads (faces), 9 quads (edges), 6 vertices of valence 3 (triangles)
  assert.strictEqual(sizes.filter((s) => s === 3).length, 2 + 6);
  assert.strictEqual(sizes.filter((s) => s === 4).length, 3 + 9);
  const valence = new Array(m.vertices.length).fill(0);
  for (const [a, b] of meshEdges(m)) {
    valence[a]++;
    valence[b]++;
  }
  assert.ok(valence.every((v) => v === 4));
});

test('Doo-Sabin cube geometry after one step is exact', () => {
  const m = doosabinStep(MESH_PRESETS.cube);
  assert.strictEqual(m.vertices.length, 24);
  for (const v of m.vertices) {
    const mags = v.map((c) => Math.abs(c)).sort((a, b) => a - b);
    assert.ok(Math.abs(mags[0] - 0.5) < 1e-12 && Math.abs(mags[1] - 0.5) < 1e-12 && Math.abs(mags[2] - 1) < 1e-12);
  }
});

test('Doo-Sabin points stay inside the cage bounding box and shrink the surface', () => {
  const cage = MESH_PRESETS.tetra;
  const lo = [-1, -1, -1];
  const hi = [1, 1, 1];
  const levels = doosabinLevels(cage, 4);
  let prevRadius = Infinity;
  levels.forEach((m) => {
    let radius = 0;
    for (const v of m.vertices) {
      for (let a = 0; a < 3; a++) assert.ok(v[a] >= lo[a] - 1e-12 && v[a] <= hi[a] + 1e-12);
      radius = Math.max(radius, Math.hypot(v[0], v[1], v[2]));
    }
    assert.ok(radius <= prevRadius + 1e-12);
    prevRadius = radius;
  });
});

test('Doo-Sabin is deterministic, pure and translation covariant', () => {
  const base = cloneMesh(MESH_PRESETS.cube);
  const snap = JSON.stringify(base);
  const a = doosabinLevels(base, 3);
  const b = doosabinLevels(base, 3);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(base), snap);
  const shifted = cloneMesh(base);
  shifted.vertices.forEach((v) => {
    v[0] += 5;
    v[1] -= 2;
    v[2] += 0.5;
  });
  const c = doosabinStep(shifted);
  const d = doosabinStep(base);
  d.vertices.forEach((v, i) => {
    assert.ok(Math.abs(c.vertices[i][0] - (v[0] + 5)) < 1e-12);
    assert.ok(Math.abs(c.vertices[i][1] - (v[1] - 2)) < 1e-12);
    assert.ok(Math.abs(c.vertices[i][2] - (v[2] + 0.5)) < 1e-12);
  });
});

test('validateMesh rejects open, inconsistent and malformed meshes', () => {
  const open = { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] };
  assert.throws(() => validateMesh(open), RangeError);
  const flipped = cloneMesh(MESH_PRESETS.tetra);
  flipped.faces[0] = flipped.faces[0].slice().reverse();
  assert.throws(() => validateMesh(flipped), RangeError);
  assert.throws(() => validateMesh({ vertices: [], faces: [] }), RangeError);
  assert.throws(() => validateMesh({ vertices: [[0, 0, 0]], faces: [[0, 1, 2]] }), RangeError);
  assert.throws(() => validateMesh(null), TypeError);
  assert.throws(() => doosabinStep(open), RangeError);
  assert.throws(() => doosabinLevels(MESH_PRESETS.cube, -1), RangeError);
});

// ------------------------------------------------------------- view math

test('rotatePoint and unrotatePoint are inverses', () => {
  const r = rng(9);
  for (let i = 0; i < 50; i++) {
    const p = [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2];
    const yaw = r() * 6 - 3;
    const pitch = r() * 3 - 1.5;
    const back = unrotatePoint(rotatePoint(p, yaw, pitch), yaw, pitch);
    for (let a = 0; a < 3; a++) assert.ok(Math.abs(back[a] - p[a]) < 1e-12);
    const q = rotatePoint(p, yaw, pitch);
    assert.ok(Math.abs(Math.hypot(q[0], q[1], q[2]) - Math.hypot(p[0], p[1], p[2])) < 1e-12);
  }
});
