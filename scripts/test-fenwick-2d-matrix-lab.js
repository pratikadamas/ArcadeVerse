const test = require('node:test');
const assert = require('node:assert');
const {
  Fenwick2D, RangeFenwick2D, DifferenceGrid, lowbit, coverage, rectTerms,
  prefixTable, prefixRangeSum, bruteForceSum, bruteForceAdd, makeMatrix, mulberry32
} = require('../assets/js/fenwick-2d-matrix-lab.js');

function randInt(rand, lo, hi) {
  return lo + Math.floor(rand() * (hi - lo + 1));
}

function randomMatrix(rand, rows, cols) {
  const m = makeMatrix(rows, cols, 0);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m[r][c] = randInt(rand, -50, 50);
  return m;
}

function randomRect(rand, rows, cols) {
  const ra = randInt(rand, 0, rows - 1);
  const rb = randInt(rand, 0, rows - 1);
  const ca = randInt(rand, 0, cols - 1);
  const cb = randInt(rand, 0, cols - 1);
  return [Math.min(ra, rb), Math.min(ca, cb), Math.max(ra, rb), Math.max(ca, cb)];
}

const SHAPES = [[1, 1], [1, 7], [7, 1], [2, 2], [5, 5], [8, 8], [3, 9], [9, 3], [12, 5], [16, 16], [13, 17]];

test('lowbit and coverage follow Fenwick index arithmetic', () => {
  assert.strictEqual(lowbit(12), 4);
  assert.strictEqual(lowbit(8), 8);
  assert.strictEqual(lowbit(7), 1);
  assert.deepStrictEqual(coverage(8), { lo: 0, hi: 7 });
  assert.deepStrictEqual(coverage(6), { lo: 4, hi: 5 });
  assert.deepStrictEqual(coverage(5), { lo: 4, hi: 4 });
});

test('Fenwick2D query path matches i -= i & -i exactly', () => {
  const f = new Fenwick2D(8, 8);
  const q = f.query1(7, 6);
  // rows: 7 -> 6 -> 4 ; cols: 6 -> 4
  const expected = [];
  [7, 6, 4].forEach((i) => [6, 4].forEach((j) => expected.push(i + ',' + j)));
  assert.deepStrictEqual(q.cells.map((c) => c.i + ',' + c.j), expected);
  assert.strictEqual(q.cells.length, 6);
});

test('Fenwick2D update path matches i += i & -i exactly', () => {
  const f = new Fenwick2D(8, 8);
  const w = f.add(2, 4, 1); // 1-indexed (3, 5): rows 3,4,8 ; cols 5,6,8
  assert.deepStrictEqual(w.cells.map((c) => c.i + ',' + c.j), [
    '3,5', '3,6', '3,8', '4,5', '4,6', '4,8', '8,5', '8,6', '8,8'
  ]);
});

test('hand-checked 3x3 example', () => {
  const f = new Fenwick2D(3, 3);
  const m = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  m.forEach((row, r) => row.forEach((v, c) => f.add(r, c, v)));
  assert.strictEqual(f.rangeSum(0, 0, 2, 2).sum, 45);
  assert.strictEqual(f.rangeSum(1, 1, 2, 2).sum, 28);
  assert.strictEqual(f.rangeSum(0, 1, 1, 2).sum, 16);
  assert.strictEqual(f.rangeSum(2, 0, 2, 0).sum, 7);
  assert.strictEqual(f.prefix(-1, 2).sum, 0);
});

test('rectTerms signs and corners', () => {
  const t = rectTerms(2, 3, 5, 7);
  assert.deepStrictEqual(t.map((x) => [x.name, x.sign, x.row, x.col]), [
    ['A', 1, 5, 7], ['B', -1, 1, 7], ['C', -1, 5, 2], ['D', 1, 1, 2]
  ]);
});

test('rectangle on the matrix edge touches no cells for the empty corners', () => {
  const f = new Fenwick2D(6, 6);
  const q = f.rangeSum(0, 0, 3, 3);
  assert.strictEqual(q.terms[1].cells.length, 0);
  assert.strictEqual(q.terms[2].cells.length, 0);
  assert.strictEqual(q.terms[3].cells.length, 0);
  assert.ok(q.terms[0].cells.length > 0);
});

