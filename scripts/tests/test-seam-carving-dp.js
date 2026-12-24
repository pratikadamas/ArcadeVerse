'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var sc = require('../../features/seam-carving-dp_pratikadamas/feature.js');

function makeBuffer(w, h, fillFn) {
  var data = new Uint8ClampedArray(w * h * 4);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var rgb = fillFn(x, y);
      var idx = (y * w + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;
    }
  }
  return { width: w, height: h, data: data };
}

test('Gradient energy calculation on step-edge test buffer', function () {
  // Left half (x < 3) = black (0,0,0), Right half (x >= 3) = white (100,100,100)
  var buf = makeBuffer(6, 4, function (x) {
    return x < 3 ? [0, 0, 0] : [100, 100, 100];
  });
  var energy = sc.computeEnergyMap(buf, null);

  // Far from edge (x=0, y=1): zero gradient
  assert.equal(energy[1 * 6 + 0], 0);
  // Step-edge neighbors (x=2 and x=3) have |dI/dx| = 100 * 3 channels = 300
  assert.equal(energy[1 * 6 + 2], 300);
  assert.equal(energy[1 * 6 + 3], 300);
});

test('DP cumulative minimum seam cost exactness on small pixel grid', function () {
  // 4x3 hand-crafted energy grid
  var energy = new Float64Array([
    10, 2, 8, 9,
    9, 5, 1, 7,
    8, 6, 3, 2
  ]);
  // Optimal path: (row0 col1=2) -> (row1 col2=1) -> (row2 col3=2) => cost = 5
  var res = sc.findVerticalSeam(energy, 4, 3, 'backward', null);
  assert.equal(res.totalCost, 5);
  assert.deepEqual(Array.from(res.seam), [1, 2, 3]);
});

test('8-connected seam path continuity and exact output width/height reduction', function () {
  var buf = sc.generateSampleScene('lighthouse', 64, 48);
  var mask = new Int8Array(64 * 48);

  // Carve 5 vertical seams
  var cur = buf;
  var curMask = mask;
  for (var i = 0; i < 5; i++) {
    var energy = sc.computeEnergyMap(cur, curMask);
    var vRes = sc.findVerticalSeam(energy, cur.width, cur.height, 'backward', cur);
    assert.equal(vRes.seam.length, cur.height);
    for (var y = 1; y < vRes.seam.length; y++) {
      assert.ok(Math.abs(vRes.seam[y] - vRes.seam[y - 1]) <= 1, '8-connected continuity violated');
    }
    var next = sc.removeVerticalSeam(cur, vRes.seam, curMask);
    cur = next.buffer;
    curMask = next.mask;
  }
  assert.equal(cur.width, 59);
  assert.equal(cur.height, 48);

  // Carve 3 horizontal seams
  for (var j = 0; j < 3; j++) {
    var energyH = sc.computeEnergyMap(cur, curMask);
    var hRes = sc.findHorizontalSeam(energyH, cur.width, cur.height);
    assert.equal(hRes.seam.length, cur.width);
    for (var x = 1; x < hRes.seam.length; x++) {
      assert.ok(Math.abs(hRes.seam[x] - hRes.seam[x - 1]) <= 1);
    }
    var nextH = sc.removeHorizontalSeam(cur, hRes.seam, curMask);
    cur = nextH.buffer;
    curMask = nextH.mask;
  }
  assert.equal(cur.width, 59);
  assert.equal(cur.height, 45);
});

test('Keep and Remove protection masks steer seam away from protected region', function () {
  var buf = sc.generateSampleScene('pyramids', 40, 30);
  var mask = new Int8Array(40 * 30);
  // Protect left half (x < 20)
  for (var y = 0; y < 30; y++) {
    for (var x = 0; x < 20; x++) {
      mask[y * 40 + x] = 1;
    }
  }
  var energy = sc.computeEnergyMap(buf, mask);
  var res = sc.findVerticalSeam(energy, 40, 30, 'backward', buf);
  for (var r = 0; r < res.seam.length; r++) {
    assert.ok(res.seam[r] >= 20, 'Seam entered protected keep mask at row ' + r);
  }
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'seam-carving-dp_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'seam-carving-dp_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-seam-carving-dp.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
