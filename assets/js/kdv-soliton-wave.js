(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKdvSolitonWave = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function sech2(x) {
    var e = Math.exp(Math.min(40, Math.max(-40, x)));
    var c = 2 / (e + 1 / e);
    return c * c;
  }

  function createTwoSolitonProfile(n, dx, c1, x1, c2, x2) {
    var u = new Float64Array(n);
    for (var i = 0; i < n; i += 1) {
      var x = i * dx;
      var s1 = 0.5 * c1 * sech2(0.5 * Math.sqrt(c1) * (x - x1));
      var s2 = 0.5 * c2 * sech2(0.5 * Math.sqrt(c2) * (x - x2));
      u[i] = s1 + s2;
    }
    return u;
  }

  function computeInvariants(u, dx) {
    var mass = 0;
    var momentum = 0;
    var peak = 0;
    for (var i = 0; i < u.length; i += 1) {
      mass += u[i] * dx;
      momentum += u[i] * u[i] * dx;
      if (u[i] > peak) peak = u[i];
    }
    return { mass: mass, momentum: momentum, peak: peak };
  }

  function stepZabuskyKruskal(uPrev, uCurr, dx, dt, deltaSq) {
    var n = uCurr.length;
    var uNext = new Float64Array(n);
    var coef1 = dt / (3 * dx);
    var coef3 = (deltaSq * dt) / (dx * dx * dx);

    for (var i = 0; i < n; i += 1) {
      var im2 = (i - 2 + n) % n;
      var im1 = (i - 1 + n) % n;
      var ip1 = (i + 1) % n;
      var ip2 = (i + 2) % n;

      var nonlin = (uCurr[ip1] + uCurr[i] + uCurr[im1]) * (uCurr[ip1] - uCurr[im1]);
      var disp = uCurr[ip2] - 2 * uCurr[ip1] + 2 * uCurr[im1] - uCurr[im2];
      uNext[i] = uPrev[i] - 2 * coef1 * nonlin - coef3 * disp;
    }
    return uNext;
  }

  function simulateKdvCollision(options) {
    var opts = options || {};
    var n = opts.n || 128;
    var L = opts.L || 40;
    var dx = L / n;
    var dt = opts.dt || 0.002;
    var steps = opts.steps || 400;
    var deltaSq = opts.deltaSq || 0.022 * 0.022;

    var u0 = createTwoSolitonProfile(n, dx, 1.6, 10, 0.7, 18);
    var inv0 = computeInvariants(u0, dx);

    var uPrev = new Float64Array(u0);
    var uCurr = new Float64Array(u0);
    for (var s = 0; s < steps; s += 1) {
      var uNext = stepZabuskyKruskal(uPrev, uCurr, dx, dt, deltaSq);
      uPrev = uCurr;
      uCurr = uNext;
    }
    var invEnd = computeInvariants(uCurr, dx);
    return {
      u0: u0,
      uEnd: uCurr,
      dx: dx,
      initialInvariants: inv0,
      finalInvariants: invEnd
    };
  }

  function mountKdvLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'av-kdv-shell';

    var toolbar = document.createElement('div');
    toolbar.className = 'av-kdv-toolbar';
    var stepBtn = document.createElement('button');
    stepBtn.type = 'button';
    stepBtn.className = 'av-kdv-btn';
    stepBtn.textContent = 'Run Collision';
    toolbar.appendChild(stepBtn);

    var canvas = document.createElement('canvas');
    canvas.className = 'av-kdv-canvas';
    canvas.width = 760;
    canvas.height = 320;

    var stats = document.createElement('div');
    stats.className = 'av-kdv-stats';

    wrap.appendChild(toolbar);
    wrap.appendChild(canvas);
    wrap.appendChild(stats);
    container.appendChild(wrap);

    function render() {
      var res = simulateKdvCollision({ steps: 350 });
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var i = 0; i < res.uEnd.length; i += 1) {
        var x = (i / (res.uEnd.length - 1)) * canvas.width;
        var y = canvas.height - 40 - res.uEnd[i] * 180;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      stats.textContent =
        'Mass0: ' + res.initialInvariants.mass.toFixed(4) +
        ' | MassEnd: ' + res.finalInvariants.mass.toFixed(4) +
        ' | Peak: ' + res.finalInvariants.peak.toFixed(3);
    }

    stepBtn.addEventListener('click', render);
    render();
    return { render: render };
  }

  return {
    createTwoSolitonProfile: createTwoSolitonProfile,
    computeInvariants: computeInvariants,
    stepZabuskyKruskal: stepZabuskyKruskal,
    simulateKdvCollision: simulateKdvCollision,
    mountKdvLab: mountKdvLab
  };
}));