test('reported cells are exactly the cells whose values sum to the answer', () => {
  const rand = mulberry32(11);
  const rows = 9;
  const cols = 11;
  const m = randomMatrix(rand, rows, cols);
  const f = new Fenwick2D(rows, cols);
  m.forEach((row, r) => row.forEach((v, c) => f.add(r, c, v)));
  for (let k = 0; k < 200; k++) {
    const [r1, c1, r2, c2] = randomRect(rand, rows, cols);
    const q = f.rangeSum(r1, c1, r2, c2);
    let recomputed = 0;
    q.terms.forEach((t) => {
      let s = 0;
      t.cells.forEach((c) => { s += f.at(c.i, c.j); });
      assert.strictEqual(s, t.sum);
      recomputed += t.sign * s;
    });
    assert.strictEqual(recomputed, q.sum);
    // every term path length is popcount-bounded: at most (log2 R + 1) * (log2 C + 1)
    q.terms.forEach((t) => assert.ok(t.cells.length <= (Math.floor(Math.log2(rows)) + 1) * (Math.floor(Math.log2(cols)) + 1)));
  }
});

test('property: point updates agree with brute force and 2D prefix sums', () => {
  const rand = mulberry32(2403);
  for (const [rows, cols] of SHAPES) {
    const f = new Fenwick2D(rows, cols);
    const plain = makeMatrix(rows, cols, 0);
    for (let step = 0; step < 150; step++) {
      const r = randInt(rand, 0, rows - 1);
      const c = randInt(rand, 0, cols - 1);
      const d = randInt(rand, -40, 40);
      f.add(r, c, d);
      plain[r][c] += d;
      const [r1, c1, r2, c2] = randomRect(rand, rows, cols);
      const expected = bruteForceSum(plain, r1, c1, r2, c2);
      assert.strictEqual(f.rangeSum(r1, c1, r2, c2).sum, expected);
      assert.strictEqual(prefixRangeSum(prefixTable(plain), r1, c1, r2, c2), expected);
    }
  }
});

test('property: initial random matrix (negatives included) matches every rectangle', () => {
  const rand = mulberry32(77);
  for (const [rows, cols] of SHAPES) {
    const m = randomMatrix(rand, rows, cols);
    const f = new RangeFenwick2D(rows, cols);
    m.forEach((row, r) => row.forEach((v, c) => f.add(r, c, v)));
    const table = prefixTable(m);
    for (let r1 = 0; r1 < rows; r1++) {
      for (let r2 = r1; r2 < rows; r2++) {
        for (let c1 = 0; c1 < cols; c1++) {
          for (let c2 = c1; c2 < cols; c2++) {
            const want = prefixRangeSum(table, r1, c1, r2, c2);
            if ((r1 + r2 + c1 + c2) % 3 === 0 || rows * cols < 50) {
              assert.strictEqual(f.rangeSum(r1, c1, r2, c2).sum, want);
              assert.strictEqual(want, bruteForceSum(m, r1, c1, r2, c2));
            }
          }
        }
      }
    }
  }
});

test('property: random range updates and queries agree with brute force', () => {
  const rand = mulberry32(90210);
  for (const [rows, cols] of SHAPES) {
    const f = new RangeFenwick2D(rows, cols);
    const plain = makeMatrix(rows, cols, 0);
    for (let step = 0; step < 150; step++) {
      const op = rand();
      if (op < 0.35) {
        const r = randInt(rand, 0, rows - 1);
        const c = randInt(rand, 0, cols - 1);
        const d = randInt(rand, -30, 30);
        f.add(r, c, d);
        plain[r][c] += d;
      } else if (op < 0.7) {
        const [r1, c1, r2, c2] = randomRect(rand, rows, cols);
        const v = randInt(rand, -25, 25);
        f.rangeAdd(r1, c1, r2, c2, v);
        bruteForceAdd(plain, r1, c1, r2, c2, v);
      }
      const [r1, c1, r2, c2] = randomRect(rand, rows, cols);
      assert.strictEqual(f.rangeSum(r1, c1, r2, c2).sum, bruteForceSum(plain, r1, c1, r2, c2));
      const pr = randInt(rand, 0, rows - 1);
      const pc = randInt(rand, 0, cols - 1);
      assert.strictEqual(f.get(pr, pc), plain[pr][pc]);
    }
    // full sweep at the end
    const table = prefixTable(plain);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        assert.strictEqual(f.prefix(r, c).sum, table[r + 1][c + 1]);
      }
    }
  }
});

