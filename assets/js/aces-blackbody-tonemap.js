(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeAcesBlackbodyTonemap = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function gaussianFit(x, mu, sigma1, sigma2) {
    var t = (x - mu) / (x < mu ? sigma1 : sigma2);
    return Math.exp(-0.5 * t * t);
  }

  function cie1931XYZ(nm) {
    var x = 1.056 * gaussianFit(nm, 599.8, 37.9, 31.0) +
            0.362 * gaussianFit(nm, 442.0, 16.0, 26.7) -
            0.065 * gaussianFit(nm, 501.1, 20.4, 26.2);
    var y = 0.821 * gaussianFit(nm, 568.8, 46.9, 40.5) +
            0.286 * gaussianFit(nm, 530.9, 16.3, 31.1);
    var z = 1.217 * gaussianFit(nm, 437.0, 11.8, 36.0) +
            0.681 * gaussianFit(nm, 459.0, 26.0, 13.8);
    return [Math.max(0, x), Math.max(0, y), Math.max(0, z)];
  }

  function planckBlackbodyXYZ(kelvin) {
    var T = Math.max(1000, Math.min(15000, Number.isFinite(kelvin) ? kelvin : 6504));
    var c2 = 1.438777e7; // nm * K
    var X = 0;
    var Y = 0;
    var Z = 0;

    for (var nm = 380; nm <= 780; nm += 10) {
      var lambda5 = Math.pow(nm / 550, 5);
      var expTerm = Math.exp(Math.min(70, c2 / (nm * T))) - 1;
      var radiance = 1 / (lambda5 * expTerm);
      var cmf = cie1931XYZ(nm);
      X += radiance * cmf[0];
      Y += radiance * cmf[1];
      Z += radiance * cmf[2];
    }

    var sum = X + Y + Z || 1;
    var cx = X / sum;
    var cy = Y / sum;

    // XYZ to linear sRGB (D65)
    var xn = X / (Y || 1);
    var yn = 1.0;
    var zn = Z / (Y || 1);
    var r = 3.2406 * xn - 1.5372 * yn - 0.4986 * zn;
    var g = -0.9689 * xn + 1.8758 * yn + 0.0415 * zn;
    var b = 0.0557 * xn - 0.2040 * yn + 1.0570 * zn;
    var maxC = Math.max(1e-6, r, g, b);

    return {
      x: cx,
      y: cy,
      rgb: [Math.max(0, r / maxC), Math.max(0, g / maxC), Math.max(0, b / maxC)]
    };
  }

  function tonemapReinhard(rgb) {
    return rgb.map(function (c) {
      var v = Math.max(0, c);
      return v / (1 + v);
    });
  }

  function hablePartial(x) {
    var A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;
    return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;
  }

  function tonemapUncharted2(rgb) {
    var whiteScale = 1.0 / hablePartial(11.2);
    return rgb.map(function (c) {
      var v = Math.max(0, c);
      return Math.max(0, Math.min(1, hablePartial(v * 2.0) * whiteScale));
    });
  }

  function tonemapACES(rgb) {
    var a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return rgb.map(function (v) {
      var x = Math.max(0, v);
      var out = (x * (a * x + b)) / (x * (c * x + d) + e);
      return Math.max(0, Math.min(1, out));
    });
  }

  function agxDefaultContrastApprox(x) {
    var x2 = x * x;
    var x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }

  function tonemapAgX(rgb) {
    var r = Math.max(1e-6, rgb[0]);
    var g = Math.max(1e-6, rgb[1]);
    var b = Math.max(1e-6, rgb[2]);

    // AgX inset matrix
    var ir = 0.84247906 * r + 0.07843360 * g + 0.07922375 * b;
    var ig = 0.04232824 * r + 0.87846864 * g + 0.07916613 * b;
    var ib = 0.04237565 * r + 0.07843360 * g + 0.87914297 * b;

    var minEv = -12.47393;
    var maxEv = 4.026069;

    function logEncode(v) {
      var lg = Math.log2(Math.max(1e-6, v));
      var norm = (lg - minEv) / (maxEv - minEv);
      var clamped = Math.max(0, Math.min(1, norm));
      return Math.max(0, Math.min(1, agxDefaultContrastApprox(clamped)));
    }

    var cr = logEncode(ir);
    var cg = logEncode(ig);
    var cb = logEncode(ib);

    // AgX outset matrix
    var or = 1.19687900 * cr - 0.09802088 * cg - 0.09902974 * cb;
    var og = -0.05289685 * cr + 1.15190313 * cg - 0.09896118 * cb;
    var ob = -0.05297163 * cr - 0.09804345 * cg + 1.15107367 * cb;

    return [
      Math.max(0, Math.min(1, or)),
      Math.max(0, Math.min(1, og)),
      Math.max(0, Math.min(1, ob))
    ];
  }

  function linearToSrgb(c) {
    var v = Math.max(0, Math.min(1, c));
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }

  var modalEl = null;

  function drawComparison(canvas, kelvin, ev) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var bb = planckBlackbodyXYZ(kelvin);
    var exposure = Math.pow(2, ev);

    var curves = [
      { name: 'Reinhard', fn: tonemapReinhard },
      { name: 'Uncharted2', fn: tonemapUncharted2 },
      { name: 'ACES Fitted', fn: tonemapACES },
      { name: 'AgX', fn: tonemapAgX }
    ];

    var rowH = Math.floor(h / curves.length);
    for (var r = 0; r < curves.length; r++) {
      var y0 = r * rowH;
      for (var x = 0; x < w; x++) {
        var ramp = Math.pow(2, (x / w) * 8 - 2) * exposure;
        var hdr = [bb.rgb[0] * ramp, bb.rgb[1] * ramp, bb.rgb[2] * ramp];
        var mapped = curves[r].fn(hdr);
        var sr = Math.round(linearToSrgb(mapped[0]) * 255);
        var sg = Math.round(linearToSrgb(mapped[1]) * 255);
        var sb = Math.round(linearToSrgb(mapped[2]) * 255);
        ctx.fillStyle = 'rgb(' + sr + ',' + sg + ',' + sb + ')';
        ctx.fillRect(x, y0, 1, rowH - 2);
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(8, y0 + 8, 108, 22);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(curves[r].name, 14, y0 + 23);
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'abt-modal is-open';
    modalEl.innerHTML =
      '<div class="abt-dialog" role="dialog" aria-modal="true" aria-label="Planckian Blackbody and Tone-Mapping Studio">' +
      '  <div class="abt-header">' +
      '    <h2>Planckian Blackbody &amp; ACES / AgX Tone-Mapper</h2>' +
      '    <button type="button" class="abt-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="abt-controls">' +
      '    <label>Color Temperature (K): <input type="range" id="abt-kelvin" min="1500" max="15000" step="100" value="6500"></label>' +
      '    <label>HDR Exposure (EV): <input type="range" id="abt-ev" min="-3" max="5" step="0.25" value="0.5"></label>' +
      '  </div>' +
      '  <canvas id="abt-canvas" width="640" height="260"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#abt-canvas');
    var kEl = modalEl.querySelector('#abt-kelvin');
    var evEl = modalEl.querySelector('#abt-ev');

    function update() {
      drawComparison(canvas, parseFloat(kEl.value), parseFloat(evEl.value));
    }

    kEl.addEventListener('input', update);
    evEl.addEventListener('input', update);
    modalEl.querySelector('.abt-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    planckBlackbodyXYZ: planckBlackbodyXYZ,
    tonemapReinhard: tonemapReinhard,
    tonemapUncharted2: tonemapUncharted2,
    tonemapACES: tonemapACES,
    tonemapAgX: tonemapAgX,
    openModal: openModal,
    closeModal: closeModal
  };
});
