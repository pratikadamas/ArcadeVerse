(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHalbachFieldSolver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dipoleField2D(px, py, mx, my, dipX, dipY, coreR2) {
    var rx = px - mx;
    var ry = py - my;
    var r2 = rx * rx + ry * ry;
    var reg = coreR2 !== undefined ? coreR2 : 0.04;
    var denom = Math.pow(r2 + reg, 2);
    var mDotR = dipX * rx + dipY * ry;

    var bx = (2 * mDotR * rx - r2 * dipX) / denom;
    var by = (2 * mDotR * ry - r2 * dipY) / denom;
    return { bx: bx, by: by };
  }

  function createHalbachArray(count, spacing, phaseStepRad) {
    var n = Math.max(4, count || 8);
    var sp = spacing || 1.0;
    var step = phaseStepRad !== undefined ? phaseStepRad : -Math.PI * 0.5;
    var magnets = [];
    var x0 = -0.5 * (n - 1) * sp;

    for (var i = 0; i < n; i++) {
      var angle = i * step;
      magnets.push({
        x: x0 + i * sp,
        y: 0,
        dipX: Math.cos(angle),
        dipY: Math.sin(angle),
        angle: angle
      });
    }
    return magnets;
  }

  function evaluateArrayField(px, py, magnets) {
    var bx = 0;
    var by = 0;
    for (var i = 0; i < magnets.length; i++) {
      var m = magnets[i];
      var f = dipoleField2D(px, py, m.x, m.y, m.dipX, m.dipY, 0.04);
      bx += f.bx;
      by += f.by;
    }
    return { bx: bx, by: by, mag: Math.hypot(bx, by) };
  }

  function computeEddyBrakeForce(vx, bx, by, conductivity) {
    var sigma = conductivity !== undefined ? conductivity : 1.0;
    var b2 = bx * bx + by * by;
    return -sigma * vx * b2;
  }

  var modalEl = null;

  function drawHalbach(canvas, phaseDeg) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var magnets = createHalbachArray(8, 1.0, (phaseDeg * Math.PI) / 180);
    var scale = 55;
    var cx = w * 0.5;
    var cy = h * 0.5;

    // Sample flux vectors on a grid
    for (var gy = -2.0; gy <= 2.01; gy += 0.4) {
      if (Math.abs(gy) < 0.25) continue;
      for (var gx = -4.0; gx <= 4.01; gx += 0.4) {
        var f = evaluateArrayField(gx, gy, magnets);
        var len = Math.min(16, f.mag * 10);
        if (len < 0.5) continue;
        var ux = f.bx / (f.mag || 1);
        var uy = f.by / (f.mag || 1);
        var sx = cx + gx * scale;
        var sy = cy - gy * scale;
        ctx.strokeStyle = gy < 0 ? '#38bdf8' : '#475569';
        ctx.lineWidth = gy < 0 ? 1.5 : 1.0;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + ux * len, sy - uy * len);
        ctx.stroke();
      }
    }

    // Draw magnets
    magnets.forEach(function (m) {
      var mx = cx + m.x * scale;
      var my = cy;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.fillRect(mx - 14, my - 14, 28, 28);
      ctx.strokeRect(mx - 14, my - 14, 28, 28);

      ctx.strokeStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + m.dipX * 10, my - m.dipY * 10);
      ctx.stroke();
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'hfs-modal is-open';
    modalEl.innerHTML =
      '<div class="hfs-dialog" role="dialog" aria-modal="true" aria-label="Halbach Magnet Array Solver">' +
      '  <div class="hfs-header">' +
      '    <h2>Halbach Magnet Array &amp; Eddy-Brake Drag Lab</h2>' +
      '    <button type="button" class="hfs-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="hfs-controls">' +
      '    <label>Pole Rotation Step (deg): <input type="range" id="hfs-step" min="0" max="180" step="15" value="90"></label>' +
      '    <span id="hfs-ratio"></span>' +
      '  </div>' +
      '  <canvas id="hfs-canvas" width="560" height="280"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#hfs-canvas');
    var stepEl = modalEl.querySelector('#hfs-step');
    var ratioEl = modalEl.querySelector('#hfs-ratio');

    function update() {
      var deg = parseFloat(stepEl.value);
      var mags = createHalbachArray(8, 1.0, (deg * Math.PI) / 180);
      var strong = evaluateArrayField(0, -1.0, mags).mag;
      var weak = evaluateArrayField(0, 1.0, mags).mag;
      ratioEl.textContent = 'Strong/Canceled Ratio: ' + (strong / Math.max(1e-6, weak)).toFixed(2) + 'x';
      drawHalbach(canvas, deg);
    }

    stepEl.addEventListener('input', update);
    modalEl.querySelector('.hfs-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    dipoleField2D: dipoleField2D,
    createHalbachArray: createHalbachArray,
    evaluateArrayField: evaluateArrayField,
    computeEddyBrakeForce: computeEddyBrakeForce,
    openModal: openModal,
    closeModal: closeModal
  };
});
