const test = require('node:test');
const assert = require('node:assert');
const { bresenhamLine, midpointCircle, wuLine, computeRaster, clampInt } = require('../assets/js/pixel-raster-algorithms.js');

const key = (p) => p.x + ',' + p.y;
const keys = (pixels) => pixels.map(key).sort();

// The eight transforms of the plane that map the first octant onto the others.
const OCTANTS = [
  [1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1],
  [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1]
];
const apply = ([a, b, c, d], p) => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });

test('endpoints are always part of the Bresenham line', () => {
  for (let x1 = -9; x1 <= 9; x1 += 3) {
    for (let y1 = -9; y1 <= 9; y1 += 2) {
      const { pixels } = bresenhamLine(2, -1, x1, y1);
      assert.deepStrictEqual(pixels[0], { x: 2, y: -1 });
      assert.deepStrictEqual(pixels[pixels.length - 1], { x: x1, y: y1 });
    }
  }
});

test('line length equals the major axis delta plus one', () => {
  assert.strictEqual(bresenhamLine(0, 0, 10, 3).pixels.length, 11);
  assert.strictEqual(bresenhamLine(0, 0, 3, -10).pixels.length, 11);
  assert.strictEqual(bresenhamLine(4, 4, 4, 4).pixels.length, 1);
});

test('all eight octants rasterize symmetrically', () => {
  const base = bresenhamLine(0, 0, 13, 5).pixels;
  for (const transform of OCTANTS) {
    const end = apply(transform, { x: 13, y: 5 });
    const moved = bresenhamLine(0, 0, end.x, end.y).pixels;
    assert.deepStrictEqual(keys(moved), keys(base.map((p) => apply(transform, p))),
      'octant transform ' + transform.join(','));
  }
});

test('a steep line is the diagonal mirror of its shallow twin', () => {
  for (const [a, b] of [[12, 1], [12, 5], [12, 6], [7, 7], [9, 4]]) {
    const shallow = bresenhamLine(0, 0, a, b).pixels;
    const steep = bresenhamLine(0, 0, b, a).pixels;
    assert.deepStrictEqual(keys(steep), keys(shallow.map((p) => ({ x: p.y, y: p.x }))));
  }
});

test('Bresenham stepping uses integers only and stays within half a pixel of the ideal line', () => {
  for (const [x1, y1] of [[17, 4], [-11, 13], [6, -19], [0, 8], [-15, -15]]) {
    const { pixels, steps } = bresenhamLine(-3, 2, x1, y1);
    for (const step of steps) {
      assert.ok(Number.isInteger(step.D), 'D must be an integer: ' + step.D);
      assert.ok(Number.isInteger(step.x) && Number.isInteger(step.y));
    }
    const dx = x1 + 3;
    const dy = y1 - 2;
    const length = Math.hypot(dx, dy);
    for (const p of pixels) {
      const distance = Math.abs(dy * (p.x + 3) - dx * (p.y - 2)) / length;
      assert.ok(distance <= 0.5 * Math.max(Math.abs(dx), Math.abs(dy)) / length + 1e-9, 'pixel too far from line');
    }
  }
});

test('the decision variable follows D = 2dy - dx and changes by 2dy or 2dy - 2dx', () => {
  const { steps } = bresenhamLine(0, 0, 8, 3);
  assert.strictEqual(steps[0].D, 2 * 3 - 8);
  for (let i = 1; i < steps.length; i += 1) {
    const delta = steps[i].D - steps[i - 1].D;
    assert.ok(delta === 6 || delta === 6 - 16, 'unexpected D change ' + delta);
  }
});

test('non-integer coordinates are rejected by every algorithm', () => {
  assert.throws(() => bresenhamLine(0.5, 0, 3, 3), TypeError);
  assert.throws(() => midpointCircle(0, 0, 2.5), TypeError);
  assert.throws(() => wuLine(0, 0, 3, NaN), TypeError);
  assert.throws(() => midpointCircle(0, 0, -1), RangeError);
});

