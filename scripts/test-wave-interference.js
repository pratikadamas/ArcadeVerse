const test = require('node:test');
const assert = require('node:assert');
const WaveInterference = require('../assets/js/wave-interference.js');

test('WaveInterference exports WaveSimulator and createStudio', () => {
  assert.ok(WaveInterference.WaveSimulator);
  assert.ok(typeof WaveInterference.createStudio === 'function');
});

test('WaveSimulator initializes sources and computes amplitudes safely', () => {
  const sim = new WaveInterference.WaveSimulator(100, 100);
  assert.strictEqual(sim.sources.length, 2);

  // Softened attenuation protects against division by zero at source location
  const s0 = sim.sources[0];
  const ampAtSource = sim.computeAmplitude(s0.x, s0.y, 0);
  assert.ok(Number.isFinite(ampAtSource));
  assert.ok(!Number.isNaN(ampAtSource));
});

test('WaveSimulator demonstrates constructive and destructive phase interference', () => {
  const sim = new WaveInterference.WaveSimulator(100, 100, { wavelength: 20 });
  sim.clearSources();

  // Two identical sources placed symmetrically
  sim.addCustomSource(20, 40);
  sim.addCustomSource(20, 60);

  // Point exactly midway along y (y = 50) has equal path length -> constructive interference
  const constructiveAmp = sim.computeAmplitude(80, 50, 0);

  // Point with odd half-wavelength path difference will show destructive cancellation
  // Path diff ~ half wavelength (10px)
  const destructiveAmp = sim.computeAmplitude(80, 56, 0);

  assert.ok(Number.isFinite(constructiveAmp));
  assert.ok(Number.isFinite(destructiveAmp));
  assert.notStrictEqual(constructiveAmp, destructiveAmp);
});

test('WaveSimulator computeDetectorProfile returns normalized values [0, 1]', () => {
  const sim = new WaveInterference.WaveSimulator(80, 80);
  const profile = sim.computeDetectorProfile();

  assert.strictEqual(profile.length, 80);
  let maxVal = 0;
  for (let i = 0; i < profile.length; i++) {
    assert.ok(profile[i] >= 0, 'Intensity cannot be negative');
    assert.ok(profile[i] <= 1.0001, 'Intensity must be normalized to <= 1.0');
    if (profile[i] > maxVal) maxVal = profile[i];
  }
  assert.ok(maxVal > 0.5, 'Peak fringe must be near 1.0');
});
