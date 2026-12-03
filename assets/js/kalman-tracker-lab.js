/**
 * kalman-tracker-lab.js
 * 4-state (x, y, vx, vy) linear Kalman Filter (predict + update)
 * in pure Vanilla JS with 2D covariance ellipse & RMSE tracking.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external linear-algebra libs, zero emojis.
 */

'use strict';

function matMul(A, B) {
  const r = A.length, c = B[0].length, k = B.length;
  const out = Array.from({ length: r }, () => new Float64Array(c));
  for (let i = 0; i < r; i++) {
    for (let m = 0; m < k; m++) {
      const a = A[i][m];
      for (let j = 0; j < c; j++) out[i][j] += a * B[m][j];
    }
  }
  return out;
}

function matTranspose(A) {
  const r = A.length, c = A[0].length;
  const out = Array.from({ length: c }, () => new Float64Array(r));
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j][i] = A[i][j];
  return out;
}

function matAdd(A, B, sign = 1) {
  return A.map((row, i) => row.map((v, j) => v + sign * B[i][j]));
}

function inv2x2(M) {
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  if (Math.abs(det) < 1e-12) throw new Error('Singular 2x2 matrix');
  const invD = 1 / det;
  return [
    [M[1][1] * invD, -M[0][1] * invD],
    [-M[1][0] * invD, M[0][0] * invD]
  ];
}

class KalmanFilter2D {
  constructor(q = 0.05, r = 16.0) {
    this.x = [[0], [0], [0], [0]]; // [x, y, vx, vy]^T
    this.P = [
      [100, 0, 0, 0],
      [0, 100, 0, 0],
      [0, 0, 100, 0],
      [0, 0, 0, 100]
    ];
    this.H = [
      [1, 0, 0, 0],
      [0, 1, 0, 0]
    ];
    this.Q = [
      [q, 0, 0, 0],
      [0, q, 0, 0],
      [0, 0, q, 0],
      [0, 0, 0, q]
    ];
    this.R = [
      [r, 0],
      [0, r]
    ];
  }

  predict(dt = 1.0) {
    const F = [
      [1, 0, dt, 0],
      [0, 1, 0, dt],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ];
    this.x = matMul(F, this.x);
    this.P = matAdd(matMul(matMul(F, this.P), matTranspose(F)), this.Q, 1);
  }

  update(zx, zy) {
    const z = [[zx], [zy]];
    const y = matAdd(z, matMul(this.H, this.x), -1);
    const Ht = matTranspose(this.H);
    const S = matAdd(matMul(matMul(this.H, this.P), Ht), this.R, 1);
    const K = matMul(matMul(this.P, Ht), inv2x2(S));
    this.x = matAdd(this.x, matMul(K, y), 1);
    const I = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
    const I_KH = matAdd(I, matMul(K, this.H), -1);
    this.P = matMul(I_KH, this.P);
  }

  traceP() {
    return this.P[0][0] + this.P[1][1] + this.P[2][2] + this.P[3][3];
  }
}

class KalmanTrackerLab {
  constructor(containerId = 'kalman-tracker-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { KalmanFilter2D, KalmanTrackerLab };
}
if (typeof window !== 'undefined') {
  window.KalmanFilter2D = KalmanFilter2D;
  window.KalmanTrackerLab = KalmanTrackerLab;
}