test('midpoint circle is eightfold symmetric and hugs the true radius', () => {
  for (const r of [0, 1, 2, 5, 9, 11]) {
    const { pixels, steps } = midpointCircle(0, 0, r);
    const set = new Set(pixels.map(key));
    assert.strictEqual(set.size, pixels.length, 'no duplicate pixels for r=' + r);
    for (const p of pixels) {
      for (const [x, y] of [[p.y, p.x], [-p.x, p.y], [p.x, -p.y], [-p.y, -p.x]]) {
        assert.ok(set.has(x + ',' + y), 'missing mirror of ' + key(p) + ' for r=' + r);
      }
      assert.ok(Math.abs(Math.hypot(p.x, p.y) - r) <= 1, 'pixel off the circle for r=' + r);
    }
    assert.ok(steps.every((s) => Number.isInteger(s.D)));
    assert.strictEqual(steps[0].D, 1 - r);
  }
});

test('midpoint circle touches the four axis extremes', () => {
  const set = new Set(midpointCircle(3, -2, 7).pixels.map(key));
  for (const point of ['10,-2', '-4,-2', '3,5', '3,-9']) assert.ok(set.has(point), point);
});

test('Wu coverage stays in 0..1 and sums to 1 per column of a shallow line', () => {
  const { pixels } = wuLine(0, 0, 10, 3);
  const columns = new Map();
  for (const p of pixels) {
    assert.ok(p.c > 0 && p.c <= 1);
    columns.set(p.x, (columns.get(p.x) || 0) + p.c);
  }
  assert.strictEqual(columns.size, 11);
  for (const total of columns.values()) assert.ok(Math.abs(total - 1) < 1e-12, 'column total ' + total);
});

test('Wu coverage sums to 1 per row of a steep line and includes both endpoints', () => {
  const { pixels } = wuLine(2, -3, 5, 9);
  const rows = new Map();
  for (const p of pixels) rows.set(p.y, (rows.get(p.y) || 0) + p.c);
  assert.strictEqual(rows.size, 13);
  for (const total of rows.values()) assert.ok(Math.abs(total - 1) < 1e-12);
  const at = (x, y) => pixels.find((p) => p.x === x && p.y === y);
  assert.strictEqual(at(2, -3).c, 1);
  assert.strictEqual(at(5, 9).c, 1);
});

test('Wu draws the same pixels whichever end the line starts from', () => {
  const forward = wuLine(-4, -2, 9, 5).pixels;
  const backward = wuLine(9, 5, -4, -2).pixels;
  const sorted = (list) => list.map((p) => key(p) + ':' + p.c.toFixed(9)).sort();
  assert.deepStrictEqual(sorted(forward), sorted(backward));
});

test('Wu and Bresenham agree where the line lies exactly on the grid', () => {
  const wu = wuLine(0, 0, 6, 6).pixels;
  assert.deepStrictEqual(keys(wu), keys(bresenhamLine(0, 0, 6, 6).pixels));
  assert.ok(wu.every((p) => p.c === 1));
});

test('computeRaster clamps input to the grid and picks the requested mode', () => {
  assert.strictEqual(clampInt('abc', -5, 5), -5);
  assert.strictEqual(clampInt(99, -5, 5), 5);
  const compare = computeRaster('compare', { x0: -99, y0: 0, x1: 99, y1: 3, r: 4 });
  assert.strictEqual(compare.mode, 'compare');
  assert.strictEqual(compare.a.x, -20);
  assert.strictEqual(compare.b.x, 20);
  assert.ok(compare.line && compare.wu);
  assert.strictEqual(computeRaster('circle', { x0: 0, y0: 0, x1: 0, y1: 0, r: 50 }).r, 11);
  assert.strictEqual(computeRaster('nonsense', { x0: 0, y0: 0, x1: 2, y1: 1, r: 1 }).mode, 'bresenham');
});
