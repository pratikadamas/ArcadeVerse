(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePbrIridescenceThinfilm = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function fresnelDielectric(cosThetaI, n1, n2) {
    var c = Math.max(0, Math.min(1, cosThetaI));
    var eta = n1 / n2;
    var sin2T = eta * eta * (1.0 - c * c);
    if (sin2T >= 1.0) return 1.0;
    var cosT = Math.sqrt(1.0 - sin2T);
    var rs = (n1 * c - n2 * cosT) / (n1 * c + n2 * cosT);
    var rp = (n2 * c - n1 * cosT) / (n2 * c + n1 * cosT);
    return Math.max(0, Math.min(1, 0.5 * (rs * rs + rp * rp)));
  }

  /**
   * Airy thin-film interference reflectance in [0, 1].
   * Reduces to bulk Fresnel reflectance (n1 -> n2) when thicknessNm === 0.
   */
  function airyThinFilmReflectance(wavelengthNm, thicknessNm, cosThetaI, n1, nFilm, n2) {
    var c1 = Math.max(0, Math.min(1, cosThetaI));
    var sin2T = (n1 / nFilm) * (n1 / nFilm) * (1.0 - c1 * c1);
    if (sin2T >= 1.0) return 1.0;
    var cosT = Math.sqrt(1.0 - sin2T);

    var r12s = (n1 * c1 - nFilm * cosT) / (n1 * c1 + nFilm * cosT);
    var r12p = (nFilm * c1 - n1 * cosT) / (nFilm * c1 + n1 * cosT);
    var sin2T2 = (nFilm / n2) * (nFilm / n2) * (1.0 - cosT * cosT);
    if (sin2T2 >= 1.0) return 1.0;
    var cosT2 = Math.sqrt(1.0 - sin2T2);
    var r23s = (nFilm * cosT - n2 * cosT2) / (nFilm * cosT + n2 * cosT2);
    var r23p = (n2 * cosT - nFilm * cosT2) / (n2 * cosT + nFilm * cosT2);

    var delta = (4.0 * Math.PI * nFilm * thicknessNm * cosT) / Math.max(1, wavelengthNm);
    var cosD = Math.cos(delta);
    var rs = (r12s * r12s + r23s * r23s + 2.0 * r12s * r23s * cosD) /
      Math.max(1e-12, 1.0 + r12s * r12s * r23s * r23s + 2.0 * r12s * r23s * cosD);
    var rp = (r12p * r12p + r23p * r23p + 2.0 * r12p * r23p * cosD) /
      Math.max(1e-12, 1.0 + r12p * r12p * r23p * r23p + 2.0 * r12p * r23p * cosD);
    return Math.max(0, Math.min(1, 0.5 * (rs + rp)));
  }

  function thinFilmSrgb(thicknessNm, cosThetaI, n1, nFilm, n2) {
    var bands = [630, 532, 465];
    var rgb = [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      rgb[i] = airyThinFilmReflectance(bands[i], thicknessNm, cosThetaI, n1, nFilm, n2);
    }
    return {
      r: Math.min(1, Math.pow(rgb[0], 0.45)),
      g: Math.min(1, Math.pow(rgb[1], 0.45)),
      b: Math.min(1, Math.pow(rgb[2], 0.45))
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    thickness: 380,
    ior: 1.38,
    phase: 0,
    rafId: null
  };

  function renderBubble() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("pit-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var img = ctx.createImageData(w, h);
    var cx = w * 0.5;
    var cy = h * 0.5;
    var rMax = Math.min(w, h) * 0.42;
    state.phase += 0.03;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        var dx = (x - cx) / rMax;
        var dy = (y - cy) / rMax;
        var r2 = dx * dx + dy * dy;
        if (r2 > 1.0) {
          img.data[idx] = 6;
          img.data[idx + 1] = 10;
          img.data[idx + 2] = 18;
          img.data[idx + 3] = 255;
        } else {
          var cosTheta = Math.sqrt(1.0 - r2);
          var localThick = state.thickness + 120 * Math.sin(dx * 3.0 + state.phase) * Math.cos(dy * 3.0);
          var c = thinFilmSrgb(Math.max(50, localThick), cosTheta, 1.0, state.ior, 1.0);
          img.data[idx] = Math.round(c.r * 255);
          img.data[idx + 1] = Math.round(c.g * 255);
          img.data[idx + 2] = Math.round(c.b * 255);
          img.data[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    state.rafId = requestAnimationFrame(renderBubble);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "pit-modal";
    modal.innerHTML =
      '<div class="pit-panel">' +
      '  <div class="pit-header">' +
      '    <h2 class="pit-title">Thin-Film Interference &amp; Soap-Bubble BRDF</h2>' +
      '    <button class="pit-close-btn" id="pit-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="pit-body">' +
      '    <canvas id="pit-canvas" width="240" height="240"></canvas>' +
      '    <div class="pit-controls">' +
      '      <div class="pit-group">' +
      '        <div class="pit-row"><span>Film Thickness (nm)</span><span class="pit-val" id="pit-t-val">380</span></div>' +
      '        <input class="pit-slider" id="pit-thick" type="range" min="100" max="1200" step="10" value="380">' +
      '        <div class="pit-row"><span>Film IOR (n)</span><span class="pit-val" id="pit-n-val">1.38</span></div>' +
      '        <input class="pit-slider" id="pit-ior" type="range" min="1.20" max="2.20" step="0.02" value="1.38">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="pit-stats"><span>Airy Summation</span><span>Energy Conserving [0, 1]</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("pit-thick").addEventListener("input", function (e) {
      state.thickness = parseInt(e.target.value, 10);
      document.getElementById("pit-t-val").textContent = String(state.thickness);
    });
    document.getElementById("pit-ior").addEventListener("input", function (e) {
      state.ior = parseFloat(e.target.value);
      document.getElementById("pit-n-val").textContent = state.ior.toFixed(2);
    });
    document.getElementById("pit-close-btn").addEventListener("click", closeModal);
    renderBubble();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    fresnelDielectric: fresnelDielectric,
    airyThinFilmReflectance: airyThinFilmReflectance,
    thinFilmSrgb: thinFilmSrgb,
    openModal: openModal,
    closeModal: closeModal
  };
});
