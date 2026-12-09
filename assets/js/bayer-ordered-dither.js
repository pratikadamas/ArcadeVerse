(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBayerOrderedDither = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Recursive Kronecker Bayer matrix generator for power-of-2 size n (2, 4, 8, 16).
   */
  function generateBayerMatrix(n) {
    if (n <= 2) {
      return [
        [0, 2],
        [3, 1]
      ];
    }
    var half = n >> 1;
    var sub = generateBayerMatrix(half);
    var mat = [];
    for (var y = 0; y < n; y++) {
      mat.push(new Int32Array(n));
    }
    for (var sy = 0; sy < half; sy++) {
      for (var sx = 0; sx < half; sx++) {
        var v = 4 * sub[sy][sx];
        mat[sy][sx] = v;
        mat[sy][sx + half] = v + 2;
        mat[sy + half][sx] = v + 3;
        mat[sy + half][sx + half] = v + 1;
      }
    }
    return mat;
  }

  function applyBayerDither(rgba, width, height, matrixSize, levels) {
    var n = matrixSize || 4;
    var lvls = Math.max(2, levels || 2);
    var mat = generateBayerMatrix(n);
    var n2 = n * n;
    var out = new Uint8ClampedArray(rgba.length);
    var step = 255 / (lvls - 1);

    for (var y = 0; y < height; y++) {
      var row = mat[y % n];
      for (var x = 0; x < width; x++) {
        var idx = (y * width + x) * 4;
        var threshold = (row[x % n] + 0.5) / n2 - 0.5;
        for (var c = 0; c < 3; c++) {
          var v = rgba[idx + c] / 255.0 + threshold / (lvls - 1);
          var q = Math.round(Math.max(0, Math.min(1, v)) * (lvls - 1));
          out[idx + c] = Math.round(q * step);
        }
        out[idx + 3] = 255;
      }
    }
    return out;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    width: 240,
    height: 180,
    matrixSize: 4,
    levels: 2,
    srcRgba: null
  };

  function generateTestImage(w, h) {
    var data = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        var nx = x / w;
        var ny = y / h;
        var rad = Math.exp(-((nx - 0.5) * (nx - 0.5) + (ny - 0.5) * (ny - 0.5)) * 6.0);
        data[idx] = Math.round((0.15 + 0.85 * rad) * 255);
        data[idx + 1] = Math.round((0.2 + 0.7 * nx) * 255);
        data[idx + 2] = Math.round((0.3 + 0.6 * ny) * 255);
        data[idx + 3] = 255;
      }
    }
    return data;
  }

  function renderDither() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("bod-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var dithered = applyBayerDither(
      state.srcRgba,
      state.width,
      state.height,
      state.matrixSize,
      state.levels
    );
    var off = document.createElement("canvas");
    off.width = state.width;
    off.height = state.height;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(state.width, state.height);
    img.data.set(dithered);
    offCtx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.srcRgba = generateTestImage(state.width, state.height);

    var modal = document.createElement("div");
    modal.className = "bod-modal";
    modal.innerHTML =
      '<div class="bod-panel">' +
      '  <div class="bod-header">' +
      '    <h2 class="bod-title">Recursive Bayer Matrix Ordered Dithering</h2>' +
      '    <button class="bod-close-btn" id="bod-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="bod-body">' +
      '    <canvas id="bod-canvas" width="380" height="285"></canvas>' +
      '    <div class="bod-controls">' +
      '      <div class="bod-group">' +
      '        <div class="bod-label">Bayer Matrix Size</div>' +
      '        <div class="bod-btn-row">' +
      '          <button class="bod-btn" data-sz="2">2x2</button>' +
      '          <button class="bod-btn bod-active" data-sz="4">4x4</button>' +
      '          <button class="bod-btn" data-sz="8">8x8</button>' +
      '          <button class="bod-btn" data-sz="16">16x16</button>' +
      "        </div>" +
      '        <div class="bod-row"><span>Palette Levels</span><span class="bod-val" id="bod-lvl-val">2</span></div>' +
      '        <input class="bod-slider" id="bod-lvl" type="range" min="2" max="8" step="1" value="2">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="bod-stats"><span>Kronecker 2^n x 2^n Matrix</span><span>Multi-Channel RGB Quantizer</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".bod-btn[data-sz]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".bod-btn[data-sz]").forEach(function (b) {
          b.classList.remove("bod-active");
        });
        btn.classList.add("bod-active");
        state.matrixSize = parseInt(btn.getAttribute("data-sz"), 10);
        renderDither();
      });
    });

    document.getElementById("bod-lvl").addEventListener("input", function (e) {
      state.levels = parseInt(e.target.value, 10);
      document.getElementById("bod-lvl-val").textContent = String(state.levels);
      renderDither();
    });
    document.getElementById("bod-close-btn").addEventListener("click", closeModal);
    renderDither();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    generateBayerMatrix: generateBayerMatrix,
    applyBayerDither: applyBayerDither,
    openModal: openModal,
    closeModal: closeModal
  };
});
