'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  bresenham8,
  step4Connected,
  supercoverLine,
  verifySupercoverInclusion
} = require('../assets/js/bresenham-supercover.js');

test('Bresenham 8-connected produces 8-connected steps and exact endpoints', () => {
  const cells = bresenham8(1, 2, 10, 6);
  assert.deepEqual(cells[0], { x: 1, y: 2 });
  assert.deepEqual(cells[cells.length - 1], { x: 10, y: 6 });

  for (let i = 1; i < cells.length; i++) {
    const dx = Math.abs(cells[i].x - cells[i - 1].x);
    const dy = Math.abs(cells[i].y - cells[i - 1].y);
    assert.ok(dx <= 1 && dy <= 1 && (dx + dy) >= 1);
  }
});

test('4-connected step never takes diagonal steps', () => {
  const cells = step4Connected(0, 0, 5, 5);
  assert.equal(cells.length, 11);
  for (let i = 1; i < cells.length; i++) {
    const manhattan = Math.abs(cells[i].x - cells[i - 1].x) + Math.abs(cells[i].y - cells[i - 1].y);
    assert.equal(manhattan, 1);
  }
});

test('Supercover satisfies conservative inclusion invariant across slopes and diagonal corners', () => {
  const segments = [
    [0, 0, 6, 6],
    [2, 12, 18, 3],
    [10, 10, 2, 1],
    [4, 4, 4, 4],
    [0, 5, 12, 5]
  ];

  for (const [x0, y0, x1, y1] of segments) {
    const cells = supercoverLine(x0, y0, x1, y1);
    const check = verifySupercoverInclusion(x0, y0, x1, y1, cells);
    assert.equal(check.valid, true, `Missing cells: ${JSON.stringify(check.missing)}`);
  }

  // Exact diagonal (0,0)->(2,2) must include corner-adjacent cells
  const diag = supercoverLine(0, 0, 2, 2);
  assert.equal(diag.length, 7);
});

test('Invalid non-integer or non-finite inputs throw descriptive errors', () => {
  assert.throws(() => bresenham8(0.5, 0, 3, 3));
  assert.throws(() => step4Connected(0, NaN, 3, 3));
  assert.throws(() => supercoverLine(0, 0, Infinity, 3));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/bresenham-supercover.js'),
    path.join(__dirname, '../assets/css/bresenham-supercover.css'),
    path.join(__dirname, 'test-bresenham-supercover.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
