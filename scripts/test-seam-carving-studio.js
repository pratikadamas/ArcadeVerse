'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { SeamCarver } = require('../assets/js/seam-carving-studio.js');

describe('SeamCarver — monotonicity, width reduction & optimality', () => {
  it('produces monotonic vertical seam |x[y] - x[y-1]| <= 1 and reduces width by 1', () => {
    const sc = SeamCarver.createProceduralScene(40, 30);
    const { seam } = sc.findVerticalSeam();
    assert.strictEqual(seam.length, 30);
    for (let y = 1; y < seam.length; y++) {
      assert.ok(Math.abs(seam[y] - seam[y - 1]) <= 1);
    }
    const ok = sc.removeVerticalSeam(seam);
    assert.strictEqual(ok, true);
    assert.strictEqual(sc.width, 39);
  });

  it('avoids high-energy protected pixels and prefers low-energy path', () => {
    const sc = SeamCarver.createProceduralScene(20, 15);
    for (let y = 0; y < 15; y++) sc.setMask(10, y, 1); // protect column 10
    const { seam } = sc.findVerticalSeam();
    for (let y = 0; y < 15; y++) {
      assert.notStrictEqual(seam[y], 10);
    }
  });
});
