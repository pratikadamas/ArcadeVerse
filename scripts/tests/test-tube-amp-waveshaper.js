'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ta = require('../../features/tube-amp-waveshaper_pratikadamas/feature.js');

test('Asymmetric triode curve generates measurable H2 even harmonic while symmetric diode produces odd-only', function () {
  var sym = ta.analyzeHarmonicsDFT('diode', 6.0, 256);
  var asym = ta.analyzeHarmonicsDFT('triode', 6.0, 256);

  assert.ok(sym.h3 > 0.05, 'Symmetric tanh should generate strong H3 odd harmonic');
  assert.ok(sym.h2 < 1e-3, 'Symmetric tanh should have ~0 H2 even harmonic, got ' + sym.h2);

  assert.ok(asym.h2 > 0.02, 'Asymmetric triode must generate measurable H2 even harmonic, got ' + asym.h2);
  assert.ok(asym.thdPct > 1.0);
});

test('DC offset blocking removes mean bias from asymmetric transfer outputs', function () {
  var biased = new Float32Array([0.4, 0.6, 0.8, 0.2, 0.5, 0.5]);
  var blocked = ta.removeDCOffset(biased);
  var sum = 0;
  for (var i = 0; i < blocked.length; i++) sum += blocked[i];
  assert.ok(Math.abs(sum / blocked.length) < 1e-6);
});

test('Tone-stack gain monotonicity across Bass, Mid, Treble, and Presence knobs', function () {
  var prev = ta.computeToneStackGains(0, 0, 0, 0);
  for (var k = 1; k <= 10; k++) {
    var cur = ta.computeToneStackGains(k, k, k, k);
    assert.ok(cur.bassDb > prev.bassDb);
    assert.ok(cur.midDb > prev.midDb);
    assert.ok(cur.trebleDb > prev.trebleDb);
    assert.ok(cur.presenceDb > prev.presenceDb);
    prev = cur;
  }
});

test('Karplus-Strong string buffer generates decaying finite audio samples', function () {
  var buf = ta.generateKarplusStrongBuffer(110, 0.5, 44100);
  assert.equal(buf.length, 22050);
  var headEnergy = 0;
  var tailEnergy = 0;
  for (var i = 0; i < 1000; i++) headEnergy += buf[i] * buf[i];
  for (var j = buf.length - 1000; j < buf.length; j++) tailEnergy += buf[j] * buf[j];
  assert.ok(headEnergy > tailEnergy && tailEnergy >= 0);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'tube-amp-waveshaper_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'tube-amp-waveshaper_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-tube-amp-waveshaper.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
