'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var sdf = require('../../features/sdf-raymarch-stepper_pratikadamas/feature.js');

test('Exact negative-inside, zero-boundary, and positive-outside SDF invariants', function () {
  // Circle centered at (100, 100), r = 40
  assert.equal(sdf.sdCircle(100, 100, 100, 100, 40), -40);
  assert.ok(Math.abs(sdf.sdCircle(140, 100, 100, 100, 40)) < 1e-9);
  assert.equal(sdf.sdCircle(160, 100, 100, 100, 40), 20);

  // Oriented box centered at (0, 0), half-extents (30, 20), angle 0
  assert.equal(sdf.sdOrientedBox(0, 0, 0, 0, 30, 20, 0), -20);
  assert.ok(Math.abs(sdf.sdOrientedBox(30, 10, 0, 0, 30, 20, 0)) < 1e-9);
  assert.equal(sdf.sdOrientedBox(40, 0, 0, 0, 30, 20, 0), 10);

  // Capsule from (-20, 0) to (20, 0), r = 10
  assert.equal(sdf.sdCapsule(0, 0, -20, 0, 20, 0, 10), -10);
  assert.ok(Math.abs(sdf.sdCapsule(30, 0, -20, 0, 20, 0, 10)) < 1e-9);
  assert.equal(sdf.sdCapsule(0, 25, -20, 0, 20, 0, 10), 15);

  // Equilateral triangle & Hexagon interior/exterior signs
  assert.ok(sdf.sdEquilateralTriangle(0, 0, 0, 0, 50, 0) < 0);
  assert.ok(sdf.sdEquilateralTriangle(120, 0, 0, 0, 50, 0) > 0);
  assert.ok(sdf.sdHexagon(0, 0, 0, 0, 40, 0) < 0);
  assert.ok(Math.abs(sdf.sdHexagon(0, 40, 0, 0, 40, 0)) < 1e-9);
  assert.ok(sdf.sdHexagon(0, 60, 0, 0, 40, 0) > 0);
});

test('CSG Union, Intersection, and Difference logic', function () {
  var primsUnion = [
    { type: 'circle', x: 100, y: 100, r: 50, op: 'union' },
    { type: 'circle', x: 160, y: 100, r: 50, op: 'union' }
  ];
  assert.ok(sdf.evaluateSceneSDF(100, 100, primsUnion, 0) < 0);
  assert.ok(sdf.evaluateSceneSDF(160, 100, primsUnion, 0) < 0);

  var primsDiff = [
    { type: 'circle', x: 100, y: 100, r: 50, op: 'union' },
    { type: 'circle', x: 100, y: 100, r: 20, op: 'diff' }
  ];
  // Inner cutout is positive (outside solid), ring at x=135 is negative (inside solid)
  assert.ok(sdf.evaluateSceneSDF(100, 100, primsDiff, 0) > 0);
  assert.ok(sdf.evaluateSceneSDF(135, 100, primsDiff, 0) < 0);

  var primsIntersect = [
    { type: 'circle', x: 100, y: 100, r: 50, op: 'union' },
    { type: 'circle', x: 160, y: 100, r: 50, op: 'intersect' }
  ];
  // Overlap at x=130 is inside; x=80 is outside second circle so outside intersection
  assert.ok(sdf.evaluateSceneSDF(130, 100, primsIntersect, 0) < 0);
  assert.ok(sdf.evaluateSceneSDF(80, 100, primsIntersect, 0) > 0);
});

test('Smooth-Min C1 bounds: smin(a, b, k) <= min(a, b)', function () {
  var pairs = [
    [10, 12, 20],
    [-5, 3, 25],
    [0, 0, 30],
    [40, 5, 15],
    [100, 2, 10]
  ];
  for (var i = 0; i < pairs.length; i++) {
    var a = pairs[i][0];
    var b = pairs[i][1];
    var k = pairs[i][2];
    var s = sdf.opSmoothMin(a, b, k);
    assert.ok(s <= Math.min(a, b) + 1e-12, 'smin must be <= min(a, b)');
    assert.ok(Math.abs(s - sdf.opSmoothMin(b, a, k)) < 1e-12, 'smin must be symmetric');
  }
  assert.equal(sdf.opSmoothMin(10, 14, 0), 10);
});

test('Sphere-trace convergence steps, normal unit length, and soft shadow', function () {
  var prims = [
    { type: 'circle', x: 400, y: 240, r: 60, op: 'union' }
  ];
  var trace = sdf.sphereTrace(100, 240, 1, 0, prims, {
    maxSteps: 32,
    hitEps: 0.5,
    smoothK: 0,
    light: { x: 100, y: 100 }
  });

  assert.equal(trace.hit, true);
  assert.ok(trace.stepCount >= 1 && trace.stepCount <= 10);
  assert.ok(Math.abs(trace.hitDist - 240) < 1.0, 'Expected hit around t=240, got ' + trace.hitDist);
  assert.ok(trace.normal !== null);
  var nLen = Math.sqrt(trace.normal.x * trace.normal.x + trace.normal.y * trace.normal.y);
  assert.ok(Math.abs(nLen - 1.0) < 1e-4);
  assert.ok(trace.normal.x < -0.95, 'Normal on left side of circle should point -x');
  assert.ok(trace.shadowFactor >= 0 && trace.shadowFactor <= 1);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'sdf-raymarch-stepper_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'sdf-raymarch-stepper_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-sdf-raymarch-stepper.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
