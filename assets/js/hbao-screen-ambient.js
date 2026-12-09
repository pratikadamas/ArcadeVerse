(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHbaoScreenAmbient = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function computeHBAO(heightfield, width, height, opts) {
    var o = opts || {};
    var dirs = o.directions || 8;
    var steps = o.steps || 8;
    var radius = o.radius || 12;
    var bias = typeof o.bias === "number" ? o.bias : 0.05;
    var intensity = typeof o.intensity === "number" ? o.intensity : 1.0;

    var ao = new Float32Array(width * height);
    var r2Max = radius * radius;

    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var h0 = heightfield[y * width + x];
        var occ = 0;

        for (var d = 0; d < dirs; d++) {
          var ang = (2.0 * Math.PI * d) / dirs;
          var dx = Math.cos(ang);
          var dy = Math.sin(ang);
          var maxSinH = 0;

          for (var s = 1; s <= steps; s++) {
            var dist = (radius * s) / steps;
            var sx = Math.round(x + dx * dist);
            var sy = Math.round(y + dy * dist);
            if (sx < 0 || sx >= width || sy < 0 || sy >= height) break;

            var dh = heightfield[sy * width + sx] - h0 - bias;
            if (dh > 0) {
              var len = Math.sqrt(dist * dist + dh * dh);
              var sinH = dh / len;
              var atten = Math.max(0, 1.0 - (dist * dist) / r2Max);
              var weighted = sinH * atten;
              if (weighted > maxSinH) maxSinH = weighted;
            }
          }
          occ += maxSinH;
        }

        var vis = 1.0 - (occ / dirs) * intensity;
        ao[y * width + x] = Math.max(0, Math.min(1, vis));
      }
    }
    return ao;
  }

  function generateCraterHeightfield(width, height) {
    var hf = new Float32Array(width * height);
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var nx = (x / width - 0.5) * 2.0;
        var ny = (y / height - 0.5) * 2.0;
        var r = Math.sqrt(nx * nx + ny * ny);
        var crater = -18.0 * Math.exp(-r * r * 6.0) + 10.0 * Math.exp(-Math.pow(r - 0.55, 2) * 28.0);
        var ripple = 3.0 * Math.sin(nx * 10.0) * Math.cos(ny * 10.0);
        hf[y * width + x] = crater + ripple;
      }
    }
    return hf;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    width: 180,
    height: 140,
    hf: null,
    radius: 14,
    bias: 0.05,
    intensity: 1.2
  };

  function renderHBAO() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("hbao-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = state.width;
    var h = state.height;
    var ao = computeHBAO(state.hf, w, h, {
      radius: state.radius,
      bias: state.bias,
      intensity: state.intensity
    });

    var off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(w, h);
    var splitX = Math.floor(w * 0.5);

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        var v = Math.round(ao[idx] * 255);
        if (x < splitX) {
          img.data[idx * 4] = v;
          img.data[idx * 4 + 1] = v;
          img.data[idx * 4 + 2] = v;
        } else {
          var shade = Math.max(0.2, Math.min(1.0, (state.hf[idx] + 20) / 40));
          img.data[idx * 4] = Math.round(v * shade * 0.85);
          img.data[idx * 4 + 1] = Math.round(v * shade * 0.95);
          img.data[idx * 4 + 2] = Math.round(v * shade);
        }
        img.data[idx * 4 + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(canvas.width * 0.5, 0);
    ctx.lineTo(canvas.width * 0.5, canvas.height);
    ctx.stroke();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.hf = generateCraterHeightfield(state.width, state.height);

    var modal = document.createElement("div");
    modal.className = "hbao-modal";
    modal.innerHTML =
      '<div class="hbao-panel">' +
      '  <div class="hbao-header">' +
      '    <h2 class="hbao-title">HBAO Heightfield Ray-Marching Visualizer</h2>' +
      '    <button class="hbao-close-btn" id="hbao-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="hbao-body">' +
      '    <canvas id="hbao-canvas" width="380" height="295"></canvas>' +
      '    <div class="hbao-controls">' +
      '      <div class="hbao-group">' +
      '        <div class="hbao-row"><span>Radius (px)</span><span class="hbao-val" id="hbao-rad-val">14</span></div>' +
      '        <input class="hbao-slider" id="hbao-rad" type="range" min="4" max="28" value="14">' +
      '        <div class="hbao-row"><span>Tangent Bias</span><span class="hbao-val" id="hbao-bias-val">0.05</span></div>' +
      '        <input class="hbao-slider" id="hbao-bias" type="range" min="0" max="0.5" step="0.05" value="0.05">' +
      '        <div class="hbao-row"><span>AO Intensity</span><span class="hbao-val" id="hbao-int-val">1.2</span></div>' +
      '        <input class="hbao-slider" id="hbao-int" type="range" min="0.2" max="2.5" step="0.1" value="1.2">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="hbao-stats"><span>Left: Raw AO | Right: Lit Heightfield</span><span>8-Direction Horizon March</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("hbao-rad").addEventListener("input", function (e) {
      state.radius = parseInt(e.target.value, 10);
      document.getElementById("hbao-rad-val").textContent = String(state.radius);
      renderHBAO();
    });
    document.getElementById("hbao-bias").addEventListener("input", function (e) {
      state.bias = parseFloat(e.target.value);
      document.getElementById("hbao-bias-val").textContent = state.bias.toFixed(2);
      renderHBAO();
    });
    document.getElementById("hbao-int").addEventListener("input", function (e) {
      state.intensity = parseFloat(e.target.value);
      document.getElementById("hbao-int-val").textContent = state.intensity.toFixed(1);
      renderHBAO();
    });
    document.getElementById("hbao-close-btn").addEventListener("click", closeModal);
    renderHBAO();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    computeHBAO: computeHBAO,
    generateCraterHeightfield: generateCraterHeightfield,
    openModal: openModal,
    closeModal: closeModal
  };
});
