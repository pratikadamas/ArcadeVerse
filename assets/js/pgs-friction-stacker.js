(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePgsFrictionStacker = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function solvePgsContacts(contacts, iterations, mu) {
    var iters = iterations || 20;
    var friction = typeof mu === 'number' ? mu : 0.45;
    var state = contacts.map(function (c) {
      return {
        invMass: c.invMass || 1.0,
        vn: c.vn || 0,
        vt: c.vt || 0,
        lambdaN: 0,
        lambdaT: 0
      };
    });

    for (var it = 0; it < iters; it += 1) {
      for (var i = 0; i < state.length; i += 1) {
        var c = state[i];
        var dLambdaN = -c.vn / Math.max(1e-6, c.invMass);
        var nextN = Math.max(0, c.lambdaN + dLambdaN);
        var appliedN = nextN - c.lambdaN;
        c.lambdaN = nextN;
        c.vn += appliedN * c.invMass;

        var dLambdaT = -c.vt / Math.max(1e-6, c.invMass);
        var maxT = friction * c.lambdaN;
        var nextT = Math.max(-maxT, Math.min(maxT, c.lambdaT + dLambdaT));
        var appliedT = nextT - c.lambdaT;
        c.lambdaT = nextT || 0;
        c.vt += appliedT * c.invMass;
      }
    }

    return state;
  }

  function mountPgsStacker(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';

    var wrap = document.createElement('div');
    wrap.className = 'av-pgs-shell';

    var toolbar = document.createElement('div');
    toolbar.className = 'av-pgs-toolbar';
    var muInput = document.createElement('input');
    muInput.type = 'range';
    muInput.min = '0.05';
    muInput.max = '1.0';
    muInput.step = '0.05';
    muInput.value = '0.45';
    toolbar.appendChild(muInput);

    var canvas = document.createElement('canvas');
    canvas.className = 'av-pgs-canvas';
    canvas.width = 760;
    canvas.height = 320;

    var stats = document.createElement('div');
    stats.className = 'av-pgs-stats';

    wrap.appendChild(toolbar);
    wrap.appendChild(canvas);
    wrap.appendChild(stats);
    container.appendChild(wrap);

    function render() {
      var mu = Number(muInput.value);
      var solved = solvePgsContacts([
        { invMass: 1.0, vn: -2.4, vt: 1.8 },
        { invMass: 1.0, vn: -1.6, vt: -1.2 },
        { invMass: 1.0, vn: -0.9, vt: 0.7 }
      ], 24, mu);

      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#334155';
      ctx.fillRect(120, 260, 520, 18);

      solved.forEach(function (c, idx) {
        var y = 210 - idx * 52;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(300, y, 160, 44);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(376, y + 44, 8, Math.min(30, c.lambdaN * 10));
      });

      stats.textContent = 'mu=' + mu.toFixed(2) + ' | Block0 lambdaN=' + solved[0].lambdaN.toFixed(2) + ', lambdaT=' + solved[0].lambdaT.toFixed(2);
    }

    muInput.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    solvePgsContacts: solvePgsContacts,
    mountPgsStacker: mountPgsStacker
  };
}));
