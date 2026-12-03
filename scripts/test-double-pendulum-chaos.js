'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DoublePendulum } = require('../assets/js/double-pendulum-chaos.js');

describe('DoublePendulum — RK4 energy conservation', () => {
  it('conserves total mechanical energy (T + V) under zero damping', () => {
    const dp = new DoublePendulum({ t1: 1.8, t2: 2.1, w1: 0, w2: 0 });
    const e0 = dp.totalEnergy();
    for (let i = 0; i < 1000; i++) dp.stepRK4(0.002);
    const e1 = dp.totalEnergy();
    assert.ok(Math.abs(e1 - e0) < 1e-4, `Energy drifted from ${e0} to ${e1}`);
  });
});
