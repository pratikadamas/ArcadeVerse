/**
 * Gyroscope Precession & Nutation Euler-Angle Lab
 * Pure Vanilla JS + Canvas 2D RK4 solver for symmetric-top Euler equations
 * with gravity torque, precession rate Omega_p ~ tau / (I3 * omega3),
 * and torque-free energy conservation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GyroscopePrecessionLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createGyroState(options) {
    const opts = options || {};
    return {
      theta: opts.theta !== undefined ? opts.theta : 0.45,
      phi: opts.phi !== undefined ? opts.phi : 0,
      psi: opts.psi !== undefined ? opts.psi : 0,
      thetaDot: opts.thetaDot !== undefined ? opts.thetaDot : 0,
      phiDot: opts.phiDot !== undefined ? opts.phiDot : 0,
      spin: opts.spin !== undefined ? opts.spin : 30.0,
      I1: opts.I1 !== undefined ? opts.I1 : 1.2,
      I3: opts.I3 !== undefined ? opts.I3 : 0.8,
      mgl: opts.mgl !== undefined ? opts.mgl : 4.5
    };
  }

  function computeEnergy(state) {
    const sinT = Math.sin(state.theta);
    const cosT = Math.cos(state.theta);
    const omega3 = state.spin;
    const ke =
      0.5 * state.I1 * (state.thetaDot * state.thetaDot + state.phiDot * state.phiDot * sinT * sinT) +
      0.5 * state.I3 * omega3 * omega3;
    const pe = state.mgl * cosT;
    return ke + pe;
  }

  function theoreticalPrecessionRate(state) {
    if (Math.abs(state.spin) < 1e-6 || state.I3 < 1e-9) return 0;
    return state.mgl / (state.I3 * state.spin);
  }

  function derivatives(s) {
    const sinT = Math.sin(s.theta);
    const cosT = Math.cos(s.theta);
    const safeSin = Math.abs(sinT) < 1e-5 ? (sinT >= 0 ? 1e-5 : -1e-5) : sinT;
    const L3 = s.I3 * s.spin;

    const thetaDDot =
      (s.I1 * s.phiDot * s.phiDot * sinT * cosT - L3 * s.phiDot * sinT + s.mgl * sinT) / s.I1;

    const phiDDot =
      (L3 * s.thetaDot - 2 * s.I1 * s.phiDot * s.thetaDot * cosT) / (s.I1 * safeSin);

    const psiDot = s.spin - s.phiDot * cosT;

    return {
      theta: s.thetaDot,
      phi: s.phiDot,
      psi: psiDot,
      thetaDot: thetaDDot,
      phiDot: phiDDot
    };
  }

  function stepRK4(state, dt) {
    function add(s, k, h) {
      return {
        theta: s.theta + h * k.theta,
        phi: s.phi + h * k.phi,
        psi: s.psi + h * k.psi,
        thetaDot: s.thetaDot + h * k.thetaDot,
        phiDot: s.phiDot + h * k.phiDot,
        spin: s.spin,
        I1: s.I1,
        I3: s.I3,
        mgl: s.mgl
      };
    }

    const k1 = derivatives(state);
    const k2 = derivatives(add(state, k1, 0.5 * dt));
    const k3 = derivatives(add(state, k2, 0.5 * dt));
    const k4 = derivatives(add(state, k3, dt));

    return {
      theta: state.theta + (dt / 6) * (k1.theta + 2 * k2.theta + 2 * k3.theta + k4.theta),
      phi: state.phi + (dt / 6) * (k1.phi + 2 * k2.phi + 2 * k3.phi + k4.phi),
      psi: state.psi + (dt / 6) * (k1.psi + 2 * k2.psi + 2 * k3.psi + k4.psi),
      thetaDot: state.thetaDot + (dt / 6) * (k1.thetaDot + 2 * k2.thetaDot + 2 * k3.thetaDot + k4.thetaDot),
      phiDot: state.phiDot + (dt / 6) * (k1.phiDot + 2 * k2.phiDot + 2 * k3.phiDot + k4.phiDot),
      spin: state.spin,
      I1: state.I1,
      I3: state.I3,
      mgl: state.mgl
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'gyro-lab-shell';

    const header = document.createElement('div');
    header.className = 'gyro-lab-header';
    header.innerHTML = '<h2>Gyroscope Precession &amp; Nutation Lab</h2><p>RK4 Symmetric-Top Euler Equations</p>';

    const controls = document.createElement('div');
    controls.className = 'gyro-lab-controls';
    controls.innerHTML =
      '<button type="button" data-action="step">Step</button>' +
      '<button type="button" data-action="reset">Reset</button>' +
      '<span class="gyro-status" data-role="status">Precession: 0.00 rad/s</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    canvas.className = 'gyro-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    let state = createGyroState();
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.55;
      const len = 110;
      const ax = Math.sin(state.theta) * Math.cos(state.phi) * len;
      const ay = -Math.cos(state.theta) * len;

      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + ax, cy + ay);
      ctx.stroke();

      ctx.fillStyle = '#f0883e';
      ctx.beginPath();
      ctx.arc(cx + ax * 0.75, cy + ay * 0.75, 16, 0, 2 * Math.PI);
      ctx.fill();

      statusEl.textContent = 'Omega_p: ' + theoreticalPrecessionRate(state).toFixed(3) + ' rad/s';
    }

    controls.addEventListener('click', function (e) {
      const action = e.target && e.target.getAttribute('data-action');
      if (action === 'reset') state = createGyroState();
      else if (action === 'step') {
        for (let i = 0; i < 10; i++) state = stepRK4(state, 0.005);
      }
      render();
    });

    render();
    return { render: render };
  }

  return {
    createGyroState: createGyroState,
    computeEnergy: computeEnergy,
    theoreticalPrecessionRate: theoreticalPrecessionRate,
    stepRK4: stepRK4,
    initUI: initUI
  };
}));
