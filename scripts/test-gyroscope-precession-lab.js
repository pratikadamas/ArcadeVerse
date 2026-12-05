const test = require('node:test');
const assert = require('node:assert/strict');
const Gyro = require('../assets/js/gyroscope-precession-lab.js');

test('torque-free gyroscope conserves total mechanical energy under RK4', () => {
  let state = Gyro.createGyroState({ mgl: 0, theta: 0.5, thetaDot: 0.3, phiDot: 0.4, spin: 25 });
  const e0 = Gyro.computeEnergy(state);
  for (let i = 0; i < 400; i++) {
    state = Gyro.stepRK4(state, 0.002);
  }
  const e1 = Gyro.computeEnergy(state);
  assert.ok(Math.abs(e1 - e0) < 1e-4, `Energy drifted from ${e0} to ${e1}`);
});

test('steady precession rate matches tau / (I3 * omega3)', () => {
  const omegaP = Gyro.theoreticalPrecessionRate(Gyro.createGyroState({ mgl: 4.5, I3: 0.8, spin: 30 }));
  assert.ok(Math.abs(omegaP - 4.5 / (0.8 * 30)) < 1e-9);

  let state = Gyro.createGyroState({ mgl: 4.5, I3: 0.8, spin: 30, phiDot: omegaP });
  for (let i = 0; i < 200; i++) {
    state = Gyro.stepRK4(state, 0.002);
  }
  assert.ok(state.phi > 0, 'Gyroscope should precess forward in phi');
});
