'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { barycentricCoords, interpolateVertexAttributes, SoftwareRasterizer } = require('../assets/js/software-rasterizer-lab.js');

describe('barycentricCoords', () => {
  it('interior point has all weights in [0,1] and sum == 1', () => {
    const v0 = { x: 0, y: 0 }, v1 = { x: 10, y: 0 }, v2 = { x: 0, y: 10 };
    const bc = barycentricCoords(v0, v1, v2, { x: 2, y: 2 });
    assert.ok(bc.w0 >= 0 && bc.w1 >= 0 && bc.w2 >= 0);
    assert.ok(Math.abs(bc.w0 + bc.w1 + bc.w2 - 1) < 1e-6);
  });
});

describe('Z-buffer occlusion', () => {
  it('closer triangle wins over farther triangle', () => {
    const r = new SoftwareRasterizer(20, 20);
    const far = [
      { x: 0, y: 0, z: 5, u: 0, v: 0 },
      { x: 15, y: 0, z: 5, u: 1, v: 0 },
      { x: 0, y: 15, z: 5, u: 0, v: 1 }
    ];
    const near = [
      { x: 0, y: 0, z: 2, u: 0, v: 0 },
      { x: 15, y: 0, z: 2, u: 1, v: 0 },
      { x: 0, y: 15, z: 2, u: 0, v: 1 }
    ];
    r.rasterizeTriangle(...far, true);
    r.rasterizeTriangle(...near, true);
    assert.ok(Math.abs(r.zBuffer[2 * 20 + 2] - 2) < 1e-4);
  });
});

describe('Perspective-correct 1/z interpolation', () => {
  it('midpoint UV differs from affine when z varies', () => {
    const v0 = { x: 0, y: 0, z: 1, u: 0, v: 0 };
    const v1 = { x: 10, y: 0, z: 3, u: 1, v: 0 };
    const v2 = { x: 0, y: 10, z: 1, u: 0, v: 1 };
    const persp = interpolateVertexAttributes(v0, v1, v2, 0.5, 0.5, 0, true);
    const affine = interpolateVertexAttributes(v0, v1, v2, 0.5, 0.5, 0, false);
    assert.ok(Math.abs(affine.u - 0.5) < 1e-6);
    assert.ok(Math.abs(persp.u - 0.25) < 1e-6);
  });
});
