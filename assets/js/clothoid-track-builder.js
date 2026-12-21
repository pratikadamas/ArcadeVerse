(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeClothoidTrackBuilder = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function fresnelCS(t) {
    var sign = t < 0 ? -1 : 1;
    var x = Math.abs(t);
    if (x < 1e-12) return { c: 0, s: 0 };

    if (x <= 2.4) {
      // Composite Simpson's rule for high-accuracy small/mid t
      var n = 64;
      var h = x / n;
      var sumC = Math.cos(0) + Math.cos(0.5 * Math.PI * x * x);
      var sumS = Math.sin(0) + Math.sin(0.5 * Math.PI * x * x);
      for (var i = 1; i < n; i++) {
        var u = i * h;
        var w = i % 2 === 0 ? 2 : 4;
        var ang = 0.5 * Math.PI * u * u;
        sumC += w * Math.cos(ang);
        sumS += w * Math.sin(ang);
      }
      return {
        c: sign * (h / 3) * sumC,
        s: sign * (h / 3) * sumS
      };
    }

    // Asymptotic expansion for large x
    var px = Math.PI * x;
    var px2 = px * px;
    var f = (1 / px) * (1 - 3 / (px2 * px2));
    var g = (1 / (px * px * px)) * (1 - 15 / (px2 * px2));
    var arg = 0.5 * Math.PI * x * x;
    var cosA = Math.cos(arg);
    var sinA = Math.sin(arg);

    return {
      c: sign * (0.5 + f * sinA - g * cosA),
      s: sign * (0.5 - f * cosA - g * sinA)
    };
  }

  function buildClothoidTrack(opts) {
    var options = opts || {};
    var radius = Math.max(20, options.radius || 80);
    var spiralLen = Math.max(10, options.spiralLen || 90);
    var speed = Math.max(5, Math.min(80, options.speed || 28));
    var straightLen = options.straightLen || 80;
    var arcLen = options.arcLen || 100;
    var g = 9.81;

    var kSlope = 1 / (radius * spiralLen);
    var samples = [];
    var totalLen = straightLen + spiralLen + arcLen;
    var steps = 120;
    var ds = totalLen / steps;

    var x = 40;
    var y = 210;
    var theta = 0;

    for (var i = 0; i <= steps; i++) {
      var s = i * ds;
      var kappa = 0;
      if (s <= straightLen) {
        kappa = 0;
      } else if (s <= straightLen + spiralLen) {
        var sLocal = s - straightLen;
        kappa = kSlope * sLocal;
      } else {
        kappa = 1 / radius;
      }

      var latG = (speed * speed * kappa) / g;
      samples.push({ s: s, x: x, y: y, theta: theta, kappa: kappa, latG: latG, speed: speed });

      x += Math.cos(theta) * ds;
      y -= Math.sin(theta) * ds;
      theta += kappa * ds;
    }

    var maxJerk = 0;
    for (var j = 1; j < samples.length; j++) {
      var dt = ds / speed;
      var jerk = Math.abs(samples[j].latG - samples[j - 1].latG) / dt;
      if (jerk > maxJerk) maxJerk = jerk;
    }

    return {
      samples: samples,
      kSlope: kSlope,
      targetKappa: 1 / radius,
      maxJerk: maxJerk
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
    modalEl.className = 'ctb-modal is-open';
    modalEl.innerHTML =
      '<div class="ctb-dialog" role="dialog" aria-modal="true" aria-label="Clothoid Track Builder">' +
      '  <div class="ctb-header">' +
      '    <h2>Clothoid Euler Spiral &amp; Lateral G-Force Designer</h2>' +
      '    <button type="button" class="ctb-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="ctb-controls">' +
      '    <label>Transition Length: <input type="range" id="ctb-len" min="10" max="140" step="10" value="90"></label>' +
      '    <label>Coaster Speed (m/s): <input type="range" id="ctb-speed" min="10" max="50" step="2" value="28"></label>' +
      '    <span id="ctb-jerk">Max Jerk: 0.00 G/s</span>' +
      '  </div>' +
      '  <canvas id="ctb-canvas" width="560" height="280"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#ctb-canvas');
    var lenEl = modalEl.querySelector('#ctb-len');
    var speedEl = modalEl.querySelector('#ctb-speed');
    var jerkEl = modalEl.querySelector('#ctb-jerk');
    var ctx = canvas.getContext('2d');
    var carIdx = 0;

    function loop() {
      if (!modalEl.classList.contains('is-open')) return;
      var track = buildClothoidTrack({
        spiralLen: parseFloat(lenEl.value),
        speed: parseFloat(speedEl.value)
      });
      jerkEl.textContent = 'Max Lateral Jerk: ' + track.maxJerk.toFixed(2) + ' G/s';

      ctx.fillStyle = '#090e1a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw track
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      track.samples.forEach(function (pt, idx) {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      // Draw lateral G-force telemetry bar
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      track.samples.forEach(function (pt, idx) {
        var gx = 20 + (idx / track.samples.length) * 220;
        var gy = 70 - pt.latG * 4;
        if (idx === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      });
      ctx.stroke();

      // Animated coaster car
      var car = track.samples[carIdx % track.samples.length];
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(car.x, car.y, 6, 0, Math.PI * 2);
      ctx.fill();
      carIdx = (carIdx + 1) % track.samples.length;

      rafId = requestAnimationFrame(loop);
    }

    modalEl.querySelector('.ctb-close').addEventListener('click', closeModal);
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
    fresnelCS: fresnelCS,
    buildClothoidTrack: buildClothoidTrack,
    openModal: openModal,
    closeModal: closeModal
  };
});
