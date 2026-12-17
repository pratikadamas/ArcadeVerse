(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSymplecticVerletBench = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function keplerAccel(x, y, mu) {
    var r2 = x * x + y * y;
    var r = Math.sqrt(r2);
    var denom = Math.max(1e-6, r2 * r);
    return { ax: (-mu * x) / denom, ay: (-mu * y) / denom };
  }

  function keplerEnergy(state, mu) {
    var r = Math.sqrt(state.x * state.x + state.y * state.y);
    var v2 = state.vx * state.vx + state.vy * state.vy;
    return 0.5 * v2 - mu / Math.max(1e-6, r);
  }

  function henonHeilesAccel(x, y) {
    return {
      ax: -x - 2 * x * y,
      ay: -y - (x * x - y * y)
    };
  }

  function henonHeilesEnergy(state) {
    var x = state.x;
    var y = state.y;
    var vx = state.vx;
    var vy = state.vy;
    return 0.5 * (vx * vx + vy * vy) + 0.5 * (x * x + y * y) + x * x * y - (y * y * y) / 3;
  }

  function stepEuler(state, dt, accelFn) {
    var a = accelFn(state.x, state.y);
    return {
      x: state.x + state.vx * dt,
      y: state.y + state.vy * dt,
      vx: state.vx + a.ax * dt,
      vy: state.vy + a.ay * dt
    };
  }

  function stepVelocityVerlet(state, dt, accelFn) {
    var a0 = accelFn(state.x, state.y);
    var nx = state.x + state.vx * dt + 0.5 * a0.ax * dt * dt;
    var ny = state.y + state.vy * dt + 0.5 * a0.ay * dt * dt;
    var a1 = accelFn(nx, ny);
    return {
      x: nx,
      y: ny,
      vx: state.vx + 0.5 * (a0.ax + a1.ax) * dt,
      vy: state.vy + 0.5 * (a0.ay + a1.ay) * dt
    };
  }

  function stepRK4(state, dt, accelFn) {
    function deriv(s) {
      var a = accelFn(s.x, s.y);
      return { dx: s.vx, dy: s.vy, dvx: a.ax, dvy: a.ay };
    }
    var k1 = deriv(state);
    var k2 = deriv({
      x: state.x + 0.5 * dt * k1.dx,
      y: state.y + 0.5 * dt * k1.dy,
      vx: state.vx + 0.5 * dt * k1.dvx,
      vy: state.vy + 0.5 * dt * k1.dvy
    });
    var k3 = deriv({
      x: state.x + 0.5 * dt * k2.dx,
      y: state.y + 0.5 * dt * k2.dy,
      vx: state.vx + 0.5 * dt * k2.dvx,
      vy: state.vy + 0.5 * dt * k2.dvy
    });
    var k4 = deriv({
      x: state.x + dt * k3.dx,
      y: state.y + dt * k3.dy,
      vx: state.vx + dt * k3.dvx,
      vy: state.vy + dt * k3.dvy
    });
    return {
      x: state.x + (dt / 6) * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx),
      y: state.y + (dt / 6) * (k1.dy + 2 * k2.dy + 2 * k3.dy + k4.dy),
      vx: state.vx + (dt / 6) * (k1.dvx + 2 * k2.dvx + 2 * k3.dvx + k4.dvx),
      vy: state.vy + (dt / 6) * (k1.dvy + 2 * k2.dvy + 2 * k3.dvy + k4.dvy)
    };
  }

  function simulateOrbit(initialState, steps, dt, method, system) {
    var mu = 1.0;
    var accelFn = system === 'henon'
      ? henonHeilesAccel
      : function (x, y) { return keplerAccel(x, y, mu); };
    var energyFn = system === 'henon'
      ? henonHeilesEnergy
      : function (s) { return keplerEnergy(s, mu); };
    var stepFn = method === 'euler'
      ? stepEuler
      : method === 'rk4'
        ? stepRK4
        : stepVelocityVerlet;

    var cur = Object.assign({}, initialState);
    var e0 = energyFn(cur);
    var maxDrift = 0;
    var minE = e0;
    var maxE = e0;
    var trajectory = [{ x: cur.x, y: cur.y }];

    for (var i = 0; i < steps; i += 1) {
      cur = stepFn(cur, dt, accelFn);
      var e = energyFn(cur);
      var drift = Math.abs(e - e0);
      if (drift > maxDrift) maxDrift = drift;
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      if (i % 10 === 0) trajectory.push({ x: cur.x, y: cur.y });
    }

    return {
      finalState: cur,
      initialEnergy: e0,
      finalEnergy: energyFn(cur),
      maxEnergyDrift: maxDrift,
      energySpan: maxE - minE,
      trajectory: trajectory
    };
  }

  function mountBench(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'av-svb-shell';

    var toolbar = document.createElement('div');
    toolbar.className = 'av-svb-toolbar';

    var systemSelect = document.createElement('select');
    systemSelect.className = 'av-svb-select';
    systemSelect.innerHTML = '<option value="kepler">Kepler Central Force</option><option value="henon">Henon-Heiles Potential</option>';

    var dtInput = document.createElement('input');
    dtInput.type = 'range';
    dtInput.min = '0.01';
    dtInput.max = '0.08';
    dtInput.step = '0.005';
    dtInput.value = '0.03';

    var runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'av-svb-btn';
    runBtn.textContent = 'Run Comparison';

    toolbar.appendChild(systemSelect);
    toolbar.appendChild(dtInput);
    toolbar.appendChild(runBtn);

    var canvas = document.createElement('canvas');
    canvas.className = 'av-svb-canvas';
    canvas.width = 760;
    canvas.height = 380;

    var stats = document.createElement('div');
    stats.className = 'av-svb-stats';

    wrap.appendChild(toolbar);
    wrap.appendChild(canvas);
    wrap.appendChild(stats);
    container.appendChild(wrap);

    function render() {
      var ctx = canvas.getContext('2d');
      var sys = systemSelect.value;
      var dt = Number(dtInput.value);
      var init = sys === 'henon'
        ? { x: 0.0, y: 0.1, vx: 0.35, vy: 0.05 }
        : { x: 1.0, y: 0.0, vx: 0.0, vy: 0.85 };

      var verlet = simulateOrbit(init, 1200, dt, 'verlet', sys);
      var rk4 = simulateOrbit(init, 1200, dt, 'rk4', sys);
      var euler = simulateOrbit(init, 1200, dt, 'euler', sys);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var cx = canvas.width / 2;
      var cy = canvas.height / 2;
      var scale = sys === 'henon' ? 240 : 110;

      function drawTraj(traj, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        traj.forEach(function (pt, idx) {
          var px = cx + pt.x * scale;
          var py = cy - pt.y * scale;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }

      drawTraj(euler.trajectory, '#f87171');
      drawTraj(rk4.trajectory, '#fbbf24');
      drawTraj(verlet.trajectory, '#38bdf8');

      stats.textContent =
        'Verlet max |dE|: ' + verlet.maxEnergyDrift.toExponential(2) +
        ' | RK4 max |dE|: ' + rk4.maxEnergyDrift.toExponential(2) +
        ' | Euler max |dE|: ' + euler.maxEnergyDrift.toExponential(2);
    }

    runBtn.addEventListener('click', render);
    systemSelect.addEventListener('change', render);
    render();
    return { render: render };
  }

  return {
    keplerAccel: keplerAccel,
    keplerEnergy: keplerEnergy,
    henonHeilesAccel: henonHeilesAccel,
    henonHeilesEnergy: henonHeilesEnergy,
    stepEuler: stepEuler,
    stepVelocityVerlet: stepVelocityVerlet,
    stepRK4: stepRK4,
    simulateOrbit: simulateOrbit,
    mountBench: mountBench
  };
}));
