(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMpmSnowContinuum = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function quadraticBSpline(fx) {
    return [
      0.5 * Math.pow(1.5 - fx, 2),
      0.75 - Math.pow(fx - 1.0, 2),
      0.5 * Math.pow(fx - 0.5, 2)
    ];
  }

  function svd2x2(F) {
    // 2x2 SVD: F = [a, b, c, d] (row-major)
    var a = F[0], b = F[1], c = F[2], d = F[3];
    var E = 0.5 * (a + d);
    var F_ = 0.5 * (a - d);
    var G = 0.5 * (c + b);
    var H = 0.5 * (c - b);

    var Q = Math.hypot(E, H);
    var R = Math.hypot(F_, G);
    var s1 = Q + R;
    var s2 = Math.abs(Q - R);

    var a1 = Math.atan2(G, F_);
    var a2 = Math.atan2(H, E);
    var theta = 0.5 * (a2 - a1);
    var phi = 0.5 * (a2 + a1);

    var cP = Math.cos(phi), sP = Math.sin(phi);
    var cT = Math.cos(theta), sT = Math.sin(theta);

    var U = [cP, -sP, sP, cP];
    var V = [cT, -sT, sT, cT];
    var detF = a * d - b * c;
    if (detF < 0) s2 = -s2;

    return { U: U, S: [s1, s2], V: V };
  }

  function clampPlasticity(F, thetaC, thetaS) {
    var tc = thetaC !== undefined ? thetaC : 0.025;
    var ts = thetaS !== undefined ? thetaS : 0.0075;
    var svd = svd2x2(F);
    var s1 = Math.max(1 - tc, Math.min(1 + ts, Math.abs(svd.S[0])));
    var s2 = Math.max(1 - tc, Math.min(1 + ts, Math.abs(svd.S[1])));
    var U = svd.U;
    var V = svd.V;

    // Reconstruct U * diag(s1, s2) * V^T
    var f0 = U[0] * s1 * V[0] + U[1] * s2 * V[1];
    var f1 = U[0] * s1 * V[2] + U[1] * s2 * V[3];
    var f2 = U[2] * s1 * V[0] + U[3] * s2 * V[1];
    var f3 = U[2] * s1 * V[2] + U[3] * s2 * V[3];

    return {
      F: [f0, f1, f2, f3],
      S: [s1, s2],
      det: f0 * f3 - f1 * f2
    };
  }

  function createMpmSim(opts) {
    var options = opts || {};
    var gridN = options.gridN || 32;
    var dt = options.dt || 0.002;
    var gravity = options.gravity !== undefined ? options.gravity : 9.8;
    var particles = [];

    function addSnowBlock(cx, cy, halfW, halfH, vx, vy) {
      var step = 0.45;
      for (var y = cy - halfH; y <= cy + halfH; y += step) {
        for (var x = cx - halfW; x <= cx + halfW; x += step) {
          particles.push({
            x: x,
            y: y,
            vx: vx || 0,
            vy: vy || 0,
            m: 1.0,
            F: [1, 0, 0, 1],
            C: [0, 0, 0, 0]
          });
        }
      }
    }

    var gridM = new Float64Array(gridN * gridN);
    var gridVx = new Float64Array(gridN * gridN);
    var gridVy = new Float64Array(gridN * gridN);

    function p2g() {
      gridM.fill(0);
      gridVx.fill(0);
      gridVy.fill(0);

      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        var baseX = Math.floor(pt.x - 0.5);
        var baseY = Math.floor(pt.y - 0.5);
        var wx = quadraticBSpline(pt.x - baseX);
        var wy = quadraticBSpline(pt.y - baseY);

        for (var gy = 0; gy < 3; gy++) {
          var ny = baseY + gy;
          if (ny < 0 || ny >= gridN) continue;
          for (var gx = 0; gx < 3; gx++) {
            var nx = baseX + gx;
            if (nx < 0 || nx >= gridN) continue;
            var w = wx[gx] * wy[gy];
            var idx = ny * gridN + nx;
            var dx = nx - pt.x;
            var dy = ny - pt.y;
            var apicVx = pt.vx + pt.C[0] * dx + pt.C[1] * dy;
            var apicVy = pt.vy + pt.C[2] * dx + pt.C[3] * dy;
            gridM[idx] += w * pt.m;
            gridVx[idx] += w * pt.m * apicVx;
            gridVy[idx] += w * pt.m * apicVy;
          }
        }
      }

      for (var i = 0; i < gridM.length; i++) {
        if (gridM[i] > 1e-12) {
          gridVx[i] /= gridM[i];
          gridVy[i] /= gridM[i];
        }
      }
    }

    function gridUpdate(useBoundary) {
      for (var y = 0; y < gridN; y++) {
        for (var x = 0; x < gridN; x++) {
          var i = y * gridN + x;
          if (gridM[i] <= 1e-12) continue;
          gridVy[i] += gravity * dt;
          if (useBoundary) {
            if (x < 2 && gridVx[i] < 0) gridVx[i] = 0;
            if (x > gridN - 3 && gridVx[i] > 0) gridVx[i] = 0;
            if (y < 2 && gridVy[i] < 0) gridVy[i] = 0;
            if (y > gridN - 3 && gridVy[i] > 0) gridVy[i] = 0;
          }
        }
      }
    }

    function g2p() {
      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        var baseX = Math.floor(pt.x - 0.5);
        var baseY = Math.floor(pt.y - 0.5);
        var wx = quadraticBSpline(pt.x - baseX);
        var wy = quadraticBSpline(pt.y - baseY);

        var nvx = 0, nvy = 0;
        var c0 = 0, c1 = 0, c2 = 0, c3 = 0;

        for (var gy = 0; gy < 3; gy++) {
          var ny = baseY + gy;
          if (ny < 0 || ny >= gridN) continue;
          for (var gx = 0; gx < 3; gx++) {
            var nx = baseX + gx;
            if (nx < 0 || nx >= gridN) continue;
            var w = wx[gx] * wy[gy];
            var idx = ny * gridN + nx;
            var gvx = gridVx[idx];
            var gvy = gridVy[idx];
            nvx += w * gvx;
            nvy += w * gvy;
            var dx = nx - pt.x;
            var dy = ny - pt.y;
            c0 += 4 * w * gvx * dx;
            c1 += 4 * w * gvx * dy;
            c2 += 4 * w * gvy * dx;
            c3 += 4 * w * gvy * dy;
          }
        }

        pt.vx = nvx;
        pt.vy = nvy;
        pt.C = [c0, c1, c2, c3];
        pt.x = Math.max(1.5, Math.min(gridN - 2.5, pt.x + dt * pt.vx));
        pt.y = Math.max(1.5, Math.min(gridN - 2.5, pt.y + dt * pt.vy));

        var Fnew = [
          (1 + dt * c0) * pt.F[0] + dt * c1 * pt.F[2],
          (1 + dt * c0) * pt.F[1] + dt * c1 * pt.F[3],
          dt * c2 * pt.F[0] + (1 + dt * c3) * pt.F[2],
          dt * c2 * pt.F[1] + (1 + dt * c3) * pt.F[3]
        ];
        pt.F = clampPlasticity(Fnew).F;
      }
    }

    function computeParticleMomentum() {
      var px = 0, py = 0;
      for (var i = 0; i < particles.length; i++) {
        px += particles[i].m * particles[i].vx;
        py += particles[i].m * particles[i].vy;
      }
      return { px: px, py: py };
    }

    function computeGridMomentum() {
      var px = 0, py = 0;
      for (var i = 0; i < gridM.length; i++) {
        px += gridM[i] * gridVx[i];
        py += gridM[i] * gridVy[i];
      }
      return { px: px, py: py };
    }

    function step(steps) {
      var count = steps || 1;
      for (var s = 0; s < count; s++) {
        p2g();
        gridUpdate(true);
        g2p();
      }
    }

    return {
      gridN: gridN,
      particles: particles,
      addSnowBlock: addSnowBlock,
      p2g: p2g,
      g2p: g2p,
      step: step,
      computeParticleMomentum: computeParticleMomentum,
      computeGridMomentum: computeGridMomentum
    };
  }

  var modalEl = null;
  var rafId = null;

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'mpm-modal is-open';
    modalEl.innerHTML =
      '<div class="mpm-dialog" role="dialog" aria-modal="true" aria-label="MPM Snow Continuum Simulator">' +
      '  <div class="mpm-header">' +
      '    <h2>2D MPM Elastoplastic Snow Continuum Simulator</h2>' +
      '    <button type="button" class="mpm-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="mpm-actions">' +
      '    <button type="button" id="mpm-drop">Drop Snowballs</button>' +
      '  </div>' +
      '  <canvas id="mpm-canvas" width="480" height="360"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#mpm-canvas');
    var ctx = canvas.getContext('2d');
    var sim = createMpmSim({ gridN: 32, dt: 0.015, gravity: 18 });
    sim.addSnowBlock(11, 8, 2.5, 2.5, 4, 0);
    sim.addSnowBlock(21, 10, 2.5, 2.5, -4, 0);

    function loop() {
      if (!modalEl.classList.contains('is-open')) return;
      sim.step(2);
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      var sx = canvas.width / sim.gridN;
      var sy = canvas.height / sim.gridN;
      ctx.fillStyle = '#e0f2fe';
      for (var i = 0; i < sim.particles.length; i++) {
        var pt = sim.particles[i];
        ctx.beginPath();
        ctx.arc(pt.x * sx, pt.y * sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(loop);
    }

    modalEl.querySelector('#mpm-drop').addEventListener('click', function () {
      sim = createMpmSim({ gridN: 32, dt: 0.015, gravity: 18 });
      sim.addSnowBlock(11, 8, 2.5, 2.5, 4, 0);
      sim.addSnowBlock(21, 10, 2.5, 2.5, -4, 0);
    });

    modalEl.querySelector('.mpm-close').addEventListener('click', closeModal);
    rafId = requestAnimationFrame(loop);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  return {
    quadraticBSpline: quadraticBSpline,
    svd2x2: svd2x2,
    clampPlasticity: clampPlasticity,
    createMpmSim: createMpmSim,
    openModal: openModal,
    closeModal: closeModal
  };
});
