'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ms = require('../../features/midside-goniometer_pratikadamas/feature.js');

test('M/S encode/decode exact invertibility: decode(encode(L, R)) == (L, R)', function () {
  var pairs = [
    [0.8, -0.35],
    [1.0, 1.0],
    [-0.5, 0.5],
    [0.123456, 0.987654]
  ];
  for (var i = 0; i < pairs.length; i++) {
    var l = pairs[i][0];
    var r = pairs[i][1];
    var enc = ms.encodeMidSide(l, r);
    var dec = ms.decodeMidSide(enc.m, enc.s);
    assert.ok(Math.abs(dec.l - l) < 1e-12);
    assert.ok(Math.abs(dec.r - r) < 1e-12);
  }
});

test('Pearson phase correlation exact results: +1 mono, 0 orthogonal, -1 anti-phase', function () {
  var N = 256;
  var sinWave = new Float32Array(N);
  var cosWave = new Float32Array(N);
  var negSin = new Float32Array(N);
  for (var i = 0; i < N; i++) {
    var ang = (2 * Math.PI * 4 * i) / N;
    sinWave[i] = Math.sin(ang);
    cosWave[i] = Math.cos(ang);
    negSin[i] = -sinWave[i];
  }

  assert.ok(Math.abs(ms.computePearsonCorrelation(sinWave, sinWave) - 1.0) < 1e-6);
  assert.ok(Math.abs(ms.computePearsonCorrelation(sinWave, cosWave)) < 1e-6);
  assert.ok(Math.abs(ms.computePearsonCorrelation(sinWave, negSin) - -1.0) < 1e-6);
});

test('Stereo width scaling and solo Mid/Side invariants', function () {
  var L = new Float32Array([0.8, -0.4, 0.6, -0.2]);
  var R = new Float32Array([0.2, 0.4, -0.6, 0.8]);

  // Width 0% collapses to pure mono (L == R, correlation +1)
  var monoRes = ms.processMidSideBuffer(L, R, { midGain: 1.0, sideGain: 0.0 });
  for (var i = 0; i < L.length; i++) {
    assert.ok(Math.abs(monoRes.outL[i] - monoRes.outR[i]) < 1e-6);
  }
  assert.ok(Math.abs(monoRes.correlation - 1.0) < 1e-5);

  // Solo Side produces anti-phase output (L == -R, correlation -1)
  var sideRes = ms.processMidSideBuffer(L, R, { soloSide: true });
  for (var j = 0; j < L.length; j++) {
    assert.ok(Math.abs(sideRes.outL[j] + sideRes.outR[j]) < 1e-6);
  }
  assert.ok(Math.abs(sideRes.correlation - -1.0) < 1e-5);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'midside-goniometer_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'midside-goniometer_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-midside-goniometer.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
