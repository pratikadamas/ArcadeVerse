(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMagnusCurveAero = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeLiftCoeff(spinRate, radius, speed) {
    if (speed <= 1e-4 || Math.abs(spinRate) <= 1e-6) return 0;
    var strouhal = (spinRate * radius) / speed;
    var sign = strouhal >= 0 ? 1 : -1;
    var mag = Math.min(0.65, 0.45 * Math.tanh(Math.abs(strouhal) * 1.8));
    return sign * mag;
  }

  function simulateTrajectory(options) {
    var opts = options || {};
    var v0 = opts.v0 || 28;
    var angleRad = ((opts.angleDeg || 18) * Math.PI) / 180;
    var omega = opts.omega || 0;
    var radius = opts.radius || 0.037;
    var mass = opts.mass || 0.145;
    var rho = 1.225;
    var area = Math.PI * radius * radius;
    var cd = 0.35;
    var g = 9.81;
    var dt = opts.dt || 0.01;
    var steps = opts.steps || 240;

    var state = {
      x: 0,
      y: opts.y0 || 1.5,
      vx: v0 * Math.cos(angleRad),
      vy: v0 * Math.sin(angleRad)
    };
    var path = [{ x: state.x, y: state.y }];
    var e0 = 0.5 * mass * (state.vx * state.vx + state.vy * state.vy) + mass * g * state.y;

    function accel(s) {
      var v = Math.hypot(s.vx, s.vy);
      if (v < 1e-5) return { ax: 0, ay: -g };
      var q = 0.5 * rho * area * v * v;
      var cl = computeLiftCoeff(omega, radius, v);
      var fd = q * cd;
      var fl = q * cl;
      return {
        ax: (-fd * (s.vx / v) - fl * (s.vy / v)) / mass,
        ay: (-fd * (s.vy / v) + fl * (s.vx / v)) / mass - g
      };
    }

    for (var i = 0; i < steps; i += 1) {
      var a1 = accel(state);
      var k1x = state.vx; var k1y = state.vy;
      var s2 = { x: state.x + 0.5 * dt * k1x, y: state.y + 0.5 * dt * k1y, vx: state.vx + 0.5 * dt * a1.ax, vy: state.vy + 0.5 * dt * a1.ay };
      var a2 = accel(s2);
      var s3 = { x: state.x + 0.5 * dt * s2.vx, y: state.y + 0.5 * dt * s2.vy, vx: state.vx + 0.5 * dt * a2.ax, vy: state.vy + 0.5 * dt * a2.ay };
      var a3 = accel(s3);
      var s4 = { x: state.x + dt * s3.vx, y: state.y + dt * s3.vy, vx: state.vx + dt * a3.ax, vy: state.vy + dt * a3.ay };
      var a4 = accel(s4);

      state.x += (dt / 6) * (k1x + 2 * s2.vx + 2 * s3.vx + s4.vx);
      state.y += (dt / 6) * (k1y + 2 * s2.vy + 2 * s3.vy + s4.vy);
      state.vx += (dt / 6) * (a1.ax + 2 * a2.ax + 2 * a3.ax + a4.ax);
      state.vy += (dt / 6) * (a1.ay + 2 * a2.ay + 2 * a3.ay + a4.ay);
      path.push({ x: state.x, y: state.y });
      if (state.y <= 0) break;
    }

    var eEnd = 0.5 * mass * (state.vx * state.vx + state.vy * state.vy) + mass * g * Math.max(0, state.y);
    return {
      path: path,
      finalState: state,
      initialEnergy: e0,
      finalEnergy: eEnd
    };
  }

  function mountMagnusLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'av-mca-shell';

    var toolbar = document.createElement('div');
    toolbar.className = 'av-mca-toolbar';
    var spinInput = document.createElement('input');
    spinInput.type = 'range';
    spinInput.min = '-180';
    spinInput.max = '180';
    spinInput.value = '90';
    toolbar.appendChild(spinInput);

    var canvas = document.createElement('canvas');
    canvas.className = 'av-mca-canvas';
    canvas.width = 760;
    canvas.height = 320;

    wrap.appendChild(toolbar);
    wrap.appendChild(canvas);
    container.appendChild(wrap);

    function render() {
      var ctx = canvas.getContext('2d');
      var res = simulateTrajectory({ omega: Number(spinInput.value) });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      res.path.forEach(function (pt, idx) {
        var px = 20 + pt.x * 12;
        var py = canvas.height - 20 - pt.y * 16;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    spinInput.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    computeLiftCoeff: computeLiftCoeff,
    simulateTrajectory: simulateTrajectory,
    mountMagnusLab: mountMagnusLab
  };
}));
