(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxSlitDiffraction = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function validateParams(params) {
    if (!params || typeof params !== 'object') {
      throw new Error('Parameters must be an object.');
    }
    if (!Number.isInteger(params.slits) || params.slits < 1) {
      throw new Error('slits must be a positive integer.');
    }
    if (!Number.isFinite(params.slitWidth) || params.slitWidth <= 0) {
      throw new Error('slitWidth must be a positive finite number.');
    }
    if (!Number.isFinite(params.slitSpacing) || params.slitSpacing <= 0) {
      throw new Error('slitSpacing must be a positive finite number.');
    }
    if (!Number.isFinite(params.wavelength) || params.wavelength <= 0) {
      throw new Error('wavelength must be a positive finite number.');
    }
  }

  /**
   * Evaluates normalized N-slit Fraunhofer diffraction intensity I(theta) in [0, 1].
   */
  function evaluateFraunhoferIntensity(thetaRad, params) {
    if (typeof thetaRad !== 'number' || !Number.isFinite(thetaRad)) {
      throw new Error('thetaRad must be a finite number.');
    }
    validateParams(params);

    var sinT = Math.sin(thetaRad);
    var beta = (Math.PI * params.slitWidth * sinT) / params.wavelength;
    var delta = (Math.PI * params.slitSpacing * sinT) / params.wavelength;

    var singleSlit = Math.abs(beta) < 1e-9 ? 1 : Math.pow(Math.sin(beta) / beta, 2);

    var multiSlit = 1;
    if (params.slits > 1) {
      var sinDelta = Math.sin(delta);
      if (Math.abs(sinDelta) < 1e-9) {
        multiSlit = 1;
      } else {
        multiSlit = Math.pow(Math.sin(params.slits * delta) / (params.slits * sinDelta), 2);
      }
    }

    var intensity = singleSlit * multiSlit;
    return Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
  }

  function sampleDiffractionPattern(params, numSamples, maxAngleRad) {
    validateParams(params);
    var count = typeof numSamples === 'number' && numSamples >= 3 ? Math.floor(numSamples) : 240;
    var maxA = typeof maxAngleRad === 'number' && maxAngleRad > 0 ? maxAngleRad : Math.PI / 6;
    var out = new Array(count);

    for (var i = 0; i < count; i++) {
      var theta = -maxA + (2 * maxA * i) / (count - 1);
      out[i] = {
        theta: theta,
        intensity: evaluateFraunhoferIntensity(theta, params)
      };
    }
    return out;
  }

  function isReducedMotionActive() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement && document.documentElement.classList.contains('a11y-reduced-motion')) {
        return true;
      }
      if (document.body && document.body.classList.contains('arcade-reduced-motion')) {
        return true;
      }
    }
    return false;
  }

  function mount(container) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var params = { slits: 4, slitWidth: 2.0, slitSpacing: 6.0, wavelength: 0.55 };
    var phase = 0;
    var rafId = null;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'vsd-root';
    rootEl.innerHTML =
      '<div class="vsd-header">' +
      '  <div class="vsd-title">Huygens Multi-Slit Diffraction</div>' +
      '  <label class="vsd-label">Slits (N) <input type="range" data-k="slits" min="1" max="10" step="1" value="4"><span data-v="slits">4</span></label>' +
      '</div>' +
      '<canvas class="vsd-canvas" width="440" height="200" role="img" aria-label="Multi-slit diffraction fringe canvas"></canvas>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.vsd-canvas');
    var ctx = canvas.getContext('2d');
    var slitsSlider = rootEl.querySelector('[data-k="slits"]');
    var slitsVal = rootEl.querySelector('[data-v="slits"]');

    function drawFrame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var pattern = sampleDiffractionPattern(params, canvas.width, Math.PI / 5);
      var pulse = isReducedMotionActive() ? 1 : 0.85 + 0.15 * Math.sin(phase);

      for (var x = 0; x < pattern.length; x++) {
        var inten = pattern[x].intensity * pulse;
        ctx.fillStyle = 'rgba(56, 189, 248, ' + inten.toFixed(3) + ')';
        ctx.fillRect(x, 12, 1, 64);
      }

      ctx.beginPath();
      for (var i = 0; i < pattern.length; i++) {
        var py = canvas.height - 14 - pattern[i].intensity * 100;
        if (i === 0) ctx.moveTo(i, py);
        else ctx.lineTo(i, py);
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function tick() {
      drawFrame();
      if (!isReducedMotionActive()) {
        phase += 0.05;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    slitsSlider.addEventListener('input', function () {
      params.slits = parseInt(slitsSlider.value, 10);
      slitsVal.textContent = String(params.slits);
      drawFrame();
    });

    tick();

    return {
      destroy: function () {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    evaluateFraunhoferIntensity: evaluateFraunhoferIntensity,
    sampleDiffractionPattern: sampleDiffractionPattern,
    isReducedMotionActive: isReducedMotionActive,
    mount: mount
  };
}));
