'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { chaikinSubdivide, QuadMesh } = require('../assets/js/subdivision-cage-lab.js');

describe('QuadMesh — Catmull-Clark topology growth (V\' = V + E + F)', () => {
  it('cube starts with V=8, E=12, F=6 and subdivides to V\'=26, F\'=24', () => {
    const cube = QuadMesh.createCube(1);
    assert.strictEqual(cube.vertices.length, 8);
    assert.strictEqual(cube.faces.length, 6);

    const sub1 = cube.subdivideCatmullClark();
    // V' = 8 + 12 + 6 = 26, F' = 6 * 4 = 24
    assert.strictEqual(sub1.vertices.length, 26);
    assert.strictEqual(sub1.faces.length, 24);
  });

  it('subdivided vertices remain inside original cube convex hull [-1, 1]^3', () => {
    const cube = QuadMesh.createCube(1);
    const sub1 = cube.subdivideCatmullClark();
    for (const v of sub1.vertices) {
      assert.ok(v.x >= -1 - 1e-9 && v.x <= 1 + 1e-9);
      assert.ok(v.y >= -1 - 1e-9 && v.y <= 1 + 1e-9);
      assert.ok(v.z >= -1 - 1e-9 && v.z <= 1 + 1e-9);
    }
  });
});

describe('chaikinSubdivide — 2D corner cutting', () => {
  it('closed square (4 pts) doubles to 8 pts per iteration and stays inside convex hull', () => {
    const sq = [
      { x: 0, y: 0 }, { x: 100, y: 0 },
      { x: 100, y: 100 }, { x: 0, y: 100 }
    ];
    const sub = chaikinSubdivide(sq, 2, true);
    assert.strictEqual(sub.length, 16);
    for (const p of sub) {
      assert.ok(p.x >= 0 && p.x <= 100);
      assert.ok(p.y >= 0 && p.y <= 100);
    }
  });
});
