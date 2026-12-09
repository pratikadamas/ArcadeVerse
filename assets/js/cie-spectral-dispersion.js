(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCieSpectralDispersion = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var D65_WHITEPOINT = { x: 0.3127, y: 0.3290 };

  function gaussianPiecewise(x, mu, s1, s2) {
    var t = (x - mu) * (x < mu ? s1 : s2);
    return Math.exp(-0.5 * t * t);
  }

  /**
   * Wyman, Sloan, & Shirley (2013) analytic fit to CIE 1931 2-deg observer.
   * Returns nonnegative { x, y, z } for wavelength in nm (380..780).
   */
  function cie1931Fit(wavelengthNm) {
    var l = wavelengthNm;
    if (l < 380 || l > 780) return { x: 0, y: 0, z: 0 };
    var x =
      1.056 * gaussianPiecewise(l, 599.8, 0.0264, 0.0323) +
      0.362 * gaussianPiecewise(l, 442.0, 0.0624, 0.0374) -
      0.065 * gaussianPiecewise(l, 501.1, 0.0490, 0.0382);
    var y =
      0.821 * gaussianPiecewise(l, 568.8, 0.0213, 0.0247) +
      0.286 * gaussianPiecewise(l, 530.9, 0.0613, 0.0322);
    var z =
      1.217 * gaussianPiecewise(l, 437.0, 0.0845, 0.0278) +
      0.681 * gaussianPiecewise(l, 459.0, 0.0385, 0.0725);
    return {
      x: Math.max(0, x),
      y: Math.max(0, y),
      z: Math.max(0, z)
    };
  }

  function gammaEncode(c) {
    var clamped = Math.max(0, Math.min(1, c));
    return clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1.0 / 2.4) - 0.055;
  }

  /**
   * Convert CIE XYZ to gamut-clamped sRGB [0..1].
   */
  function xyzToSrgb(X, Y, Z) {
    var rLin = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
    var gLin = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
    var bLin = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    return {
      r: gammaEncode(rLin),
      g: gammaEncode(gLin),
      b: gammaEncode(bLin)
    };
  }

  /**
   * Planck's law spectral radiance at wavelengthNm and temperature kelvin.
   */
  function planckianSpectrum(wavelengthNm, kelvin) {
    var l = wavelengthNm * 1e-9;
    var T = Math.max(500, kelvin);
    var c1 = 3.7418e-16;
    var c2 = 1.4388e-2;
    var expTerm = Math.exp(Math.min(700, c2 / (l * T)));
    return c1 / (Math.pow(l, 5) * (expTerm - 1.0));
  }

  /**
   * Integrate blackbody spectrum against CIE 1931 observer.
   */
  function blackbodyXYZ(kelvin) {
    var X = 0;
    var Y = 0;
    var Z = 0;
    for (var nm = 380; nm <= 780; nm += 5) {
      var spd = planckianSpectrum(nm, kelvin);
      var cmf = cie1931Fit(nm);
      X += spd * cmf.x;
      Y += spd * cmf.y;
      Z += spd * cmf.z;
    }
    var norm = Y > 0 ? 1.0 / Y : 1.0;
    X *= norm;
    Y *= norm;
    Z *= norm;
    var sum = X + Y + Z || 1;
    return {
      X: X,
      Y: Y,
      Z: Z,
      x: X / sum,
      y: Y / sum,
      srgb: xyzToSrgb(X, Y, Z)
    };
  }

  /**
   * Soap-bubble thin-film interference reflectance in [0, 1].
   */
  function thinFilmReflectance(wavelengthNm, thicknessNm, nFilm, cosTheta) {
    var n = nFilm || 1.33;
    var ct = cosTheta || 1.0;
    var opd = 2.0 * n * thicknessNm * ct;
    var phase = (2.0 * Math.PI * opd) / wavelengthNm + Math.PI;
    return 0.5 * (1.0 - Math.cos(phase));
  }

  /**
   * Integrate thin-film reflectance under D65-like flat illuminant.
   */
  function thinFilmXYZ(thicknessNm, nFilm, cosTheta) {
    var X = 0;
    var Y = 0;
    var Z = 0;
    var yNorm = 0;
    for (var nm = 380; nm <= 780; nm += 5) {
      var r = thinFilmReflectance(nm, thicknessNm, nFilm, cosTheta);
      var cmf = cie1931Fit(nm);
      X += r * cmf.x;
      Y += r * cmf.y;
      Z += r * cmf.z;
      yNorm += cmf.y;
    }
    if (yNorm > 0) {
      X /= yNorm;
      Y /= yNorm;
      Z /= yNorm;
    }
    var sum = X + Y + Z || 1;
    return {
      X: X,
      Y: Y,
      Z: Z,
      x: X / sum,
      y: Y / sum,
      srgb: xyzToSrgb(X, Y, Z)
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    kelvin: 6500,
    thickness: 340
  };

  function srgbCss(c) {
    return (
      "rgb(" +
      Math.round(c.r * 255) +
      "," +
      Math.round(c.g * 255) +
      "," +
      Math.round(c.b * 255) +
      ")"
    );
  }

  function renderDiagram() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("csd-locus-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    function toPx(cx, cy) {
      return [24 + cx * (w - 48) * 1.15, h - 24 - cy * (h - 48) * 1.05];
    }

    // Spectral locus horseshoe
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var nm = 380; nm <= 700; nm += 5) {
      var cmf = cie1931Fit(nm);
      var s = cmf.x + cmf.y + cmf.z || 1;
      var pt = toPx(cmf.x / s, cmf.y / s);
      if (nm === 380) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.closePath();
    ctx.stroke();

    // Planckian locus curve
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var k = 2000; k <= 12000; k += 500) {
      var bb = blackbodyXYZ(k);
      var bpt = toPx(bb.x, bb.y);
      if (k === 2000) ctx.moveTo(bpt[0], bpt[1]);
      else ctx.lineTo(bpt[0], bpt[1]);
    }
    ctx.stroke();

    // Current Blackbody & Thin-Film markers
    var curBB = blackbodyXYZ(state.kelvin);
    var curTF = thinFilmXYZ(state.thickness, 1.33, 1.0);

    var bbPt = toPx(curBB.x, curBB.y);
    ctx.fillStyle = srgbCss(curBB.srgb);
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(bbPt[0], bbPt[1], 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    var tfPt = toPx(curTF.x, curTF.y);
    ctx.fillStyle = srgbCss(curTF.srgb);
    ctx.beginPath();
    ctx.arc(tfPt[0], tfPt[1], 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    var bbSwatch = document.getElementById("csd-bb-swatch");
    var tfSwatch = document.getElementById("csd-tf-swatch");
    if (bbSwatch) bbSwatch.style.background = srgbCss(curBB.srgb);
    if (tfSwatch) tfSwatch.style.background = srgbCss(curTF.srgb);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "csd-modal";
    modal.innerHTML =
      '<div class="csd-panel">' +
      '  <div class="csd-header">' +
      '    <h2 class="csd-title">CIE 1931 Spectral & Thin-Film Dispersion Lab</h2>' +
      '    <button class="csd-close-btn" id="csd-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="csd-body">' +
      '    <canvas id="csd-locus-canvas" width="360" height="300"></canvas>' +
      '    <div class="csd-controls">' +
      '      <div class="csd-group">' +
      '        <div class="csd-row"><span>Blackbody (K)</span><span class="csd-val" id="csd-k-val">6500</span></div>' +
      '        <input class="csd-slider" id="csd-k" type="range" min="1800" max="12000" step="100" value="6500">' +
      '        <div class="csd-swatch" id="csd-bb-swatch"></div>' +
      "      </div>" +
      '      <div class="csd-group">' +
      '        <div class="csd-row"><span>Soap Film (nm)</span><span class="csd-val" id="csd-t-val">340</span></div>' +
      '        <input class="csd-slider" id="csd-t" type="range" min="100" max="1200" step="5" value="340">' +
      '        <div class="csd-swatch" id="csd-tf-swatch"></div>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="csd-stats"><span>D65 Whitepoint: (0.3127, 0.3290)</span><span>380..780 nm CIE 1931</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("csd-k").addEventListener("input", function (e) {
      state.kelvin = parseInt(e.target.value, 10);
      document.getElementById("csd-k-val").textContent = String(state.kelvin);
      renderDiagram();
    });
    document.getElementById("csd-t").addEventListener("input", function (e) {
      state.thickness = parseInt(e.target.value, 10);
      document.getElementById("csd-t-val").textContent = String(state.thickness);
      renderDiagram();
    });
    document.getElementById("csd-close-btn").addEventListener("click", closeModal);
    renderDiagram();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    D65_WHITEPOINT: D65_WHITEPOINT,
    cie1931Fit: cie1931Fit,
    xyzToSrgb: xyzToSrgb,
    planckianSpectrum: planckianSpectrum,
    blackbodyXYZ: blackbodyXYZ,
    thinFilmReflectance: thinFilmReflectance,
    thinFilmXYZ: thinFilmXYZ,
    openModal: openModal,
    closeModal: closeModal
  };
});
