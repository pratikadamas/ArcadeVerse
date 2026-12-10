(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGouraudPhongBlinn = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function normalize3(v) {
    var len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function barycentricWeights(px, py, ax, ay, bx, by, cx, cy) {
    var denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denom) < 1e-9) return null;
    var w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom;
    var w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom;
    var w2 = 1.0 - w0 - w1;
    return { w0: w0, w1: w1, w2: w2 };
  }

  function blinnPhongShade(normal, lightDir, viewDir, shininess) {
    var n = normalize3(normal);
    var l = normalize3(lightDir);
    var v = normalize3(viewDir);
    var h = normalize3([l[0] + v[0], l[1] + v[1], l[2] + v[2]]);

    var diff = Math.max(0, dot3(n, l));
    var ndoth = Math.max(0, dot3(n, h));
    var spec = diff > 0 ? Math.pow(ndoth, shininess || 32) : 0;
    return {
      diffuse: diff,
      specular: spec,
      ndoth: ndoth,
      intensity: Math.min(1.0, 0.12 + 0.68 * diff + 0.65 * spec)
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    mode: "blinn",
    shininess: 32,
    lightAz: 0.6
  };

  function renderMesh() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("gpb-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var img = ctx.createImageData(w, h);
    var cx = w * 0.5;
    var cy = h * 0.5;
    var r = Math.min(w, h) * 0.4;

    var lightDir = normalize3([Math.sin(state.lightAz), 0.45, Math.cos(state.lightAz)]);
    var viewDir = [0, 0, 1];

    // Coarse 8x8 angular tessellation for Flat/Gouraud vs per-pixel Blinn-Phong
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        var dx = (x - cx) / r;
        var dy = (cy - y) / r;
        var d2 = dx * dx + dy * dy;
        if (d2 > 1.0) {
          img.data[idx] = 6;
          img.data[idx + 1] = 10;
          img.data[idx + 2] = 18;
          img.data[idx + 3] = 255;
          continue;
        }
        var dz = Math.sqrt(1.0 - d2);
        var nx = dx;
        var ny = dy;
        var nz = dz;
        if (state.mode === "flat") {
          nx = Math.round(dx * 4) / 4;
          ny = Math.round(dy * 4) / 4;
          nz = Math.sqrt(Math.max(0.01, 1.0 - nx * nx - ny * ny));
        }
        var res = blinnPhongShade([nx, ny, nz], lightDir, viewDir, state.shininess);
        var val = state.mode === "gouraud" ? 0.12 + 0.72 * res.diffuse : res.intensity;
        img.data[idx] = Math.min(255, Math.round(val * 90 + res.specular * 165));
        img.data[idx + 1] = Math.min(255, Math.round(val * 180 + res.specular * 75));
        img.data[idx + 2] = Math.min(255, Math.round(val * 245));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "gpb-modal";
    modal.innerHTML =
      '<div class="gpb-panel">' +
      '  <div class="gpb-header">' +
      '    <h2 class="gpb-title">Flat vs. Gouraud vs. Blinn-Phong Lab</h2>' +
      '    <button class="gpb-close-btn" id="gpb-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="gpb-body">' +
      '    <canvas id="gpb-canvas" width="260" height="260"></canvas>' +
      '    <div class="gpb-controls">' +
      '      <div class="gpb-group">' +
      '        <div class="gpb-label">Shading Model</div>' +
      '        <button class="gpb-btn" data-mode="flat">Flat (Faceted)</button>' +
      '        <button class="gpb-btn" data-mode="gouraud">Gouraud (Diffuse)</button>' +
      '        <button class="gpb-btn gpb-active" data-mode="blinn">Blinn-Phong (Half-Vector)</button>' +
      "      </div>" +
      '      <div class="gpb-group">' +
      '        <div class="gpb-row"><span>Shininess</span><span class="gpb-val" id="gpb-sh-val">32</span></div>' +
      '        <input class="gpb-slider" id="gpb-sh" type="range" min="4" max="128" step="4" value="32">' +
      '        <div class="gpb-row"><span>Light Azimuth</span><span class="gpb-val" id="gpb-az-val">0.60</span></div>' +
      '        <input class="gpb-slider" id="gpb-az" type="range" min="-1.5" max="1.5" step="0.1" value="0.6">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="gpb-stats"><span>Barycentric Normal Interpolation</span><span>H = normalize(L + V)</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".gpb-btn[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".gpb-btn[data-mode]").forEach(function (b) {
          b.classList.remove("gpb-active");
        });
        btn.classList.add("gpb-active");
        state.mode = btn.getAttribute("data-mode");
        renderMesh();
      });
    });

    document.getElementById("gpb-sh").addEventListener("input", function (e) {
      state.shininess = parseInt(e.target.value, 10);
      document.getElementById("gpb-sh-val").textContent = String(state.shininess);
      renderMesh();
    });
    document.getElementById("gpb-az").addEventListener("input", function (e) {
      state.lightAz = parseFloat(e.target.value);
      document.getElementById("gpb-az-val").textContent = state.lightAz.toFixed(2);
      renderMesh();
    });
    document.getElementById("gpb-close-btn").addEventListener("click", closeModal);
    renderMesh();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    barycentricWeights: barycentricWeights,
    blinnPhongShade: blinnPhongShade,
    openModal: openModal,
    closeModal: closeModal
  };
});
