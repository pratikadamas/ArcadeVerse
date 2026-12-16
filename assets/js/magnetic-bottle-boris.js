(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMagneticBottleBoris = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function borisStep(state, E, B, qOverM, dt) {
    var qmHalfDt = 0.5 * qOverM * dt;
    var vMinus = [
      state.v[0] + qmHalfDt * E[0],
      state.v[1] + qmHalfDt * E[1],
      state.v[2] + qmHalfDt * E[2]
    ];

    var t = [qmHalfDt * B[0], qmHalfDt * B[1], qmHalfDt * B[2]];
    var t2 = t[0] * t[0] + t[1] * t[1] + t[2] * t[2];
    var sScale = 2 / (1 + t2);
    var s = [t[0] * sScale, t[1] * sScale, t[2] * sScale];

    var vCrossT = cross(vMinus, t);
    var vPrime = [
      vMinus[0] + vCrossT[0],
      vMinus[1] + vCrossT[1],
      vMinus[2] + vCrossT[2]
    ];

    var vpCrossS = cross(vPrime, s);
    var vPlus = [
      vMinus[0] + vpCrossS[0],
      vMinus[1] + vpCrossS[1],
      vMinus[2] + vpCrossS[2]
    ];

    var vNew = [
      vPlus[0] + qmHalfDt * E[0],
      vPlus[1] + qmHalfDt * E[1],
      vPlus[2] + qmHalfDt * E[2]
    ];

    var xNew = [
      state.x[0] + vNew[0] * dt,
      state.x[1] + vNew[1] * dt,
      state.x[2] + vNew[2] * dt
    ];

    return { x: xNew, v: vNew };
  }

  function sampleMirrorField(x, y, z, opts) {
    var options = opts || {};
    var b0 = options.b0 !== undefined ? options.b0 : 1.0;
    var mirrorRatio = options.mirrorRatio !== undefined ? options.mirrorRatio : 3.5;
    var L = options.coilHalfLength !== undefined ? options.coilHalfLength : 2.0;

    var zn = z / L;
    var bz = b0 * (1 + (mirrorRatio - 1) * zn * zn);
    var dBzDz = (2 * b0 * (mirrorRatio - 1) * z) / (L * L);
    var brHalf = -0.5 * dBzDz;

    return [brHalf * x, brHalf * y, bz];
  }

  function computeLossConeAngle(bMin, bMax) {
    var ratio = Math.max(0, Math.min(1, bMin / Math.max(1e-12, bMax)));
    return Math.asin(Math.sqrt(ratio));
  }

  function computeKineticEnergy(v) {
    return 0.5 * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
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
    modalEl.className = 'mbb-modal is-open';
    modalEl.innerHTML =
      '<div class="mbb-dialog" role="dialog" aria-modal="true" aria-label="Boris Magnetic Mirror Lab">' +
      '  <div class="mbb-header">' +
      '    <h2>Boris Charged-Particle Pusher &amp; Magnetic Mirror Lab</h2>' +
      '    <button type="button" class="mbb-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="mbb-actions">' +
      '    <button type="button" id="mbb-reset">Launch Trapped Ion</button>' +
      '    <span id="mbb-stats"></span>' +
      '  </div>' +
      '  <canvas id="mbb-canvas" width="560" height="280"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#mbb-canvas');
    var statsEl = modalEl.querySelector('#mbb-stats');
    var ctx = canvas.getContext('2d');

    var state = { x: [0.3, 0, 0], v: [0, 1.4, 0.7] };
    var trail = [];
    var e0 = computeKineticEnergy(state.v);

    function reset() {
      state = { x: [0.3, 0, 0], v: [0, 1.4, 0.7] };
      trail = [];
      e0 = computeKineticEnergy(state.v);
    }

    function loop() {
      if (!modalEl.classList.contains('is-open')) return;
      for (var s = 0; s < 4; s++) {
        var B = sampleMirrorField(state.x[0], state.x[1], state.x[2]);
        state = borisStep(state, [0, 0, 0], B, 4.0, 0.01);
        trail.push([state.x[2], state.x[0]]);
        if (trail.length > 400) trail.shift();
      }

      var eNow = computeKineticEnergy(state.v);
      var relErr = Math.abs(eNow - e0) / (e0 || 1);
      statsEl.textContent = '|dE/E|: ' + relErr.toExponential(2);

      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var i = 0; i < trail.length; i++) {
        var px = canvas.width * 0.5 + trail[i][0] * 90;
        var py = canvas.height * 0.5 + trail[i][1] * 90;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      rafId = requestAnimationFrame(loop);
    }

    modalEl.querySelector('#mbb-reset').addEventListener('click', reset);
    modalEl.querySelector('.mbb-close').addEventListener('click', closeModal);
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
    borisStep: borisStep,
    sampleMirrorField: sampleMirrorField,
    computeLossConeAngle: computeLossConeAngle,
    computeKineticEnergy: computeKineticEnergy,
    openModal: openModal,
    closeModal: closeModal
  };
});
