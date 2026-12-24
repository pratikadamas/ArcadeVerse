'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var scmp = require('../../features/sidechain-compressor-lab_pratikadamas/feature.js');

test('Static gain-reduction math: threshold -12dB, ratio 4:1, input 0dB -> -9dB GR', function () {
  var gr = scmp.computeGainReductionDb(0, -12, 4, 0);
  assert.ok(Math.abs(gr - -9) < 1e-9, 'Expected -9 dB GR, got ' + gr);

  // Below threshold: 0 dB GR
  assert.equal(scmp.computeGainReductionDb(-20, -12, 4, 0), 0);
});

test('Soft-knee continuity at threshold boundaries', function () {
  var thresh = -12;
  var ratio = 4;
  var knee = 8; // transition over [-16, -8]

  var leftIn = scmp.computeGainReductionDb(-16.0001, thresh, ratio, knee);
  var leftBoundary = scmp.computeGainReductionDb(-16.0, thresh, ratio, knee);
  assert.ok(Math.abs(leftIn - leftBoundary) < 1e-4);

  var rightBoundary = scmp.computeGainReductionDb(-8.0, thresh, ratio, knee);
  var rightOut = scmp.computeGainReductionDb(-7.9999, thresh, ratio, knee);
  assert.ok(Math.abs(rightBoundary - rightOut) < 1e-4);

  // At exact threshold, soft knee already applies smooth partial compression (< 0)
  var atThresh = scmp.computeGainReductionDb(thresh, thresh, ratio, knee);
  assert.ok(atThresh < 0 && atThresh > -3);
});

test('Exponential attack and release time-constant convergence', function () {
  var sr = 1000; // 1 sample = 1 ms
  var program = new Float32Array(120).fill(0.5);
  var key = new Float32Array(120);
  // Step key from 0 to 1.0 for samples 0..49, then drop to 0 for 50..119
  for (var i = 0; i < 50; i++) key[i] = 1.0;

  var res = scmp.processCompressorBuffer(program, key, {
    sampleRate: sr,
    thresholdDb: -12,
    ratio: 4,
    kneeDb: 0,
    attackMs: 10,
    releaseMs: 30,
    wetMix: 1.0,
    autoMakeup: false
  });

  // After ~5 time constants (49ms), attack should converge close to -9 dB GR
  assert.ok(res.grHistoryDb[49] < -8.5, 'Attack did not converge: ' + res.grHistoryDb[49]);
  // After release, GR recovers back toward 0 dB
  assert.ok(res.grHistoryDb[119] > res.grHistoryDb[49] + 5, 'Release did not recover');
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'sidechain-compressor-lab_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'sidechain-compressor-lab_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-sidechain-compressor-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
