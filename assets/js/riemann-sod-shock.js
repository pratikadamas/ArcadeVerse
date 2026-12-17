(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRiemannSodShock = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GAMMA = 1.4;

  function primToCons(rho, u, p) {
    var e = p / (GAMMA - 1) + 0.5 * rho * u * u;
    return [rho, rho * u, e];
  }

  function consToPrim(U) {
    var rho = Math.max(1e-6, U[0]);
    var u = U[1] / rho;
    var p = Math.max(1e-6, (GAMMA - 1) * (U[2] - 0.5 * rho * u * u));
    var a = Math.sqrt((GAMMA * p) / rho);
    return { rho: rho, u: u, p: p, a: a };
  }

  function eulerFlux(U) {
    var prim = consToPrim(U);
    return [
      U[1],
      U[1] * prim.u + prim.p,
      (U[2] + prim.p) * prim.u
    ];
  }

  function hllFlux(UL, UR) {
    var pL = consToPrim(UL);
    var pR = consToPrim(UR);
    var sL = Math.min(pL.u - pL.a, pR.u - pR.a);
    var sR = Math.max(pL.u + pL.a, pR.u + pR.a);
    var FL = eulerFlux(UL);
    var FR = eulerFlux(UR);

    if (sL >= 0) return FL;
    if (sR <= 0) return FR;

    var denom = Math.max(1e-8, sR - sL);
    return [
      (sR * FL[0] - sL * FR[0] + sL * sR * (UR[0] - UL[0])) / denom,
      (sR * FL[1] - sL * FR[1] + sL * sR * (UR[1] - UL[1])) / denom,
      (sR * FL[2] - sL * FR[2] + sL * sR * (UR[2] - UL[2])) / denom
    ];
  }

  function simulateSodTube(options) {
    var opts = options || {};
    var n = opts.n || 100;
    var dx = 1.0 / n;
    var dt = opts.dt || 0.0015;
    var steps = opts.steps || 80;

    var grid = [];
    for (var i = 0; i < n; i += 1) {
      grid.push(i < n / 2 ? primToCons(1.0, 0.0, 1.0) : primToCons(0.125, 0.0, 0.1));
    }

    function totals(arr) {
      var m = 0; var mom = 0; var en = 0;
      arr.forEach(function (U) { m += U[0] * dx; mom += U[1] * dx; en += U[2] * dx; });
      return { mass: m, momentum: mom, energy: en };
    }

    var initTotals = totals(grid);

    for (var s = 0; s < steps; s += 1) {
      var fluxes = [];
      for (var j = 0; j < n - 1; j += 1) {
        fluxes.push(hllFlux(grid[j], grid[j + 1]));
      }
      var next = grid.map(function (U) { return U.slice(); });
      for (var k = 1; k < n - 1; k += 1) {
        for (var c = 0; c < 3; c += 1) {
          next[k][c] = grid[k][c] - (dt / dx) * (fluxes[k][c] - fluxes[k - 1][c]);
        }
      }
      grid = next;
    }

    return {
      grid: grid,
      initialTotals: initTotals,
      finalTotals: totals(grid)
    };
  }

  function mountSodLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-sod-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-sod-canvas';
    canvas.width = 760;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);

    var res = simulateSodTube({ steps: 90 });
    var ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    res.grid.forEach(function (U, idx) {
      var x = (idx / (res.grid.length - 1)) * canvas.width;
      var y = canvas.height - 30 - U[0] * 240;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    return res;
  }

  return {
    primToCons: primToCons,
    consToPrim: consToPrim,
    hllFlux: hllFlux,
    simulateSodTube: simulateSodTube,
    mountSodLab: mountSodLab
  };
}));
