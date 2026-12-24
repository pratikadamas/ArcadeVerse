'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  generateJitteredSeeds,
  computeVoronoiFracture,
  isReducedMotionActive
} = require('../assets/js/vfx-crackle-tessellation.js');

test('Voronoi fracture cells tile the bounding rectangle with zero NaN vertices', () => {
  const width = 400;
  const height = 240;
  const seeds = generateJitteredSeeds(width, height, 5, 4, 4261);
  assert.equal(seeds.length, 20);

  const res = computeVoronoiFracture(width, height, seeds);
  assert.equal(res.cells.length, 20);
  assert.ok(Math.abs(res.totalArea - res.expectedArea) < 1e-4);

  for (const cell of res.cells) {
    assert.ok(cell.area > 0);
    for (const v of cell.vertices) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y));
      assert.ok(v.x >= -1e-6 && v.x <= width + 1e-6);
      assert.ok(v.y >= -1e-6 && v.y <= height + 1e-6);
    }
  }
});

test('Reduced motion guard runs safely in headless Node', () => {
  assert.equal(isReducedMotionActive(), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => generateJitteredSeeds(-10, 100, 3, 3, 1));
  assert.throws(() => generateJitteredSeeds(100, 100, 0, 3, 1));
  assert.throws(() => computeVoronoiFracture(100, 100, []));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/vfx-crackle-tessellation.js'),
    path.join(__dirname, '../assets/css/vfx-crackle-tessellation.css'),
    path.join(__dirname, 'test-vfx-crackle-tessellation.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
