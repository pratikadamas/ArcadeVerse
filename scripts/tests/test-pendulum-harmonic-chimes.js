'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var phc = require('../../features/pendulum-harmonic-chimes_pratikadamas/feature.js');

test('RK4 energy conservation on undamped swings (< 0.1% drift over 1,000 steps)', function () {
  var pendulums = phc.createPendulumArray({
    count: 10,
    mode: 'wave',
    gravity: 9.81,
    initialAngle: 0.45
  });

  var initialEnergy = phc.computeTotalEnergy(pendulums, 9.81);
  assert.ok(initialEnergy > 0);

  for (var step = 0; step < 1000; step++) {
    phc.stepPendulumsRK4(pendulums, 1 / 120, {
      gravity: 9.81,
      coupling: 0,
      damping: 0,
      sustain: false
    });
  }

  var finalEnergy = phc.computeTotalEnergy(pendulums, 9.81);
  var driftRatio = Math.abs(finalEnergy - initialEnergy) / initialEnergy;
  assert.ok(
    driftRatio < 0.001,
    'Expected RK4 energy drift < 0.1%, got ' + (driftRatio * 100).toFixed(6) + '%'
  );
});

test('Harmonic wave period synchronization math', function () {
  var specs = phc.computeHarmonicWaveLengths(12, {
    cycleSec: 60,
    baseOscillations: 24,
    gravity: 9.81,
    mode: 'wave'
  });

  assert.equal(specs.length, 12);
  for (var i = 0; i < specs.length; i++) {
    var cyclesIn60s = 60 / specs[i].period;
    assert.ok(Math.abs(cyclesIn60s - (24 + i)) < 1e-9);
    if (i > 0) {
      assert.ok(specs[i].length < specs[i - 1].length, 'Higher frequency pendulum must be shorter');
    }
  }
});

test('Zero-crossing trigger edge detection prevents double-trigger chatter', function () {
  var pendulums = phc.createPendulumArray({
    count: 8,
    mode: 'wave',
    gravity: 9.81,
    initialAngle: 0.35
  });

  var totalTriggers = 0;
  var simTime = 0;
  var dt = 1 / 120;

  // Simulate 2.5 seconds; pendulum 0 has T = 60/24 = 2.5s (2 nadir crossings in 1 full period)
  for (var s = 0; s < 300; s++) {
    phc.stepPendulumsRK4(pendulums, dt, { gravity: 9.81, coupling: 0, damping: 0, sustain: false });
    simTime += dt;
    var events = phc.detectTriggerEvents([pendulums[0]], 'nadir', simTime, 0.08);
    totalTriggers += events.length;
  }

  assert.equal(totalTriggers, 2, 'Expected exactly 2 nadir crossings in one full period without chatter');
});

test('Inter-pendulum spring coupling transfers energy between neighbors', function () {
  var pendulums = phc.createPendulumArray({ count: 8, initialAngle: 0 });
  // Pull only pendulum 0; pendulum 1 starts at rest with zero energy
  pendulums[0].theta = 0.6;
  assert.equal(phc.computePendulumEnergy(pendulums[1], 9.81), 0);
  for (var s = 0; s < 60; s++) {
    phc.stepPendulumsRK4(pendulums, 1 / 120, { gravity: 9.81, coupling: 2.5, damping: 0, sustain: false });
  }
  assert.ok(phc.computePendulumEnergy(pendulums[1], 9.81) > 1e-4, 'Coupled neighbor should gain energy');
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'pendulum-harmonic-chimes_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'pendulum-harmonic-chimes_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-pendulum-harmonic-chimes.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
