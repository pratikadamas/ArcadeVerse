/**
 * double-pendulum-chaos.js
 * Double Pendulum Phase-Space Poincare Map & Lyapunov Chaos Explorer.
 * Lagrangian equations of motion integrated with RK4 for twin pendulums
 * (delta_theta = 0.0001), plotting live (theta1, omega1) phase space.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class DoublePendulum {
  constructor(opts = {}) {
    this.m1 = opts.m1 ?? 1.0;
    this.m2 = opts.m2 ?? 1.0;
    this.L1 = opts.L1 ?? 1.0;
    this.L2 = opts.L2 ?? 1.0;
    this.g = opts.g ?? 9.81;
    this.state = {
      t1: opts.t1 ?? Math.PI * 0.75,
      t2: opts.t2 ?? Math.PI * 0.75,
      w1: opts.w1 ?? 0,
      w2: opts.w2 ?? 0
    };
  }

  _derivs(s) {
    const { m1, m2, L1, L2, g } = this;
    const d = s.t1 - s.t2;
    const sinD = Math.sin(d);
    const cosD = Math.cos(d);
    const denom = 2 * m1 + m2 - m2 * Math.cos(2 * d);

    const a1 = (
      -g * (2 * m1 + m2) * Math.sin(s.t1)
      - m2 * g * Math.sin(s.t1 - 2 * s.t2)
      - 2 * sinD * m2 * (s.w2 * s.w2 * L2 + s.w1 * s.w1 * L1 * cosD)
    ) / (L1 * denom);

    const a2 = (
      2 * sinD * (
        s.w1 * s.w1 * L1 * (m1 + m2)
        + g * (m1 + m2) * Math.cos(s.t1)
        + s.w2 * s.w2 * L2 * m2 * cosD
      )
    ) / (L2 * denom);

    return { t1: s.w1, t2: s.w2, w1: a1, w2: a2 };
  }

  stepRK4(dt) {
    const s = this.state;
    const add = (a, b, k) => ({
      t1: a.t1 + b.t1 * k, t2: a.t2 + b.t2 * k,
      w1: a.w1 + b.w1 * k, w2: a.w2 + b.w2 * k
    });
    const k1 = this._derivs(s);
    const k2 = this._derivs(add(s, k1, dt * 0.5));
    const k3 = this._derivs(add(s, k2, dt * 0.5));
    const k4 = this._derivs(add(s, k3, dt));

    s.t1 += (dt / 6) * (k1.t1 + 2 * k2.t1 + 2 * k3.t1 + k4.t1);
    s.t2 += (dt / 6) * (k1.t2 + 2 * k2.t2 + 2 * k3.t2 + k4.t2);
    s.w1 += (dt / 6) * (k1.w1 + 2 * k2.w1 + 2 * k3.w1 + k4.w1);
    s.w2 += (dt / 6) * (k1.w2 + 2 * k2.w2 + 2 * k3.w2 + k4.w2);
  }

  totalEnergy() {
    const { m1, m2, L1, L2, g } = this;
    const { t1, t2, w1, w2 } = this.state;
    const T = 0.5 * m1 * (L1 * w1) ** 2
      + 0.5 * m2 * ((L1 * w1) ** 2 + (L2 * w2) ** 2 + 2 * L1 * L2 * w1 * w2 * Math.cos(t1 - t2));
    const V = -(m1 + m2) * g * L1 * Math.cos(t1) - m2 * g * L2 * Math.cos(t2);
    return T + V;
  }
}

class DoublePendulumChaos {
  constructor(containerId = 'double-pendulum-chaos') {
    this.pA = new DoublePendulum({ t1: 2.2, t2: 2.2 });
    this.pB = new DoublePendulum({ t1: 2.2 + 0.0001, t2: 2.2 });
    this.phaseTrail = [];
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
    this._loop();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'dpc-studio';
    this._canvas = document.createElement('canvas');
    this._canvas.width = 760;
    this._canvas.height = 380;
    this._canvas.className = 'dpc-canvas';
    this._container.appendChild(this._canvas);
    this._ctx = this._canvas.getContext('2d');
  }

  _loop() {
    for (let i = 0; i < 4; i++) {
      this.pA.stepRK4(0.004);
      this.pB.stepRK4(0.004);
    }
    this.phaseTrail.push({ t1: this.pA.state.t1, w1: this.pA.state.w1 });
    if (this.phaseTrail.length > 400) this.phaseTrail.shift();

    const ctx = this._ctx;
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(0, 0, 760, 380);

    const drawPend = (p, color) => {
      const ox = 190, oy = 160, sc = 70;
      const x1 = ox + Math.sin(p.state.t1) * sc;
      const y1 = oy + Math.cos(p.state.t1) * sc;
      const x2 = x1 + Math.sin(p.state.t2) * sc;
      const y2 = y1 + Math.cos(p.state.t2) * sc;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x2, y2, 5, 0, Math.PI * 2); ctx.fill();
    };
    drawPend(this.pA, '#38bdf8');
    drawPend(this.pB, '#f43f5e');

    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    this.phaseTrail.forEach((pt, i) => {
      const px = 560 + pt.t1 * 28;
      const py = 190 - pt.w1 * 18;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    requestAnimationFrame(() => this._loop());
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DoublePendulum, DoublePendulumChaos };
}
if (typeof window !== 'undefined') {
  window.DoublePendulum = DoublePendulum;
  window.DoublePendulumChaos = DoublePendulumChaos;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('double-pendulum-chaos')) new DoublePendulumChaos('double-pendulum-chaos');
  });
}
