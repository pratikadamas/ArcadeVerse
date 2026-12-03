'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { NBodySystem } = require('../assets/js/three-body-rk4.js');

describe('NBodySystem — RK4 vs Euler energy conservation on Figure-8 orbit', () => {
  it('RK4 has orders of magnitude lower energy drift than Euler', () => {
    const rk4 = NBodySystem.figureEight();
    const euler = NBodySystem.figureEight();
    const e0 = rk4.totalEnergy();

    for (let i = 0; i < 500; i++) {
      rk4.stepRK4(0.005);
      euler.stepEuler(0.005);
    }

    const driftRK4 = Math.abs(rk4.totalEnergy() - e0);
    const driftEuler = Math.abs(euler.totalEnergy() - e0);
    assert.ok(driftRK4 < 1e-6, `RK4 drift too large: ${driftRK4}`);
    assert.ok(driftRK4 < driftEuler * 0.01);
  });
});
