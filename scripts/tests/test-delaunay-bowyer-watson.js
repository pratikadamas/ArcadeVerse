'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var bw = require('../../features/delaunay-bowyer-watson_pratikadamas/feature.js');

function assertEmptyCircumcircleInvariant(pts, label) {
  var res = bw.triangulateBowyerWatson(pts, false);
  assert.ok(res.triangles.length > 0, label + ': expected triangles > 0');

  for (var t = 0; t < res.triangles.length; t++) {
    var tri = res.triangles[t];
    for (var v = 0; v < res.vertices.length; v++) {
      var pt = res.vertices[v];
      if (pt.id === tri.a.id || pt.id === tri.b.id || pt.id === tri.c.id) continue;
      assert.equal(
        bw.inCircumcircle(pt, tri.a, tri.b, tri.c),
        false,
        label + ': vertex ' + pt.id + ' violated circumcircle of triangle ' + t
      );
    }
  }
  return res;
}

test('Strict Delaunay empty-circumcircle invariant on random, grid, and square point sets', function () {
  var resRandom = assertEmptyCircumcircleInvariant(bw.generatePresetPoints('random'), 'random');
  assert.equal(resRandom.stats.eulerCharacteristic, 1);

  var resGrid = assertEmptyCircumcircleInvariant(bw.generatePresetPoints('grid'), 'grid');
  assert.equal(resGrid.stats.eulerCharacteristic, 1);

  var square = [
    { x: 100, y: 100 },
    { x: 300, y: 100 },
    { x: 300, y: 300 },
    { x: 100, y: 300 }
  ];
  var resSquare = assertEmptyCircumcircleInvariant(square, 'unit square');
  assert.equal(resSquare.triangles.length, 2);
  assert.equal(resSquare.stats.eulerCharacteristic, 1);
});

test('Collinear-edge point sets and Euler formula planar check (V - E + F = 1)', function () {
  var pts = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 250, y: 50 },
    { x: 350, y: 50 },
    { x: 100, y: 200 },
    { x: 200, y: 240 },
    { x: 300, y: 190 }
  ];
  var res = assertEmptyCircumcircleInvariant(pts, 'collinear edge');
  // Planar triangulated graph without outer face satisfies V - E + F = 1
  assert.equal(res.stats.vertices - res.stats.edges + res.stats.triangles, 1);
});

test('Dual Voronoi edge extraction and sub-step animator phases', function () {
  var pts = bw.generatePresetPoints('poisson');
  var res = bw.triangulateBowyerWatson(pts, true);
  assert.ok(res.voronoiEdges.length > 0, 'Expected dual Voronoi edges');
  assert.equal(res.steps.length, res.vertices.length * 3, 'Expected 3 phases per inserted point');
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'delaunay-bowyer-watson_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'delaunay-bowyer-watson_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-delaunay-bowyer-watson.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
