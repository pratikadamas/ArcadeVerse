'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var bo = require('../../features/bentley-ottmann-sweep_pratikadamas/feature.js');

function assertParity(segments, label) {
  var expected = bo.bruteForceIntersections(segments);
  var actual = bo.runBentleyOttmann(segments, false);
  assert.equal(
    actual.intersections.length,
    expected.intersections.length,
    label + ': intersection count mismatch'
  );
  for (var i = 0; i < expected.intersections.length; i++) {
    assert.ok(
      Math.abs(actual.intersections[i].x - expected.intersections[i].x) < 1e-3 &&
        Math.abs(actual.intersections[i].y - expected.intersections[i].y) < 1e-3,
      label + ': point mismatch at index ' + i
    );
  }
  return { actual: actual, expected: expected };
}

test('100% parity on stress presets (random, grid, starburst)', function () {
  assertParity(bo.buildPresetSegments('random'), 'random preset');
  assertParity(bo.buildPresetSegments('grid'), 'grid preset');
  assertParity(bo.buildPresetSegments('starburst'), 'starburst preset');
});

test('100% parity across randomized multi-seed segment clouds', function () {
  for (var trial = 1; trial <= 8; trial++) {
    var seed = trial * 9173;
    var rand = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    var segs = [];
    for (var i = 0; i < 20; i++) {
      segs.push({
        id: i + 1,
        x1: Math.round(rand() * 500),
        y1: Math.round(rand() * 400),
        x2: Math.round(rand() * 500),
        y2: Math.round(rand() * 400)
      });
    }
    assertParity(segs, 'random trial ' + trial);
  }
});

test('Vertical segments, shared endpoints, and multi-way intersections', function () {
  var segs = [
    { id: 1, x1: 200, y1: 50, x2: 200, y2: 350 },
    { id: 2, x1: 100, y1: 100, x2: 300, y2: 300 },
    { id: 3, x1: 100, y1: 300, x2: 300, y2: 100 },
    { id: 4, x1: 80, y1: 200, x2: 320, y2: 200 },
    { id: 5, x1: 200, y1: 350, x2: 350, y2: 350 }
  ];
  var res = assertParity(segs, 'vertical + shared endpoint + 4-way');
  assert.equal(res.actual.intersections.length, 2);
});

test('Disjoint parallel clusters yield 0 intersections and asymptotic speedup', function () {
  var segs = [];
  for (var i = 0; i < 40; i++) {
    var xBase = (i % 4) * 200 + 20;
    var yBase = Math.floor(i / 4) * 35 + 20;
    segs.push({ id: i + 1, x1: xBase, y1: yBase, x2: xBase + 140, y2: yBase });
  }
  var res = assertParity(segs, 'disjoint parallel clusters');
  assert.equal(res.actual.intersections.length, 0);
  assert.ok(
    res.actual.ops < res.expected.ops,
    'Expected sweep ops (' + res.actual.ops + ') < brute ops (' + res.expected.ops + ')'
  );
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'bentley-ottmann-sweep_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'bentley-ottmann-sweep_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-bentley-ottmann-sweep.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
