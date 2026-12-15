(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeParallaxReliefLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function fract(x) {
    return x - Math.floor(x);
  }

  function sampleHeightmap(u, v, pattern) {
    var pat = pattern || 'cobble';
    if (pat === 'brick') {
      var row = Math.floor(v * 4);
      var offset = (row % 2) * 0.5;
      var bu = fract(u * 2 + offset);
      var bv = fract(v * 4);
      var mx = Math.min(bu, 1 - bu);
      var my = Math.min(bv, 1 - bv);
      var edge = Math.min(mx * 2, my * 2);
      return Math.max(0, Math.min(1, edge * 3.2));
    }
    // Procedural cobblestone
    var cx = fract(u * 3) - 0.5;
    var cy = fract(v * 3) - 0.5;
    var dist = Math.hypot(cx, cy);
    var dome = Math.max(0, 1 - (dist / 0.48) * (dist / 0.48));
    return Math.max(0, Math.min(1, dome));
  }

  function computeTangentNormal(u, v, pattern, heightScale) {
    var eps = 0.004;
    var scale = heightScale !== undefined ? heightScale : 0.12;
    var hL = sampleHeightmap(u - eps, v, pattern);
    var hR = sampleHeightmap(u + eps, v, pattern);
    var hD = sampleHeightmap(u, v - eps, pattern);
    var hU = sampleHeightmap(u, v + eps, pattern);

    var dx = ((hR - hL) / (2 * eps)) * scale;
    var dy = ((hU - hD) / (2 * eps)) * scale;
    var nx = -dx;
    var ny = -dy;
    var nz = 1.0;
    var len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  function rayMarchRelief(u0, v0, viewDir, opts) {
    var options = opts || {};
    var pattern = options.pattern || 'cobble';
    var heightScale = options.heightScale !== undefined ? options.heightScale : 0.14;
    var linearSteps = Math.max(4, options.linearSteps || 16);
    var binarySteps = Math.max(1, options.binarySteps || 6);

    var vz = Math.max(0.15, Math.abs(viewDir.z || 0.7));
    var du = (viewDir.x / vz) * heightScale;
    var dv = (viewDir.y / vz) * heightScale;

    var layerDepth = 1.0 / linearSteps;
    var currentDepth = 0;
    var u = u0;
    var v = v0;
    var depthTrace = [0];

    for (var i = 0; i < linearSteps; i++) {
      var surfaceDepth = 1.0 - sampleHeightmap(u, v, pattern);
      if (currentDepth >= surfaceDepth) {
        break;
      }
      currentDepth += layerDepth;
      u -= du * layerDepth;
      v -= dv * layerDepth;
      depthTrace.push(currentDepth);
    }

    // Binary interval refinement
    var lo = Math.max(0, currentDepth - layerDepth);
    var hi = Math.min(1, currentDepth);
    var intervalWidths = [hi - lo];

    for (var b = 0; b < binarySteps; b++) {
      var mid = 0.5 * (lo + hi);
      var mu = u0 - du * mid;
      var mv = v0 - dv * mid;
      var sDepth = 1.0 - sampleHeightmap(mu, mv, pattern);
      if (mid >= sDepth) {
        hi = mid;
      } else {
        lo = mid;
      }
      intervalWidths.push(hi - lo);
    }

    var finalDepth = 0.5 * (lo + hi);
    return {
      u: u0 - du * finalDepth,
      v: v0 - dv * finalDepth,
      depth: finalDepth,
      depthTrace: depthTrace,
      intervalWidths: intervalWidths
    };
  }

  function computeSelfShadow(u, v, depth, lightDir, opts) {
    var options = opts || {};
    var pattern = options.pattern || 'cobble';
    var heightScale = options.heightScale !== undefined ? options.heightScale : 0.14;
    var steps = 10;
    var lz = Math.max(0.2, lightDir.z || 0.7);
    var lu = (lightDir.x / lz) * heightScale;
    var lv = (lightDir.y / lz) * heightScale;

    var dStep = depth / steps;
    var curD = depth;
    for (var i = 1; i <= steps; i++) {
      curD -= dStep;
      var su = u + lu * (i * dStep);
      var sv = v + lv * (i * dStep);
      var surfD = 1.0 - sampleHeightmap(su, sv, pattern);
      if (surfD < curD - 0.02) {
        return 0.25;
      }
    }
    return 1.0;
  }

  var modalEl = null;

  function renderReliefCanvas(canvas, azimuthDeg, elevationDeg, heightScale, pattern) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var img = ctx.createImageData(w, h);
    var data = img.data;

    var az = (azimuthDeg * Math.PI) / 180;
    var el = (elevationDeg * Math.PI) / 180;
    var viewDir = {
      x: Math.cos(az) * Math.cos(el),
      y: Math.sin(az) * Math.cos(el),
      z: Math.max(0.25, Math.sin(el))
    };
    var lightDir = { x: 0.55, y: -0.45, z: 0.7 };
    var lLen = Math.hypot(lightDir.x, lightDir.y, lightDir.z);
    lightDir.x /= lLen;
    lightDir.y /= lLen;
    lightDir.z /= lLen;

    for (var py = 0; py < h; py++) {
      for (var px = 0; px < w; px++) {
        var u0 = px / w;
        var v0 = py / h;
        var hit = rayMarchRelief(u0, v0, viewDir, {
          pattern: pattern,
          heightScale: heightScale,
          linearSteps: 12,
          binarySteps: 5
        });
        var n = computeTangentNormal(hit.u, hit.v, pattern, heightScale * 2.2);
        var ndotl = Math.max(0.12, n.x * lightDir.x + n.y * lightDir.y + n.z * lightDir.z);
        var shadow = computeSelfShadow(hit.u, hit.v, hit.depth, lightDir, {
          pattern: pattern,
          heightScale: heightScale
        });
        var lit = ndotl * shadow;

        var idx = (py * w + px) * 4;
        if (pattern === 'brick') {
          data[idx] = Math.min(255, Math.round(185 * lit));
          data[idx + 1] = Math.min(255, Math.round(95 * lit));
          data[idx + 2] = Math.min(255, Math.round(75 * lit));
        } else {
          data[idx] = Math.min(255, Math.round(150 * lit));
          data[idx + 1] = Math.min(255, Math.round(165 * lit));
          data[idx + 2] = Math.min(255, Math.round(185 * lit));
        }
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'prl-modal is-open';
    modalEl.innerHTML =
      '<div class="prl-dialog" role="dialog" aria-modal="true" aria-label="Steep Parallax Relief Lab">' +
      '  <div class="prl-header">' +
      '    <h2>Steep Parallax-Occlusion &amp; Relief Ray-Stepper</h2>' +
      '    <button type="button" class="prl-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="prl-controls">' +
      '    <label>Azimuth (deg): <input type="range" id="prl-az" min="0" max="360" step="5" value="35"></label>' +
      '    <label>Elevation (deg): <input type="range" id="prl-el" min="20" max="85" step="5" value="50"></label>' +
      '    <label>Height Scale: <input type="range" id="prl-scale" min="0.04" max="0.24" step="0.02" value="0.14"></label>' +
      '    <label>Pattern: <select id="prl-pat"><option value="cobble">Cobblestone</option><option value="brick">Brick</option></select></label>' +
      '  </div>' +
      '  <canvas id="prl-canvas" width="320" height="220"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#prl-canvas');
    var azEl = modalEl.querySelector('#prl-az');
    var elEl = modalEl.querySelector('#prl-el');
    var scaleEl = modalEl.querySelector('#prl-scale');
    var patEl = modalEl.querySelector('#prl-pat');

    function update() {
      renderReliefCanvas(
        canvas,
        parseFloat(azEl.value),
        parseFloat(elEl.value),
        parseFloat(scaleEl.value),
        patEl.value
      );
    }

    azEl.addEventListener('input', update);
    elEl.addEventListener('input', update);
    scaleEl.addEventListener('input', update);
    patEl.addEventListener('change', update);
    modalEl.querySelector('.prl-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    sampleHeightmap: sampleHeightmap,
    computeTangentNormal: computeTangentNormal,
    rayMarchRelief: rayMarchRelief,
    computeSelfShadow: computeSelfShadow,
    openModal: openModal,
    closeModal: closeModal
  };
});
