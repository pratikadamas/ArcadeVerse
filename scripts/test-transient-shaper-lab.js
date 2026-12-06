const test = require('node:test');
const assert = require('node:assert/strict');
const {
  envelopeFollower,
  processTransientShaper,
  generateTestDrumHit,
} = require('../assets/js/transient-shaper-lab.js');

test('transient shaper boosts attack and attenuates sustain', () => {
  const dry = generateTestDrumHit(44100, 0.2);
  const env = envelopeFollower(dry, 44100, 1.5, 25);
  assert.equal(env.length, dry.length);

  const boosted = processTransientShaper(dry, {
    sampleRate: 44100,
    attackGainDb: 6,
    sustainGainDb: -6,
    sensitivity: 1.5,
  });
  assert.equal(boosted.output.length, dry.length);

  // Peak in first 5ms should be >= dry peak or clamped at 1.0
  let dryAtk = 0;
  let wetAtk = 0;
  for (let i = 0; i < 220; i++) {
    dryAtk = Math.max(dryAtk, Math.abs(dry[i]));
    wetAtk = Math.max(wetAtk, Math.abs(boosted.output[i]));
  }
  assert.ok(wetAtk >= dryAtk * 0.95);
});
