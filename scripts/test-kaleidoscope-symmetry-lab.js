'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { reflectPoint, dihedralOrbit } = require('../assets/js/kaleidoscope-symmetry-lab.js');

describe('Kaleidoscope Dihedral Symmetry', () => {
  it('reflection is an involution: reflect(reflect(p)) == p', () => {
    const p = { x: 12.5, y: -7.3 };
    const r1 = reflectPoint(p, 0.7);
    const r2 = reflectPoint(r1, 0.7);
    assert.ok(Math.abs(r2.x - p.x) < 1e-9);
    assert.ok(Math.abs(r2.y - p.y) < 1e-9);
  });

  it('D_n orbit produces 2 * n points', () => {
    const orbit = dihedralOrbit({ x: 10, y: 3 }, 6);
    assert.strictEqual(orbit.length, 12);
  });
});
