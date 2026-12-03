/**
 * three-body-rk4.js
 * 4th-Order Runge-Kutta (RK4) N-body orbital integrator with Figure-8 preset,
 * Euler comparison, and total energy (KE + PE) conservation telemetry.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class NBodySystem {
  constructor(bodies, G = 1.0) {
    this.G = G;
    this.bodies = bodies.map(b => ({ m: b.m, x: b.x, y: b.y, vx: b.vx, vy: b.vy }));
  }

  static figureEight() {
    const vx3 = -0.93240737, vy3 = -0.86473146;
    return new NBodySystem([
      { m: 1, x: 0.97000436, y: -0.24308753, vx: -vx3 / 2, vy: -vy3 / 2 },
      { m: 1, x: -0.97000436, y: 0.24308753, vx: -vx3 / 2, vy: -vy3 / 2 },
      { m: 1, x: 0, y: 0, vx: vx3, vy: vy3 }
    ], 1.0);
  }

  _accels(state) {
    const n = state.length;
    const ax = new Float64Array(n);
    const ay = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = state[j].x - state[i].x;
        const dy = state[j].y - state[i].y;
        const r2 = dx * dx + dy * dy + 1e-12;
        const invR3 = this.G / (r2 * Math.sqrt(r2));
        ax[i] += dx * invR3 * state[j].m;
        ay[i] += dy * invR3 * state[j].m;
        ax[j] -= dx * invR3 * state[i].m;
        ay[j] -= dy * invR3 * state[i].m;
      }
    }
    return { ax, ay };
  }

  stepEuler(dt) {
    const { ax, ay } = this._accels(this.bodies);
    for (let i = 0; i < this.bodies.length; i++) {
      this.bodies[i].x += this.bodies[i].vx * dt;
      this.bodies[i].y += this.bodies[i].vy * dt;
      this.bodies[i].vx += ax[i] * dt;
      this.bodies[i].vy += ay[i] * dt;
    }
  }

  stepRK4(dt) {
    const s0 = this.bodies.map(b => ({ ...b }));
    const deriv = (st) => {
      const { ax, ay } = this._accels(st);
      return st.map((b, i) => ({ x: b.vx, y: b.vy, vx: ax[i], vy: ay[i] }));
    };
    const add = (st, k, h) => st.map((b, i) => ({
      m: b.m, x: b.x + k[i].x * h, y: b.y + k[i].y * h,
      vx: b.vx + k[i].vx * h, vy: b.vy + k[i].vy * h
    }));

    const k1 = deriv(s0);
    const k2 = deriv(add(s0, k1, dt * 0.5));
    const k3 = deriv(add(s0, k2, dt * 0.5));
    const k4 = deriv(add(s0, k3, dt));

    for (let i = 0; i < s0.length; i++) {
      this.bodies[i].x += (dt / 6) * (k1[i].x + 2 * k2[i].x + 2 * k3[i].x + k4[i].x);
      this.bodies[i].y += (dt / 6) * (k1[i].y + 2 * k2[i].y + 2 * k3[i].y + k4[i].y);
      this.bodies[i].vx += (dt / 6) * (k1[i].vx + 2 * k2[i].vx + 2 * k3[i].vx + k4[i].vx);
      this.bodies[i].vy += (dt / 6) * (k1[i].vy + 2 * k2[i].vy + 2 * k3[i].vy + k4[i].vy);
    }
  }

  totalEnergy() {
    let ke = 0, pe = 0;
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      ke += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy);
      for (let j = i + 1; j < n; j++) {
        const o = this.bodies[j];
        const r = Math.hypot(o.x - b.x, o.y - b.y);
        pe -= (this.G * b.m * o.m) / r;
      }
    }
    return ke + pe;
  }
}

class ThreeBodyRK4Lab {
  constructor(containerId = 'three-body-rk4') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NBodySystem, ThreeBodyRK4Lab };
}
if (typeof window !== 'undefined') {
  window.NBodySystem = NBodySystem;
  window.ThreeBodyRK4Lab = ThreeBodyRK4Lab;
}
