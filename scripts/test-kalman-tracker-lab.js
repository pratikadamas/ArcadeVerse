'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { KalmanFilter2D } = require('../assets/js/kalman-tracker-lab.js');

describe('KalmanFilter2D — covariance & convergence', () => {
  it('reduces covariance trace after measurement update and maintains symmetry', () => {
    const kf = new KalmanFilter2D(0.05, 9.0);
    kf.predict(1.0);
    const traceBefore = kf.traceP();
    kf.update(10, 20);
    const traceAfter = kf.traceP();
    assert.ok(traceAfter < traceBefore);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        assert.ok(Math.abs(kf.P[i][j] - kf.P[j][i]) < 1e-9);
      }
    }
  });

  it('converges on constant-velocity trajectory', () => {
    const kf = new KalmanFilter2D(0.01, 4.0);
    for (let t = 1; t <= 40; t++) {
      kf.predict(1.0);
      kf.update(t * 2.0, t * 1.5);
    }
    assert.ok(Math.abs(kf.x[2][0] - 2.0) < 0.25);
    assert.ok(Math.abs(kf.x[3][0] - 1.5) < 0.25);
  });
});
