/**
 * Unit tests for Standing Wave Lab (scripts/test-standing-wave-lab.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const Wave = require('../assets/js/standing-wave-lab.js');

test('Fixed boundary condition pinning', (t) => {
  const sys = Wave.createStringSystem(50, 400, 1.0, 0.0, 'fixed-fixed');
  Wave.pluckString(sys, 0.5, 30);

  // Both ends should be strictly 0
  assert.strictEqual(sys.nodes[0].y, 0, 'Left end pinned at 0');
  assert.strictEqual(sys.nodes[sys.N - 1].y, 0, 'Right end pinned at 0');

  // Step forward multiple cycles
  for (let s = 0; s < 50; s++) {
    Wave.stepStringVerlet(sys, 0.01);
  }

  assert.strictEqual(sys.nodes[0].y, 0, 'Left end remains pinned after stepping');
  assert.strictEqual(sys.nodes[sys.N - 1].y, 0, 'Right end remains pinned after stepping');
});

test('Pure sine mode orthogonality in Fourier amplitude extraction', (t) => {
  const sys = Wave.createStringSystem(101, 400, 1.0, 0.0, 'fixed-fixed');
  const targetMode = 3;
  const targetAmp = 25;

  // Initialize strictly with mode 3: y_i = targetAmp * sin(3 * pi * x_i)
  for (let i = 0; i < sys.N; i++) {
    const xNorm = i / (sys.N - 1);
    sys.nodes[i].y = targetAmp * Math.sin(targetMode * Math.PI * xNorm);
  }

  const harmonics = Wave.computeHarmonicAmplitudes(sys, 6);

  // Mode 3 should dominate and match targetAmp
  assert.ok(Math.abs(harmonics[2].amplitude - targetAmp) < 1.0, 'Mode 3 should equal target amplitude');

  // Orthogonal modes should be near zero
  for (let m = 0; m < 6; m++) {
    if (m !== 2) {
      assert.ok(harmonics[m].amplitude < 1.0, `Mode ${m + 1} should be near zero due to orthogonality`);
    }
  }
});

test('Energy conservation in undamped system', (t) => {
  const sys = Wave.createStringSystem(60, 300, 1.0, 0.0, 'fixed-fixed'); // damping = 0
  Wave.pluckString(sys, 0.5, 20);

  const initialE = Wave.computeTotalEnergy(sys);
  assert.ok(initialE.total > 0, 'Initial energy is non-zero');

  // Step through 100 iterations
  for (let i = 0; i < 100; i++) {
    Wave.stepStringVerlet(sys, 0.005);
  }

  const finalE = Wave.computeTotalEnergy(sys);
  // Verlet symplectic integrator should preserve energy within tight tolerance
  const energyDrift = Math.abs(finalE.total - initialE.total) / initialE.total;
  assert.ok(energyDrift < 0.05, `Energy conserved with drift < 5%: ${energyDrift}`);
});
