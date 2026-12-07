'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ksl = require('../assets/js/kuramoto-sync-lab.js');

test('Order parameter r stays strictly within [0, 1] and detects coherent vs incoherent states', function () {
  var coherent = new Float64Array([1.2, 1.2, 1.2, 1.2]);
  var op1 = ksl.computeOrderParameter(coherent);
  assert.ok(Math.abs(op1.r - 1.0) < 1e-9);

  var cancelled = new Float64Array([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]);
  var op0 = ksl.computeOrderParameter(cancelled);
  assert.ok(op0.r >= 0 && op0.r < 1e-9);
});

test('Full synchronization emerges at high coupling K > K_c', function () {
  var net = ksl.createKuramotoNetwork({ count: 32, omegaSpread: 0.8, topology: 'all', seed: 42 });
  var op = ksl.computeOrderParameter(net.phases);
  assert.ok(op.r < 0.6, 'Initial random phases should not be synchronized');

  for (var step = 0; step < 300; step++) {
    op = ksl.stepKuramotoRK4(net, 0.04, 4.0);
    assert.ok(op.r >= 0 && op.r <= 1);
  }
  assert.ok(op.r > 0.92, 'Expected synchronization r > 0.92 at K=4.0, got ' + op.r);
});

test('Chimera ring topology integrates cleanly with finite phases', function () {
  var ring = ksl.createKuramotoNetwork({ count: 24, omegaSpread: 0.5, topology: 'ring', phaseLag: 1.1 });
  var op = null;
  for (var s = 0; s < 50; s++) {
    op = ksl.stepKuramotoRK4(ring, 0.03, 2.0);
  }
  assert.ok(op.r >= 0 && op.r <= 1);
  for (var i = 0; i < ring.count; i++) {
    assert.ok(Number.isFinite(ring.phases[i]));
  }
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'kuramoto-sync-lab.js'),
    path.join(__dirname, '..', 'assets', 'css', 'kuramoto-sync-lab.css'),
    path.join(__dirname, 'test-kuramoto-sync-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
