(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGuidedFilterRetinex = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Build (width+1) x (height+1) 2D integral image (summed-area table).
   */
  function buildIntegralImage(data, width, height) {
    var stride = width + 1;
    var sat = new Float64Array(stride * (height + 1));
    for (var y = 0; y < height; y++) {
      var rowSum = 0;
      var srcOff = y * width;
      var dstOff = (y + 1) * stride;
      var prevOff = y * stride;
      for (var x = 0; x < width; x++) {
        rowSum += data[srcOff + x];
        sat[dstOff + x + 1] = sat[prevOff + x + 1] + rowSum;
      }
    }
    return sat;
  }

  /**
   * O(1) box sum over inclusive rectangle [x0..x1, y0..y1].
   */
  function boxSum(sat, width, height, x0, y0, x1, y1) {
    var cx0 = Math.max(0, x0);
    var cy0 = Math.max(0, y0);
    var cx1 = Math.min(width - 1, x1);
    var cy1 = Math.min(height - 1, y1);
    if (cx1 < cx0 || cy1 < cy0) return 0;

    var stride = width + 1;
    var A = sat[cy0 * stride + cx0];
    var B = sat[cy0 * stride + (cx1 + 1)];
    var C = sat[(cy1 + 1) * stride + cx0];
    var D = sat[(cy1 + 1) * stride + (cx1 + 1)];
    return D - B - C + A;
  }

  /**
   * O(1)-per-pixel box mean using integral image.
   */
  function boxMean(data, width, height, radius) {
    var sat = buildIntegralImage(data, width, height);
    var out = new Float64Array(width * height);
    var r = Math.max(0, radius | 0);
    for (var y = 0; y < height; y++) {
      var y0 = Math.max(0, y - r);
      var y1 = Math.min(height - 1, y + r);
      var hCount = y1 - y0 + 1;
      for (var x = 0; x < width; x++) {
        var x0 = Math.max(0, x - r);
        var x1 = Math.min(width - 1, x + r);
        var area = (x1 - x0 + 1) * hCount;
        out[y * width + x] = boxSum(sat, width, height, x0, y0, x1, y1) / area;
      }
    }
    return out;
  }

  /**
   * Guided Image Filter: q = meanA * I + meanB
   */
  function guidedFilter(I, p, width, height, radius, eps) {
    var n = width * height;
    var reg = typeof eps === "number" ? eps : 0.01;
    var r = typeof radius === "number" ? radius : 4;

    var II = new Float64Array(n);
    var IP = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      II[i] = I[i] * I[i];
      IP[i] = I[i] * p[i];
    }

    var meanI = boxMean(I, width, height, r);
    var meanP = boxMean(p, width, height, r);
    var meanII = boxMean(II, width, height, r);
    var meanIP = boxMean(IP, width, height, r);

    var a = new Float64Array(n);
    var b = new Float64Array(n);
    for (var j = 0; j < n; j++) {
      var varI = meanII[j] - meanI[j] * meanI[j];
      var covIP = meanIP[j] - meanI[j] * meanP[j];
      a[j] = covIP / (varI + reg);
      b[j] = meanP[j] - a[j] * meanI[j];
    }

    var meanA = boxMean(a, width, height, r);
    var meanB = boxMean(b, width, height, r);

    var q = new Float64Array(n);
    for (var k = 0; k < n; k++) {
      q[k] = meanA[k] * I[k] + meanB[k];
    }
    return q;
  }

  /**
   * Retinex detail enhancement using Guided Filter base/detail decomposition.
   */
  function retinexEnhance(luma, width, height, radius, eps, detailBoost) {
    var base = guidedFilter(luma, luma, width, height, radius, eps);
    var boost = typeof detailBoost === "number" ? detailBoost : 2.0;
    var out = new Float64Array(width * height);
    for (var i = 0; i < luma.length; i++) {
      var detail = luma[i] - base[i];
      var val = base[i] * 0.85 + 0.08 + boost * detail;
      out[i] = Math.max(0, Math.min(1, val));
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    width: 320,
    height: 220,
    radius: 6,
    eps: 0.02,
    boost: 2.2,
    splitX: 0.5,
    srcRgb: null,
    srcLuma: null
  };

  function generateTestScene(w, h) {
    var rgb = new Uint8ClampedArray(w * h * 4);
    var luma = new Float64Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        var nx = x / w;
        var ny = y / h;
        // Bright sky top, deep shadow bottom-left, fine checkerboard texture
        var sky = ny < 0.45 ? 0.75 + 0.15 * Math.sin(nx * 6) : 0.14 + 0.08 * nx;
        var tex = ((x >> 2) + (y >> 2)) % 2 === 0 ? 0.05 : -0.05;
        var lum = Math.max(0.02, Math.min(0.98, sky + tex));
        luma[idx] = lum;
        var c = Math.round(lum * 255);
        rgb[idx * 4] = Math.min(255, c + (ny < 0.45 ? 10 : 0));
        rgb[idx * 4 + 1] = c;
        rgb[idx * 4 + 2] = Math.min(255, c + (ny < 0.45 ? 25 : 5));
        rgb[idx * 4 + 3] = 255;
      }
    }
    state.srcRgb = rgb;
    state.srcLuma = luma;
  }

  function renderPreview() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("gfr-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = state.width;
    var h = state.height;
    var enhanced = retinexEnhance(state.srcLuma, w, h, state.radius, state.eps, state.boost);
    var img = ctx.createImageData(w, h);
    var splitPx = Math.floor(state.splitX * w);

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        var off = idx * 4;
        if (x < splitPx) {
          img.data[off] = state.srcRgb[off];
          img.data[off + 1] = state.srcRgb[off + 1];
          img.data[off + 2] = state.srcRgb[off + 2];
          img.data[off + 3] = 255;
        } else {
          var v = Math.round(enhanced[idx] * 255);
          img.data[off] = v;
          img.data[off + 1] = v;
          img.data[off + 2] = Math.min(255, v + 8);
          img.data[off + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitPx, 0);
    ctx.lineTo(splitPx, h);
    ctx.stroke();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    if (!state.srcLuma) generateTestScene(state.width, state.height);

    var modal = document.createElement("div");
    modal.className = "gfr-modal";
    modal.innerHTML =
      '<div class="gfr-panel">' +
      '  <div class="gfr-header">' +
      '    <h2 class="gfr-title">Retinex & Guided Edge-Filter Lab</h2>' +
      '    <button class="gfr-close-btn" id="gfr-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="gfr-body">' +
      '    <canvas id="gfr-canvas" width="320" height="220"></canvas>' +
      '    <div class="gfr-controls">' +
      '      <div class="gfr-group">' +
      '        <div class="gfr-row"><span>Filter Radius</span><span class="gfr-val" id="gfr-rad-val">6</span></div>' +
      '        <input class="gfr-slider" id="gfr-rad" type="range" min="1" max="16" step="1" value="6">' +
      "      </div>" +
      '      <div class="gfr-group">' +
      '        <div class="gfr-row"><span>Regularization (eps)</span><span class="gfr-val" id="gfr-eps-val">0.020</span></div>' +
      '        <input class="gfr-slider" id="gfr-eps" type="range" min="0.001" max="0.1" step="0.001" value="0.02">' +
      "      </div>" +
      '      <div class="gfr-group">' +
      '        <div class="gfr-row"><span>Detail Boost</span><span class="gfr-val" id="gfr-boost-val">2.2</span></div>' +
      '        <input class="gfr-slider" id="gfr-boost" type="range" min="1.0" max="4.0" step="0.1" value="2.2">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="gfr-stats"><span>Left: Original | Right: Guided Retinex</span><span>O(1) Integral-Image Box Filter</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("gfr-rad").addEventListener("input", function (e) {
      state.radius = parseInt(e.target.value, 10);
      document.getElementById("gfr-rad-val").textContent = String(state.radius);
      renderPreview();
    });
    document.getElementById("gfr-eps").addEventListener("input", function (e) {
      state.eps = parseFloat(e.target.value);
      document.getElementById("gfr-eps-val").textContent = state.eps.toFixed(3);
      renderPreview();
    });
    document.getElementById("gfr-boost").addEventListener("input", function (e) {
      state.boost = parseFloat(e.target.value);
      document.getElementById("gfr-boost-val").textContent = state.boost.toFixed(1);
      renderPreview();
    });
    document.getElementById("gfr-close-btn").addEventListener("click", closeModal);
    renderPreview();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    buildIntegralImage: buildIntegralImage,
    boxSum: boxSum,
    boxMean: boxMean,
    guidedFilter: guidedFilter,
    retinexEnhance: retinexEnhance,
    openModal: openModal,
    closeModal: closeModal
  };
});
