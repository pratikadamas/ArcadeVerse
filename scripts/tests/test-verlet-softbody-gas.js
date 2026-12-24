'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var engine = require('../../features/verlet-softbody-gas_pratikadamas/feature.js');

test('Shoelace signed polygon area exactness on rectangles and circles', function () {
  // 100x50 rectangle clockwise
  var rectCW = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
    { x: 0, y: 50 }
  ];
  assert.equal(engine.computeSignedPolygonArea(rectCW), 5000);
  assert.equal(engine.computePolygonArea(rectCW), 5000);

  // Reversed winding gives negative signed area of equal magnitude
  var rectCCW = rectCW.slice().reverse();
  assert.equal(engine.computeSignedPolygonArea(rectCCW), -5000);
  assert.equal(engine.computePolygonArea(rectCCW), 5000);

  // Regular N-gon approximating a circle of radius R=60
  var R = 60;
  var N = 64;
  var circle = [];
  for (var i = 0; i < N; i++) {
    var a = (i / N) * Math.PI * 2;
    circle.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
  }
  var exactNgonArea = 0.5 * N * R * R * Math.sin((2 * Math.PI) / N);
  var computed = engine.computePolygonArea(circle);
  assert.ok(Math.abs(computed - exactNgonArea) < 1e-6);
});

test('Outward normal force orientation on compressed polygons', function () {
  var body = engine.createSoftBody({
    preset: 'balloon',
    x: 200,
    y: 200,
    radius: 60,
    nodeCount: 16,
    pressureMultiplier: 1.5
  });

  // Compress polygon horizontally by 50%
  for (var i = 0; i < body.nodes.length; i++) {
    body.nodes[i].x = 200 + (body.nodes[i].x - 200) * 0.5;
  }

  var signedArea = engine.computeSignedPolygonArea(body.nodes);
  var centroid = engine.computePolygonCentroid(body.nodes);

  // Check every outward edge normal points away from centroid
  for (var e = 0; e < body.nodes.length; e++) {
    var a = body.nodes[e];
    var b = body.nodes[(e + 1) % body.nodes.length];
    var normal = engine.computeOutwardEdgeNormal(a, b, signedArea);
    var midX = (a.x + b.x) * 0.5 - centroid.x;
    var midY = (a.y + b.y) * 0.5 - centroid.y;
    var dot = normal.nx * midX + normal.ny * midY;
    assert.ok(dot > 0, 'Expected outward normal dot product > 0, got ' + dot);
  }

  var telemetry = engine.applyGasPressureForces(body, 140);
  assert.ok(telemetry.pressureRatio > 2.5, 'Compressed body should have elevated pressure ratio');

  // Verify net force on each node points outward from centroid
  for (var k = 0; k < body.nodes.length; k++) {
    var n = body.nodes[k];
    var radialDot = n.fx * (n.x - centroid.x) + n.fy * (n.y - centroid.y);
    assert.ok(radialDot > 0, 'Expected positive outward pressure force at node ' + k);
  }
});

test('Distance constraint solver convergence iterations', function () {
  var body = engine.createSoftBody({
    preset: 'tire',
    x: 300,
    y: 300,
    radius: 50,
    nodeCount: 16,
    stiffness: 0.9
  });

  // Perturb node 0 outward by +40px
  body.nodes[0].x += 40;
  var initialError = 0;
  for (var c = 0; c < body.constraints.length; c++) {
    var con = body.constraints[c];
    var dx = body.nodes[con.b].x - body.nodes[con.a].x;
    var dy = body.nodes[con.b].y - body.nodes[con.a].y;
    initialError += Math.abs(Math.sqrt(dx * dx + dy * dy) - con.restLength);
  }

  engine.solveDistanceConstraints(body, 15);

  var finalError = 0;
  for (var j = 0; j < body.constraints.length; j++) {
    var con2 = body.constraints[j];
    var dx2 = body.nodes[con2.b].x - body.nodes[con2.a].x;
    var dy2 = body.nodes[con2.b].y - body.nodes[con2.a].y;
    finalError += Math.abs(Math.sqrt(dx2 * dx2 + dy2 * dy2) - con2.restLength);
  }

  assert.ok(finalError < initialError * 0.25, 'Constraints should converge significantly');
});

test('NaN and blowup clamping under extreme compression', function () {
  var body = engine.createSoftBody({
    preset: 'blob',
    x: 250,
    y: 250,
    radius: 50,
    nodeCount: 20,
    pressureMultiplier: 3.0
  });

  // Collapse all nodes into a 0.01px degenerate cluster
  for (var i = 0; i < body.nodes.length; i++) {
    body.nodes[i].x = 250 + (i % 2) * 0.01;
    body.nodes[i].y = 250 + ((i + 1) % 2) * 0.01;
    body.nodes[i].oldX = body.nodes[i].x;
    body.nodes[i].oldY = body.nodes[i].y;
  }

  for (var step = 0; step < 30; step++) {
    var tel = engine.applyGasPressureForces(body, 150);
    assert.ok(Number.isFinite(tel.pressureKpa));
    engine.integrateVerletBody(body, 1 / 60, 520);
    engine.solveDistanceConstraints(body, 8);
    engine.collideBodyWithBoundsAndObstacles(body, 780, 480, engine.buildArenaObstacles('funnel', 780, 480));
  }

  for (var n = 0; n < body.nodes.length; n++) {
    assert.ok(Number.isFinite(body.nodes[n].x));
    assert.ok(Number.isFinite(body.nodes[n].y));
    assert.ok(body.nodes[n].x >= 0 && body.nodes[n].x <= 780);
    assert.ok(body.nodes[n].y >= 0 && body.nodes[n].y <= 480);
  }
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'verlet-softbody-gas_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'verlet-softbody-gas_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-verlet-softbody-gas.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
