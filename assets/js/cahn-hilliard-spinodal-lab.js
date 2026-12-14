(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCahnHilliardSpinodalLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createSimulation(size, opts) {
    var n = Math.max(16, Math.min(128, Math.round(size || 48)));
    var options = opts || {};
    var kappa = options.kappa !== undefined ? options.kappa : 0.6;
    var mobility = options.mobility !== undefined ? options.mobility : 1.0;
    var dt = options.dt !== undefined ? options.dt : 0.02;
    var meanPhi = options.meanPhi !== undefined ? options.meanPhi : 0.0;

    var phi = new Float64Array(n * n);
    var mu = new Float64Array(n * n);
    var seed = options.seed || 42;

    function nextRand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0x100000000) * 2 - 1;
    }

    for (var i = 0; i < phi.length; i++) {
      phi[i] = Math.max(-1, Math.min(1, meanPhi + 0.08 * nextRand()));
    }

    function idx(x, y) {
      var wx = (x + n) % n;
      var wy = (y + n) % n;
      return wy * n + wx;
    }

    function computeTotalMass() {
      var sum = 0;
      for (var i = 0; i < phi.length; i++) sum += phi[i];
      return sum;
    }

    function computeFreeEnergy() {
      var energy = 0;
      for (var y = 0; y < n; y++) {
        for (var x = 0; x < n; x++) {
          var c = phi[y * n + x];
          var well = 0.25 * (c * c - 1) * (c * c - 1);
          var gx = phi[idx(x + 1, y)] - c;
          var gy = phi[idx(x, y + 1)] - c;
          energy += well + 0.5 * kappa * (gx * gx + gy * gy);
        }
      }
      return energy;
    }

    function step(steps) {
      var count = steps || 1;
      for (var s = 0; s < count; s++) {
        for (var y = 0; y < n; y++) {
          for (var x = 0; x < n; x++) {
            var i = y * n + x;
            var c = phi[i];
            var lapPhi =
              phi[idx(x + 1, y)] +
              phi[idx(x - 1, y)] +
              phi[idx(x, y + 1)] +
              phi[idx(x, y - 1)] -
              4 * c;
            mu[i] = c * c * c - c - kappa * lapPhi;
          }
        }

        for (var y2 = 0; y2 < n; y2++) {
          for (var x2 = 0; x2 < n; x2++) {
            var i2 = y2 * n + x2;
            var lapMu =
              mu[idx(x2 + 1, y2)] +
              mu[idx(x2 - 1, y2)] +
              mu[idx(x2, y2 + 1)] +
              mu[idx(x2, y2 - 1)] -
              4 * mu[i2];
            phi[i2] = phi[i2] + dt * mobility * lapMu;
          }
        }
      }
    }

    return {
      size: n,
      phi: phi,
      step: step,
      computeTotalMass: computeTotalMass,
      computeFreeEnergy: computeFreeEnergy
    };
  }

  var modalEl = null;
  var rafId = null;

  function drawField(canvas, sim, energyHistory) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var n = sim.size;
    var img = ctx.createImageData(n, n);
    var data = img.data;

    for (var i = 0; i < sim.phi.length; i++) {
      var t = Math.max(0, Math.min(1, (sim.phi[i] + 1) * 0.5));
      var p = i * 4;
      data[p] = Math.round(24 + t * 220);
      data[p + 1] = Math.round(60 + t * 140);
      data[p + 2] = Math.round(180 - t * 130);
      data[p + 3] = 255;
    }

    var off = document.createElement('canvas');
    off.width = n;
    off.height = n;
    off.getContext('2d').putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    if (energyHistory && energyHistory.length > 1) {
      var gh = 54;
      var gy0 = canvas.height - gh - 8;
      ctx.fillStyle = 'rgba(10, 15, 28, 0.72)';
      ctx.fillRect(8, gy0, 180, gh);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      var eMax = energyHistory[0] || 1;
      var eMin = Math.min.apply(null, energyHistory);
      var span = Math.max(1e-6, eMax - eMin);
      for (var k = 0; k < energyHistory.length; k++) {
        var px = 12 + (k / (energyHistory.length - 1)) * 172;
        var py = gy0 + gh - 6 - ((energyHistory[k] - eMin) / span) * (gh - 12);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'ch-modal is-open';
    modalEl.innerHTML =
      '<div class="ch-dialog" role="dialog" aria-modal="true" aria-label="Cahn-Hilliard Spinodal Decomposition Lab">' +
      '  <div class="ch-header">' +
      '    <h2>2D Cahn-Hilliard Spinodal Decomposition Lab</h2>' +
      '    <button type="button" class="ch-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="ch-actions">' +
      '    <button type="button" id="ch-quench">New Alloy Quench</button>' +
      '    <span id="ch-stats">Mass: 0.0000 | Energy: 0.00</span>' +
      '  </div>' +
      '  <canvas id="ch-canvas" width="480" height="360"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#ch-canvas');
    var statsEl = modalEl.querySelector('#ch-stats');
    var sim = createSimulation(48);
    var energyHistory = [sim.computeFreeEnergy()];

    function loop() {
      if (!modalEl.classList.contains('is-open')) return;
      sim.step(3);
      var e = sim.computeFreeEnergy();
      energyHistory.push(e);
      if (energyHistory.length > 100) energyHistory.shift();
      statsEl.textContent = 'Mass: ' + sim.computeTotalMass().toFixed(4) + ' | Free Energy: ' + e.toFixed(1);
      drawField(canvas, sim, energyHistory);
      rafId = requestAnimationFrame(loop);
    }

    modalEl.querySelector('#ch-quench').addEventListener('click', function () {
      sim = createSimulation(48, { seed: Date.now() & 0xffff });
      energyHistory = [sim.computeFreeEnergy()];
    });

    modalEl.querySelector('.ch-close').addEventListener('click', closeModal);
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
    createSimulation: createSimulation,
    openModal: openModal,
    closeModal: closeModal
  };
});
