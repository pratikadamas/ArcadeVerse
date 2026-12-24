'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  computeWachspress,
  computeMeanValue,
  interpolateAttributes,
  verifyInvariants
} = require('../assets/js/wachspress-coords.js');

const CONVEX_PENTAGON = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 5, y: 3 },
  { x: 2, y: 5 },
  { x: -1, y: 3 }
];

const STAR_POLYGON = [
  { x: 0, y: 4 },
  { x: 1, y: 1 },
  { x: 4, y: 1 },
  { x: 1.5, y: -1 },
  { x: 2.5, y: -4 },
  { x: 0, y: -2 },
  { x: -2.5, y: -4 },
  { x: -1.5, y: -1 },
  { x: -4, y: 1 },
  { x: -1, y: 1 }
];

test('Wachspress & Mean-Value satisfy partition of unity and linear precision inside convex polygon', () => {
  const samples = [
    { x: 2, y: 2 },
    { x: 1.25, y: 1.5 },
    { x: 3.1, y: 2.2 },
    { x: 0.5, y: 2.5 }
  ];

  for (const pt of samples) {
    const wWach = computeWachspress(CONVEX_PENTAGON, pt);
    const invWach = verifyInvariants(CONVEX_PENTAGON, pt, wWach);
    assert.equal(invWach.valid, true);
    assert.ok(invWach.unityError < 1e-10);
    assert.ok(invWach.linearError < 1e-10);

    const wMvc = computeMeanValue(CONVEX_PENTAGON, pt);
    const invMvc = verifyInvariants(CONVEX_PENTAGON, pt, wMvc);
    assert.equal(invMvc.valid, true);
    assert.ok(invMvc.unityError < 1e-10);
    assert.ok(invMvc.linearError < 1e-10);
  }
});

test('Mean-Value Coordinates handle non-convex star polygon interior samples', () => {
  const samples = [
    { x: 0, y: 0 },
    { x: 0.5, y: 0.5 },
    { x: -1.2, y: 0.4 },
    { x: 0, y: 2.5 }
  ];

  for (const pt of samples) {
    const wMvc = computeMeanValue(STAR_POLYGON, pt);
    const inv = verifyInvariants(STAR_POLYGON, pt, wMvc);
    assert.equal(inv.valid, true);
    assert.ok(inv.unityError < 1e-10);
    assert.ok(inv.linearError < 1e-10);
  }
});

test('Boundary vertex snapping and edge linear interpolation', () => {
  const v2 = CONVEX_PENTAGON[2];
  const wVertexWach = computeWachspress(CONVEX_PENTAGON, v2);
  const wVertexMvc = computeMeanValue(CONVEX_PENTAGON, v2);

  assert.deepEqual(wVertexWach, [0, 0, 1, 0, 0]);
  assert.deepEqual(wVertexMvc, [0, 0, 1, 0, 0]);

  const edgeMid = { x: 2, y: 0 };
  const wEdgeWach = computeWachspress(CONVEX_PENTAGON, edgeMid);
  const wEdgeMvc = computeMeanValue(CONVEX_PENTAGON, edgeMid);

  assert.ok(Math.abs(wEdgeWach[0] - 0.5) < 1e-10);
  assert.ok(Math.abs(wEdgeWach[1] - 0.5) < 1e-10);
  assert.ok(Math.abs(wEdgeMvc[0] - 0.5) < 1e-10);
  assert.ok(Math.abs(wEdgeMvc[1] - 0.5) < 1e-10);
});

test('Attribute interpolation reproduces scalar and vector fields', () => {
  const pt = { x: 2, y: 2 };
  const w = computeMeanValue(CONVEX_PENTAGON, pt);
  const scalars = CONVEX_PENTAGON.map((v) => 3 * v.x - 2 * v.y + 7);
  const interp = interpolateAttributes(w, scalars);
  assert.ok(Math.abs(interp - (3 * pt.x - 2 * pt.y + 7)) < 1e-10);

  const colors = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
    [255, 0, 255]
  ];
  const rgb = interpolateAttributes(w, colors);
  assert.equal(rgb.length, 3);
  assert.ok(rgb.every((c) => Number.isFinite(c) && c >= 0 && c <= 255));
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => computeWachspress([{ x: 0, y: 0 }, { x: 1, y: 0 }], { x: 0, y: 0 }));
  assert.throws(() => computeMeanValue(CONVEX_PENTAGON, { x: NaN, y: 0 }));
  assert.throws(() => interpolateAttributes([1, 0], [10]));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/wachspress-coords.js'),
    path.join(__dirname, '../assets/css/wachspress-coords.css'),
    path.join(__dirname, 'test-wachspress-coords.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
