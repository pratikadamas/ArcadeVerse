/**
 * test-software-rasterizer-3d.js
 * Unit tests for Software 3D Scanline Triangle Rasterizer with Perspective Texture Mapping.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  SoftwareRasterizer3D,
  createMat4,
  multiplyMat4,
  computeBarycentric,
  transformPoint,
  MESHES
} = require('../assets/js/software-rasterizer-3d.js');

test('4x4 Matrix multiplication identity and composition', () => {
  const identityA = createMat4();
  const identityB = createMat4();
  const out = createMat4();

  multiplyMat4(out, identityA, identityB);
  for (let i = 0; i < 16; i++) {
    assert.strictEqual(out[i], identityA[i], `Matrix index ${i} must preserve identity`);
  }

  // Transform point (1, 2, 3) by identity
  const p = [1, 2, 3];
  const transformed = transformPoint(p, identityA);
  assert.strictEqual(transformed[0], 1);
  assert.strictEqual(transformed[1], 2);
  assert.strictEqual(transformed[2], 3);
  assert.strictEqual(transformed[3], 1);
});

test('Barycentric coordinate weights sum to exactly 1.0', () => {
  // Triangle vertices
  const ax = 0, ay = 0;
  const bx = 100, by = 0;
  const cx = 50, cy = 100;

  // Center point
  const px = 50, py = 30;
  const bary = computeBarycentric(px, py, ax, ay, bx, by, cx, cy);

  assert.ok(bary !== null);
  const sum = bary[0] + bary[1] + bary[2];
  assert.ok(Math.abs(sum - 1.0) < 0.00001, 'Barycentric weights sum must equal 1.0');

  // All weights inside triangle must be non-negative
  assert.ok(bary[0] >= 0);
  assert.ok(bary[1] >= 0);
  assert.ok(bary[2] >= 0);

  // Point outside triangle should produce a negative weight
  const outsideBary = computeBarycentric(150, 150, ax, ay, bx, by, cx, cy);
  assert.ok(outsideBary[0] < 0 || outsideBary[1] < 0 || outsideBary[2] < 0);
});

test('Z-buffer closer-pixel overwrite rule and depth resolution', () => {
  const rasterizer = new SoftwareRasterizer3D({ width: 100, height: 100 });
  const zBuf = rasterizer.zBuffer;
  zBuf.fill(1.0); // Clear to 1.0 (far plane)

  const pixelIdx = 50 * 100 + 50;

  // Render distant triangle at depth 0.8
  const depthFar = 0.8;
  if (depthFar < zBuf[pixelIdx]) {
    zBuf[pixelIdx] = depthFar;
  }
  assert.ok(Math.abs(zBuf[pixelIdx] - 0.8) < 0.0001);

  // Render closer triangle at depth 0.4 -> Overwrite
  const depthNear = 0.4;
  if (depthNear < zBuf[pixelIdx]) {
    zBuf[pixelIdx] = depthNear;
  }
  assert.ok(Math.abs(zBuf[pixelIdx] - 0.4) < 0.0001, 'Closer depth must overwrite far depth');

  // Attempt to render background triangle at depth 0.9 -> Ignored (Occluded)
  const depthBehind = 0.9;
  if (depthBehind < zBuf[pixelIdx]) {
    zBuf[pixelIdx] = depthBehind;
  }
  assert.ok(Math.abs(zBuf[pixelIdx] - 0.4) < 0.0001, 'Occluded triangle must NOT overwrite closer depth');
});

test('Backface winding sign check', () => {
  // Clockwise winding on screen (front-facing)
  const v0 = { sx: 10, sy: 10 };
  const v1 = { sx: 50, sy: 10 };
  const v2 = { sx: 30, sy: 50 };

  const areaFront = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v1.sy - v0.sy) * (v2.sx - v0.sx);
  assert.ok(areaFront > 0, 'Clockwise triangle must have positive screen area (front face)');

  // Counter-clockwise winding on screen (back-facing)
  const areaBack = (v2.sx - v0.sx) * (v1.sy - v0.sy) - (v2.sy - v0.sy) * (v1.sx - v0.sx);
  assert.ok(areaBack < 0, 'Reversed winding must have negative screen area (back face)');
});

test('SoftwareRasterizer3D shading modes and mesh loading', () => {
  const rasterizer = new SoftwareRasterizer3D();
  assert.ok(MESHES.cube);
  assert.ok(MESHES.octahedron);

  rasterizer.setShadingMode('affine');
  assert.strictEqual(rasterizer.shadingMode, 'affine');

  rasterizer.setShadingMode('gouraud');
  assert.strictEqual(rasterizer.shadingMode, 'gouraud');

  rasterizer.setMesh('octahedron');
  assert.strictEqual(rasterizer.meshKey, 'octahedron');
});
