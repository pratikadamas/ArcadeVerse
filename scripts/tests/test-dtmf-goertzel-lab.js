'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var dtmf = require('../../features/dtmf-goertzel-lab_pratikadamas/feature.js');

var ALL_DIGITS = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];

test('All 16 DTMF digits round-trip cleanly under quiet and 6 dB AWGN noise', function () {
  for (var i = 0; i < ALL_DIGITS.length; i++) {
    var d = ALL_DIGITS[i];
    var cleanBuf = dtmf.synthesizeDtmfBlock(d, { sampleRate: 8000, blockSize: 400 });
    var cleanRes = dtmf.decodeDtmfBlock(cleanBuf, 8000);
    assert.equal(cleanRes.valid, true, 'Clean decode failed for ' + d);
    assert.equal(cleanRes.digit, d);

    var noisyBuf = dtmf.synthesizeDtmfBlock(d, {
      sampleRate: 8000,
      blockSize: 400,
      snrDb: 6,
      humAmp: 0.1,
      seed: 100 + i
    });
    var noisyRes = dtmf.decodeDtmfBlock(noisyBuf, 8000);
    assert.equal(noisyRes.valid, true, '6 dB SNR decode failed for ' + d);
    assert.equal(noisyRes.digit, d);
  }
});

test('Twist rejection on unbalanced bogus tones', function () {
  // High tone 25x weaker than low tone (> 27 dB twist)
  var unbalanced = dtmf.synthesizeDtmfBlock('5', {
    sampleRate: 8000,
    blockSize: 400,
    ampLow: 0.9,
    ampHigh: 0.03
  });
  var res = dtmf.decodeDtmfBlock(unbalanced, 8000);
  assert.equal(res.valid, false);
  assert.equal(res.reason, 'TWIST_REJECTED');
});

test('Silence and broadband white noise false-positive rejection', function () {
  var silence = new Float32Array(400);
  var resSilence = dtmf.decodeDtmfBlock(silence, 8000);
  assert.equal(resSilence.valid, false);
  assert.equal(resSilence.reason, 'SILENCE');

  // Broadband noise (no digit)
  var noise = new Float32Array(400);
  var seed = 9999;
  for (var i = 0; i < noise.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    noise[i] = (seed / 4294967296) * 1.4 - 0.7;
  }
  var resNoise = dtmf.decodeDtmfBlock(noise, 8000);
  assert.equal(resNoise.valid, false);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'dtmf-goertzel-lab_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'dtmf-goertzel-lab_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-dtmf-goertzel-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