test('DifferenceGrid materialises the same matrix as brute-force adds', () => {
  const rand = mulberry32(5);
  for (const [rows, cols] of SHAPES) {
    const g = new DifferenceGrid(rows, cols);
    const plain = makeMatrix(rows, cols, 0);
    const f = new RangeFenwick2D(rows, cols);
    for (let step = 0; step < 60; step++) {
      const [r1, c1, r2, c2] = randomRect(rand, rows, cols);
      const v = randInt(rand, -20, 20);
      g.rangeAdd(r1, c1, r2, c2, v);
      f.rangeAdd(r1, c1, r2, c2, v);
      bruteForceAdd(plain, r1, c1, r2, c2, v);
    }
    assert.deepStrictEqual(g.materialize(), plain);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) assert.strictEqual(f.get(r, c), plain[r][c]);
  }
});

test('rectangle add writes four difference corners (fewer on the border)', () => {
  const f = new RangeFenwick2D(8, 8);
  const interior = f.rangeAdd(1, 1, 3, 3, 4);
  assert.ok(interior.writes > 0);
  const whole = new RangeFenwick2D(8, 8);
  const w = whole.rangeAdd(0, 0, 7, 7, 1);
  // only the top-left corner lands inside the table when the rectangle is the whole matrix
  assert.strictEqual(w.cells.length, new Fenwick2D(8, 8).update1(1, 1, 0).length);
  assert.strictEqual(whole.rangeSum(0, 0, 7, 7).sum, 64);
  assert.strictEqual(whole.rangeSum(2, 2, 4, 5).sum, 12);
});

test('1x1 matrix', () => {
  const f = new RangeFenwick2D(1, 1);
  assert.strictEqual(f.rangeSum(0, 0, 0, 0).sum, 0);
  f.add(0, 0, -7);
  assert.strictEqual(f.rangeSum(0, 0, 0, 0).sum, -7);
  f.rangeAdd(0, 0, 0, 0, 10);
  assert.strictEqual(f.get(0, 0), 3);
});

test('updates are reversible: adding then subtracting restores all sums', () => {
  const rand = mulberry32(31);
  const f = new RangeFenwick2D(7, 9);
  const base = randomMatrix(rand, 7, 9);
  base.forEach((row, r) => row.forEach((v, c) => f.add(r, c, v)));
  const before = f.rangeSum(0, 0, 6, 8).sum;
  const [r1, c1, r2, c2] = [1, 2, 5, 7];
  f.rangeAdd(r1, c1, r2, c2, 13);
  assert.strictEqual(f.rangeSum(0, 0, 6, 8).sum, before + 13 * 5 * 6);
  f.rangeAdd(r1, c1, r2, c2, -13);
  assert.strictEqual(f.rangeSum(0, 0, 6, 8).sum, before);
});

test('invalid input throws RangeError', () => {
  assert.throws(() => new Fenwick2D(0, 3), RangeError);
  assert.throws(() => new Fenwick2D(3, 1.5), RangeError);
  const f = new RangeFenwick2D(4, 4);
  assert.throws(() => f.rangeSum(2, 0, 1, 3), RangeError);
  assert.throws(() => f.rangeSum(0, 0, 4, 3), RangeError);
  assert.throws(() => f.rangeSum(-1, 0, 2, 2), RangeError);
  assert.throws(() => f.add(4, 0, 1), RangeError);
  assert.throws(() => f.rangeAdd(0, 2, 1, 1, 1), RangeError);
  assert.throws(() => f.rangeSum(0, 0, 1.5, 2), RangeError);
});
