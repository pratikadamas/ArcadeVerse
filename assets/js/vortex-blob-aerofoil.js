(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVortexBlobAerofoil = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function krasnyInducedVelocity(px, py, vx, vy, gamma, delta) {
    var dx = px - vx;
    var dy = py - vy;
    var d = delta !== undefined ? delta : 0.08;
    var denom = 2 * Math.PI * (dx * dx + dy * dy + d * d);
    return {
      u: ((-gamma * dy) / denom) || 0,
      v: ((gamma * dx) / denom) || 0
    };
  }

  function createAerofoilSim(opts) {
    var options = opts || {};
    var uInf = options.uInf !== undefined ? options.uInf : 1.5;
    var chord = options.chord !== undefined ? options.chord : 1.0;
    var delta = options.delta !== undefined ? options.delta : 0.08;
    var dt = options.dt !== undefined ? options.dt : 0.03;

    var aoaRad = ((options.aoaDeg || 8) * Math.PI) / 180;
    var gammaBound = 0;
    var wakeBlobs = [];
    var smoke = [];

    function shedKuttaBlob() {
      var targetGamma = Math.PI * chord * uInf * Math.sin(aoaRad);
      var dGamma = targetGamma - gammaBound;
      if (Math.abs(dGamma) > 1e-6) {
        var teX = 0.5 * chord * Math.cos(aoaRad);
        var teY = -0.5 * chord * Math.sin(aoaRad);
        wakeBlobs.push({ x: teX, y: teY, gamma: -dGamma });
        gammaBound = targetGamma;
      }
    }

    function setAngleOfAttack(deg) {
      aoaRad = (deg * Math.PI) / 180;
      shedKuttaBlob();
    }

    function velocityAt(px, py) {
      var u = uInf;
      var v = 0;

      // Bound vortex at quarter-chord
      var bv = krasnyInducedVelocity(px, py, -0.25 * chord, 0, gammaBound, delta * 1.5);
      u += bv.u;
      v += bv.v;

      for (var i = 0; i < wakeBlobs.length; i++) {
        var b = wakeBlobs[i];
        var wv = krasnyInducedVelocity(px, py, b.x, b.y, b.gamma, delta);
        u += wv.u;
        v += wv.v;
      }
      return { u: u, v: v };
    }

    function step() {
      shedKuttaBlob();

      var nextPos = new Array(wakeBlobs.length);
      for (var i = 0; i < wakeBlobs.length; i++) {
        var vel = velocityAt(wakeBlobs[i].x, wakeBlobs[i].y);
        nextPos[i] = {
          x: wakeBlobs[i].x + vel.u * dt,
          y: wakeBlobs[i].y + vel.v * dt
        };
      }
      for (var j = 0; j < wakeBlobs.length; j++) {
        wakeBlobs[j].x = nextPos[j].x;
        wakeBlobs[j].y = nextPos[j].y;
      }

      // Passive smoke particles
      for (var y = -0.6; y <= 0.61; y += 0.3) {
        smoke.push({ x: -1.6, y: y });
      }
      for (var s = smoke.length - 1; s >= 0; s--) {
        var sv = velocityAt(smoke[s].x, smoke[s].y);
        smoke[s].x += sv.u * dt;
        smoke[s].y += sv.v * dt;
        if (smoke[s].x > 3.5) smoke.splice(s, 1);
      }
    }

    function getCirculationBalance() {
      var wakeSum = 0;
      for (var i = 0; i < wakeBlobs.length; i++) {
        wakeSum += wakeBlobs[i].gamma;
      }
      return {
        gammaBound: gammaBound,
        gammaWake: wakeSum,
        total: gammaBound + wakeSum
      };
    }

    shedKuttaBlob();

    return {
      wakeBlobs: wakeBlobs,
      smoke: smoke,
      setAngleOfAttack: setAngleOfAttack,
      velocityAt: velocityAt,
      step: step,
      getCirculationBalance: getCirculationBalance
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
    modalEl.className = 'vba-modal is-open';
    modalEl.innerHTML =
      '<div class="vba-dialog" role="dialog" aria-modal="true" aria-label="Lagrangian Vortex-Blob Aerofoil Lab">' +
      '  <div class="vba-header">' +
      '    <h2>Lagrangian Biot-Savart Vortex-Blob Aerofoil Lab</h2>' +
      '    <button type="button" class="vba-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="vba-controls">' +
      '    <label>Angle of Attack (deg): <input type="range" id="vba-aoa" min="-20" max="20" step="1" value="8"></label>' +
      '    <span id="vba-kelvin">Kelvin Total: 0.000</span>' +
      '  </div>' +
      '  <canvas id="vba-canvas" width="560" height="280"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#vba-canvas');
    var aoaEl = modalEl.querySelector('#vba-aoa');
    var kelvinEl = modalEl.querySelector('#vba-kelvin');
    var ctx = canvas.getContext('2d');
    var sim = createAerofoilSim({ aoaDeg: 8 });

    aoaEl.addEventListener('input', function () {
      sim.setAngleOfAttack(parseFloat(aoaEl.value));
    });

    function loop() {
      if (!modalEl.classList.contains('is-open')) return;
      sim.step();
      var bal = sim.getCirculationBalance();
      kelvinEl.textContent = 'Bound: ' + bal.gammaBound.toFixed(2) + ' | Wake: ' + bal.gammaWake.toFixed(2) + ' | Sum: ' + bal.total.toExponential(1);

      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      var ox = 180;
      var oy = canvas.height * 0.5;
      var scale = 100;

      // Smoke streaklines
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      for (var s = 0; s < sim.smoke.length; s++) {
        ctx.fillRect(ox + sim.smoke[s].x * scale, oy - sim.smoke[s].y * scale, 2, 2);
      }

      // Wake vortex blobs
      for (var i = 0; i < sim.wakeBlobs.length; i++) {
        var b = sim.wakeBlobs[i];
        ctx.fillStyle = b.gamma >= 0 ? '#38bdf8' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(ox + b.x * scale, oy - b.y * scale, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(loop);
    }

    modalEl.querySelector('.vba-close').addEventListener('click', closeModal);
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
    krasnyInducedVelocity: krasnyInducedVelocity,
    createAerofoilSim: createAerofoilSim,
    openModal: openModal,
    closeModal: closeModal
  };
});
