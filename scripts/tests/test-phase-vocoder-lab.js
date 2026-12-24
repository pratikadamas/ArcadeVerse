'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var pv = require('../../features/phase-vocoder-lab_pratikadamas/feature.js');

test('Radix-2 FFT/IFFT round-trip reconstruction accuracy (RMSE < 1e-6)', function () {
  var N = 512;
  var real = new Float64Array(N);
  var imag = new Float64Array(N);
  for (var i = 0; i < N; i++) {
    real[i] = Math.sin((2 * Math.PI * 7 * i) / N) + 0.5 * Math.cos((2 * Math.PI * 19 * i) / N);
    imag[i] = 0.25 * Math.sin((2 * Math.PI * 3 * i) / N);
  }

  var freq = pv.fft(real, imag);
  var recon = pv.ifft(freq.real, freq.imag);

  var errSq = 0;
  for (var k = 0; k < N; k++) {
    var dr = recon.real[k] - real[k];
    var di = recon.imag[k] - imag[k];
    errSq += dr * dr + di * di;
  }
  var rmse = Math.sqrt(errSq / N);
  assert.ok(rmse < 1e-6, 'Expected RMSE < 1e-6, got ' + rmse);
});

test('Hann Constant-Overlap-Add (COLA) unity sum invariant at 50% overlap', function () {
  var N = 256;
  var hop = N / 2;
  var hann = pv.createHannWindow(N);
  var totalLen = N * 4;
  var sum = new Float64Array(totalLen);

  for (var start = 0; start + N <= totalLen; start += hop) {
    for (var i = 0; i < N; i++) {
      sum[start + i] += hann[i];
    }
  }

  for (var idx = hop; idx < totalLen - hop; idx++) {
    assert.ok(Math.abs(sum[idx] - 1.0) < 1e-9, 'COLA sum deviated from 1.0 at ' + idx + ': ' + sum[idx]);
  }
});

test('Phase-unwrapping principal-argument wraps into [-PI, PI]', function () {
  var angles = [-10, -Math.PI * 3.2, -Math.PI, 0, Math.PI, Math.PI * 2.7, 25.4];
  for (var i = 0; i < angles.length; i++) {
    var w = pv.wrapPhase(angles[i]);
    assert.ok(w >= -Math.PI - 1e-12 && w <= Math.PI + 1e-12, 'Out of bounds: ' + w);
  }
});

test('Phase Vocoder independent tempo stretch and pitch shift produce finite output', function () {
  var src = pv.generateSourceWaveform('arpeggio', 22050, 0.5);
  var slow = pv.processAudioBuffer(src, { mode: 'vocoder', fftSize: 512, tempo: 0.5, semitones: 4 });
  assert.ok(slow.samples.length > src.length * 1.5);
  for (var i = 0; i < slow.samples.length; i++) {
    assert.ok(Number.isFinite(slow.samples[i]));
  }
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'phase-vocoder-lab_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'phase-vocoder-lab_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-phase-vocoder-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
