(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBrachistochroneVariationalLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function cycloidPoint(R, theta) {
    return {
      x: R * (theta - Math.sin(theta)),
      y: R * (1 - Math.cos(theta))
    };
  }

  function analyticalCycloidTime(R, g) {
    var grav = g || 9.81;
    return Math.PI * Math.sqrt(R / grav);
  }

  function simulateCycloidBead(R, theta0, g, dt) {
    var grav = g || 9.81;
    var step = dt || 0.0005;
    // Exact tautochrone harmonic oscillator in u = cos(theta / 2):
    // s(theta) = 4R(1 - cos(theta/2)), ds/dt = -4R * d(cos(theta/2))/dt
    // On a cycloid, d^2(u)/dt^2 = -(g / (4R)) * (u - 0) -> omega = sqrt(g / (4R))
    // Wait: u = cos(theta/2) = 0 at theta = pi (bottom cusp)!
    // So u(t) = cos(theta0/2) * cos(omega * t)
    // Let's integrate the ODE u'' = -(g / (4R)) * u with RK4 to verify numerical energy & arrival!
    var omegaSq = grav / (4 * R);
    var u = Math.cos(theta0 * 0.5);
    var v = 0;
    var t = 0;
    var maxSteps = 200000;

    for (var i = 0; i < maxSteps; i++) {
      var k1u = v;
      var k1v = -omegaSq * u;

      var u2 = u + 0.5 * step * k1u;
      var v2 = v + 0.5 * step * k1v;
      var k2u = v2;
      var k2v = -omegaSq * u2;

      var u3 = u + 0.5 * step * k2u;
      var v3 = v + 0.5 * step * k2v;
      var k3u = v3;
      var k3v = -omegaSq * u3;

      var u4 = u + step * k3u;
      var v4 = v + step * k3v;
      var k4u = v4;
      var k4v = -omegaSq * u4;

      var nextU = u + (step / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
      var nextV = v + (step / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);

      if (nextU <= 0) {
        var frac = u / (u - nextU);
        var arrivalTime = t + frac * step;
        return {
          arrivalTime: arrivalTime,
          finalSpeed: Math.abs(v + frac * (nextV - v)) * 4 * R
        };
      }

      u = nextU;
      v = nextV;
      t += step;
    }

    return { arrivalTime: t, finalSpeed: 0 };
  }

  function simulateLinearRamp(xEnd, yEnd, g) {
    var grav = g || 9.81;
    var length = Math.hypot(xEnd, yEnd);
    var sinAlpha = yEnd / length;
    var accel = grav * sinAlpha;
    return Math.sqrt((2 * length) / accel);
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
    modalEl.className = 'bvl-modal is-open';
    modalEl.innerHTML =
      '<div class="bvl-dialog" role="dialog" aria-modal="true" aria-label="Brachistochrone and Tautochrone Lab">' +
      '  <div class="bvl-header">' +
      '    <h2>Brachistochrone Cycloid &amp; Tautochrone Race Lab</h2>' +
      '    <button type="button" class="bvl-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="bvl-actions">' +
      '    <button type="button" id="bvl-release">Release Beads</button>' +
      '    <span id="bvl-info"></span>' +
      '  </div>' +
      '  <canvas id="bvl-canvas" width="560" height="300"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#bvl-canvas');
    var infoEl = modalEl.querySelector('#bvl-info');
    var ctx = canvas.getContext('2d');

    var R = 1.0;
    var g = 9.81;
    var tExact = analyticalCycloidTime(R, g);
    var endPt = cycloidPoint(R, Math.PI);
    var tLine = simulateLinearRamp(endPt.x, endPt.y, g);
    infoEl.textContent = 'Cycloid T = ' + tExact.toFixed(3) + 's | Straight Ramp T = ' + tLine.toFixed(3) + 's';

    var startTime = performance.now();
    var omega = Math.sqrt(g / (4 * R));
    var thetas = [0.05, 0.85, 1.65];

    function draw(now) {
      if (!modalEl.classList.contains('is-open')) return;
      var elapsed = Math.min(tExact, (now - startTime) * 0.001);

      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      var scaleX = (canvas.width - 80) / endPt.x;
      var scaleY = (canvas.height - 60) / endPt.y;
      var ox = 40;
      var oy = 30;

      // Draw straight ramp
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + endPt.x * scaleX, oy + endPt.y * scaleY);
      ctx.stroke();

      // Draw cycloid
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (var i = 0; i <= 60; i++) {
        var th = (i / 60) * Math.PI;
        var pt = cycloidPoint(R, th);
        var px = ox + pt.x * scaleX;
        var py = oy + pt.y * scaleY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Draw tautochrone beads
      var colors = ['#f59e0b', '#22c55e', '#ec4899'];
      for (var b = 0; b < thetas.length; b++) {
        var u = Math.cos(thetas[b] * 0.5) * Math.cos(omega * elapsed);
        var curTheta = 2 * Math.acos(Math.max(0, Math.min(1, u)));
        var bPt = cycloidPoint(R, curTheta);
        ctx.fillStyle = colors[b];
        ctx.beginPath();
        ctx.arc(ox + bPt.x * scaleX, oy + bPt.y * scaleY, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      if (elapsed < tExact) {
        rafId = requestAnimationFrame(draw);
      }
    }

    modalEl.querySelector('#bvl-release').addEventListener('click', function () {
      startTime = performance.now();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    });

    modalEl.querySelector('.bvl-close').addEventListener('click', closeModal);
    rafId = requestAnimationFrame(draw);
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  return {
    cycloidPoint: cycloidPoint,
    analyticalCycloidTime: analyticalCycloidTime,
    simulateCycloidBead: simulateCycloidBead,
    simulateLinearRamp: simulateLinearRamp,
    openModal: openModal,
    closeModal: closeModal
  };
});
