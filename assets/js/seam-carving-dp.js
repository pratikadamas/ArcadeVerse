/**
 * ArcadeVerse - Content-Aware Seam Carving Image Resizer Using Dynamic Programming Energy Maps
 * Architectural Implementation for Issue #1807
 *
 * - Dual-gradient energy map (|dI/dx| + |dI/dy|) with Keep (+1) / Remove (-1) protection masks.
 * - Backward & Forward Dynamic Programming cumulative energy matrix M[y][x] and 8-connected
 *   vertical/horizontal seam backtracking + pixel-shift carving.
 * - 3 self-contained procedural scenes (Sunset Lighthouse, Geometric Pyramids, Low-Poly Mountains)
 *   plus local FileReader image upload (safely scaled <= 320px).
 * - Interactive Canvas studio with live Energy Heatmap, animated red seam highlight,
 *   and Green Keep / Red Remove mask painting brushes.
 * - 100% Pure Vanilla JS / HTML5 Canvas ImageData; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSeamCarvingDP = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MASK_PENALTY = 1000000;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  // =========================================================================
  // Dual-Gradient Energy Map & Dynamic Programming Seam Solver
  // =========================================================================

  /**
   * Computes dual-gradient energy: |dI/dx| + |dI/dy| summed over RGB channels.
   * Optional mask (Int8Array): +1 = Protect Keep (+1e6), -1 = Force Remove (-1e6).
   */
  function computeEnergyMap(buffer, mask) {
    var w = buffer.width;
    var h = buffer.height;
    var data = buffer.data;
    var energy = new Float64Array(w * h);

    for (var y = 0; y < h; y++) {
      var yu = y > 0 ? y - 1 : 0;
      var yd = y < h - 1 ? y + 1 : h - 1;
      for (var x = 0; x < w; x++) {
        var xl = x > 0 ? x - 1 : 0;
        var xr = x < w - 1 ? x + 1 : w - 1;

        var idxL = (y * w + xl) * 4;
        var idxR = (y * w + xr) * 4;
        var idxU = (yu * w + x) * 4;
        var idxD = (yd * w + x) * 4;

        var dx =
          Math.abs(data[idxR] - data[idxL]) +
          Math.abs(data[idxR + 1] - data[idxL + 1]) +
          Math.abs(data[idxR + 2] - data[idxL + 2]);
        var dy =
          Math.abs(data[idxD] - data[idxU]) +
          Math.abs(data[idxD + 1] - data[idxU + 1]) +
          Math.abs(data[idxD + 2] - data[idxU + 2]);

        var e = dx + dy;
        var pIdx = y * w + x;
        if (mask) {
          if (mask[pIdx] > 0) e += MASK_PENALTY;
          else if (mask[pIdx] < 0) e -= MASK_PENALTY;
        }
        energy[pIdx] = e;
      }
    }

    return energy;
  }

  function luminanceAt(data, w, x, y) {
    var idx = (y * w + x) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  /**
   * Finds the lowest-energy 8-connected vertical seam using Dynamic Programming.
   * Supports 'backward' (classic Avidan-Shamir) and 'forward' (Rubinstein) DP modes.
   */
  function findVerticalSeam(energy, width, height, mode, buffer) {
    var M = new Float64Array(width * height);
    var useForward = mode === 'forward' && buffer && buffer.data;

    for (var x0 = 0; x0 < width; x0++) {
      M[x0] = energy[x0];
    }

    for (var y = 1; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var best = M[(y - 1) * width + x];
        if (useForward) {
          var xl = x > 0 ? x - 1 : x;
          var xr = x < width - 1 ? x + 1 : x;
          var cU = Math.abs(
            luminanceAt(buffer.data, width, xr, y) - luminanceAt(buffer.data, width, xl, y)
          );
          var bestVal = best + cU;
          if (x > 0) {
            var cL =
              cU +
              Math.abs(
                luminanceAt(buffer.data, width, x, y - 1) -
                  luminanceAt(buffer.data, width, x - 1, y)
              );
            var candL = M[(y - 1) * width + (x - 1)] + cL;
            if (candL < bestVal) bestVal = candL;
          }
          if (x < width - 1) {
            var cR =
              cU +
              Math.abs(
                luminanceAt(buffer.data, width, x, y - 1) -
                  luminanceAt(buffer.data, width, x + 1, y)
              );
            var candR = M[(y - 1) * width + (x + 1)] + cR;
            if (candR < bestVal) bestVal = candR;
          }
          M[y * width + x] = energy[y * width + x] + bestVal;
        } else {
          if (x > 0 && M[(y - 1) * width + (x - 1)] < best) {
            best = M[(y - 1) * width + (x - 1)];
          }
          if (x < width - 1 && M[(y - 1) * width + (x + 1)] < best) {
            best = M[(y - 1) * width + (x + 1)];
          }
          M[y * width + x] = energy[y * width + x] + best;
        }
      }
    }

    // Find minimum in bottom row
    var minX = 0;
    var minCost = M[(height - 1) * width];
    for (var xb = 1; xb < width; xb++) {
      var val = M[(height - 1) * width + xb];
      if (val < minCost) {
        minCost = val;
        minX = xb;
      }
    }

    // Backtrack 8-connected path
    var seam = new Int32Array(height);
    seam[height - 1] = minX;
    var curX = minX;
    for (var yb = height - 2; yb >= 0; yb--) {
      var bestPrevX = curX;
      var bestPrevVal = M[yb * width + curX];
      if (curX > 0 && M[yb * width + (curX - 1)] < bestPrevVal) {
        bestPrevVal = M[yb * width + (curX - 1)];
        bestPrevX = curX - 1;
      }
      if (curX < width - 1 && M[yb * width + (curX + 1)] < bestPrevVal) {
        bestPrevX = curX + 1;
      }
      curX = bestPrevX;
      seam[yb] = curX;
    }

    return {
      seam: seam,
      totalCost: minCost,
      dpMatrix: M
    };
  }

  function transposeBuffer(buffer, mask) {
    var w = buffer.width;
    var h = buffer.height;
    var outData = new Uint8ClampedArray(w * h * 4);
    var outMask = mask ? new Int8Array(w * h) : null;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var src = (y * w + x) * 4;
        var dst = (x * h + y) * 4;
        outData[dst] = buffer.data[src];
        outData[dst + 1] = buffer.data[src + 1];
        outData[dst + 2] = buffer.data[src + 2];
        outData[dst + 3] = buffer.data[src + 3];
        if (outMask) outMask[x * h + y] = mask[y * w + x];
      }
    }
    return {
      buffer: { width: h, height: w, data: outData },
      mask: outMask
    };
  }

  function findHorizontalSeam(energy, width, height) {
    var tEnergy = new Float64Array(width * height);
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        tEnergy[x * height + y] = energy[y * width + x];
      }
    }
    return findVerticalSeam(tEnergy, height, width, 'backward', null);
  }

  function removeVerticalSeam(buffer, seam, mask) {
    var w = buffer.width;
    var h = buffer.height;
    var newW = w - 1;
    var outData = new Uint8ClampedArray(newW * h * 4);
    var outMask = mask ? new Int8Array(newW * h) : null;

    for (var y = 0; y < h; y++) {
      var cutX = seam[y];
      var dstX = 0;
      for (var x = 0; x < w; x++) {
        if (x === cutX) continue;
        var src = (y * w + x) * 4;
        var dst = (y * newW + dstX) * 4;
        outData[dst] = buffer.data[src];
        outData[dst + 1] = buffer.data[src + 1];
        outData[dst + 2] = buffer.data[src + 2];
        outData[dst + 3] = buffer.data[src + 3];
        if (outMask) outMask[y * newW + dstX] = mask[y * w + x];
        dstX++;
      }
    }

    return {
      buffer: { width: newW, height: h, data: outData },
      mask: outMask
    };
  }

  function removeHorizontalSeam(buffer, seam, mask) {
    var t = transposeBuffer(buffer, mask);
    var res = removeVerticalSeam(t.buffer, seam, t.mask);
    return transposeBuffer(res.buffer, res.mask);
  }

  // =========================================================================
  // Procedural Sample Scenes (Self-Contained Offscreen Buffer Generators)
  // =========================================================================

  function setPixel(data, w, x, y, r, g, b) {
    if (x < 0 || x >= w) return;
    var idx = (y * w + x) * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = 255;
  }

  function generateSampleScene(sceneKey, width, height) {
    var w = width || 280;
    var h = height || 190;
    var data = new Uint8ClampedArray(w * h * 4);

    if (sceneKey === 'pyramids') {
      for (var y = 0; y < h; y++) {
        var t = y / h;
        for (var x = 0; x < w; x++) {
          var r = Math.round(35 + t * 140);
          var g = Math.round(28 + t * 90);
          var b = Math.round(78 + (1 - t) * 80);
          if (y > h * 0.68) {
            r = 188;
            g = 142;
            b = 88;
          }
          setPixel(data, w, x, y, r, g, b);
        }
      }
      var pyramids = [
        { cx: w * 0.25, baseY: h * 0.7, halfW: 44, height: 74 },
        { cx: w * 0.56, baseY: h * 0.72, halfW: 54, height: 92 },
        { cx: w * 0.82, baseY: h * 0.69, halfW: 32, height: 55 }
      ];
      for (var p = 0; p < pyramids.length; p++) {
        var py = pyramids[p];
        for (var row = 0; row < py.height; row++) {
          var yy = Math.round(py.baseY - py.height + row);
          var span = Math.round((row / py.height) * py.halfW);
          for (var xx = Math.round(py.cx - span); xx <= Math.round(py.cx + span); xx++) {
            var lit = xx < py.cx;
            setPixel(data, w, xx, yy, lit ? 228 : 148, lit ? 174 : 106, lit ? 96 : 62);
          }
        }
      }
      return { width: w, height: h, data: data };
    }

    if (sceneKey === 'mountains') {
      for (var my = 0; my < h; my++) {
        var mt = my / h;
        for (var mx = 0; mx < w; mx++) {
          var skyR = Math.round(16 + mt * 48);
          var skyG = Math.round(24 + mt * 76);
          var skyB = Math.round(64 + mt * 85);
          if (my > h * 0.72) {
            skyR = 18;
            skyG = 48;
            skyB = 82;
          }
          setPixel(data, w, mx, my, skyR, skyG, skyB);
        }
      }
      for (var x1 = 0; x1 < w; x1++) {
        var ridge1 = Math.round(h * 0.52 - Math.abs(((x1 + 30) % 110) - 55) * 0.85);
        var ridge2 = Math.round(h * 0.62 - Math.abs(((x1 + 75) % 90) - 45) * 0.72);
        for (var y1 = ridge1; y1 < Math.round(h * 0.72); y1++) {
          setPixel(data, w, x1, y1, 52, 68, 96);
        }
        for (var y2 = ridge2; y2 < Math.round(h * 0.72); y2++) {
          setPixel(data, w, x1, y2, 34, 46, 68);
        }
      }
      return { width: w, height: h, data: data };
    }

    // Default: Sunset Archipelago + Lighthouse silhouette
    for (var sy = 0; sy < h; sy++) {
      var st = sy / h;
      for (var sx = 0; sx < w; sx++) {
        var sr, sg, sb;
        if (sy < h * 0.62) {
          var skyMix = sy / (h * 0.62);
          sr = Math.round(46 + skyMix * 195);
          sg = Math.round(32 + skyMix * 96);
          sb = Math.round(98 - skyMix * 28);
          var sunDist = Math.hypot(sx - w * 0.72, sy - h * 0.34);
          if (sunDist < 22) {
            sr = 254;
            sg = 224;
            sb = 112;
          }
        } else {
          var seaMix = (sy - h * 0.62) / (h * 0.38);
          sr = Math.round(28 + (1 - seaMix) * 58);
          sg = Math.round(52 + (1 - seaMix) * 42);
          sb = Math.round(108 - seaMix * 26);
        }
        setPixel(data, w, sx, sy, sr, sg, sb);
      }
    }

    // Lighthouse rock + tower on left-center
    var lx = Math.round(w * 0.32);
    for (var ry = Math.round(h * 0.56); ry < Math.round(h * 0.66); ry++) {
      var halfRock = Math.round(18 + (ry - h * 0.56) * 1.4);
      for (var rx = lx - halfRock; rx <= lx + halfRock; rx++) {
        setPixel(data, w, rx, ry, 28, 26, 36);
      }
    }
    for (var ty = Math.round(h * 0.28); ty < Math.round(h * 0.57); ty++) {
      var tw = Math.round(5 + ((ty - h * 0.28) / (h * 0.29)) * 6);
      var stripe = Math.floor((ty - h * 0.28) / 10) % 2 === 0;
      for (var tx = lx - tw; tx <= lx + tw; tx++) {
        setPixel(data, w, tx, ty, stripe ? 242 : 210, stripe ? 244 : 52, stripe ? 248 : 58);
      }
    }
    return { width: w, height: h, data: data };
  }

  // =========================================================================
  // Interactive Studio Modal UI
  // =========================================================================

  var modalEl = null;
  var state = {
    scene: 'lighthouse',
    origBuffer: null,
    curBuffer: null,
    mask: null,
    dpMode: 'backward',
    showHeatmap: false,
    brushMode: 'none', // 'none' | 'keep' | 'remove' | 'erase'
    targetWidth: 280,
    targetHeight: 190,
    carvingTimer: null,
    highlightSeam: null,
    highlightAxis: null,
    isPainting: false
  };

  function resetScene(sceneKey) {
    stopCarving();
    state.scene = sceneKey || state.scene;
    var buf = generateSampleScene(state.scene, 280, 190);
    loadBufferIntoStudio(buf);
  }

  function loadBufferIntoStudio(buf) {
    stopCarving();
    state.origBuffer = {
      width: buf.width,
      height: buf.height,
      data: new Uint8ClampedArray(buf.data)
    };
    state.curBuffer = {
      width: buf.width,
      height: buf.height,
      data: new Uint8ClampedArray(buf.data)
    };
    state.mask = new Int8Array(buf.width * buf.height);
    state.targetWidth = buf.width;
    state.targetHeight = buf.height;
    state.highlightSeam = null;
    syncSliders();
    renderStudio();
  }

  function stopCarving() {
    if (state.carvingTimer && typeof window !== 'undefined') {
      window.cancelAnimationFrame(state.carvingTimer);
      state.carvingTimer = null;
    }
  }

  function syncSliders() {
    if (!modalEl || !state.curBuffer) return;
    var wSlider = modalEl.querySelector('#sc-width-slider');
    var hSlider = modalEl.querySelector('#sc-height-slider');
    var wVal = modalEl.querySelector('#sc-width-val');
    var hVal = modalEl.querySelector('#sc-height-val');
    if (wSlider) {
      wSlider.max = String(state.origBuffer.width);
      wSlider.min = String(Math.max(40, Math.round(state.origBuffer.width * 0.45)));
      wSlider.value = String(state.targetWidth);
    }
    if (hSlider) {
      hSlider.max = String(state.origBuffer.height);
      hSlider.min = String(Math.max(40, Math.round(state.origBuffer.height * 0.45)));
      hSlider.value = String(state.targetHeight);
    }
    if (wVal) wVal.textContent = state.curBuffer.width + 'px';
    if (hVal) hVal.textContent = state.curBuffer.height + 'px';
  }

  function stepCarveLoop() {
    if (!state.curBuffer) return;
    var needW = state.curBuffer.width > state.targetWidth;
    var needH = state.curBuffer.height > state.targetHeight;

    if (!needW && !needH) {
      state.highlightSeam = null;
      state.carvingTimer = null;
      renderStudio();
      return;
    }

    var energy = computeEnergyMap(state.curBuffer, state.mask);
    if (needW) {
      var resV = findVerticalSeam(
        energy,
        state.curBuffer.width,
        state.curBuffer.height,
        state.dpMode,
        state.curBuffer
      );
      state.highlightSeam = resV.seam;
      state.highlightAxis = 'v';
      renderStudio();
      var carvedV = removeVerticalSeam(state.curBuffer, resV.seam, state.mask);
      state.curBuffer = carvedV.buffer;
      state.mask = carvedV.mask;
    } else if (needH) {
      var resH = findHorizontalSeam(energy, state.curBuffer.width, state.curBuffer.height);
      state.highlightSeam = resH.seam;
      state.highlightAxis = 'h';
      renderStudio();
      var carvedH = removeHorizontalSeam(state.curBuffer, resH.seam, state.mask);
      state.curBuffer = carvedH.buffer;
      state.mask = carvedH.mask;
    }

    syncSliders();
    state.carvingTimer = window.requestAnimationFrame(stepCarveLoop);
  }

  function renderStudio() {
    if (!modalEl || !state.curBuffer) return;
    var mainCanvas = modalEl.querySelector('#sc-canvas');
    var heatCanvas = modalEl.querySelector('#sc-heat-canvas');
    if (!mainCanvas) return;

    var w = state.curBuffer.width;
    var h = state.curBuffer.height;
    mainCanvas.width = w;
    mainCanvas.height = h;
    var ctx = mainCanvas.getContext('2d');
    var imgData = new ImageData(new Uint8ClampedArray(state.curBuffer.data), w, h);

    // Overlay Keep (Green) / Remove (Red) brush masks
    if (state.mask) {
      for (var i = 0; i < w * h; i++) {
        if (state.mask[i] > 0) {
          imgData.data[i * 4 + 1] = clamp(imgData.data[i * 4 + 1] + 95, 0, 255);
        } else if (state.mask[i] < 0) {
          imgData.data[i * 4] = clamp(imgData.data[i * 4] + 115, 0, 255);
        }
      }
    }

    // Highlight active red seam before carving
    if (state.highlightSeam) {
      if (state.highlightAxis === 'v' && state.highlightSeam.length === h) {
        for (var y = 0; y < h; y++) {
          var sx = state.highlightSeam[y];
          var idx = (y * w + sx) * 4;
          imgData.data[idx] = 255;
          imgData.data[idx + 1] = 36;
          imgData.data[idx + 2] = 66;
        }
      } else if (state.highlightAxis === 'h' && state.highlightSeam.length === w) {
        for (var x = 0; x < w; x++) {
          var sy = state.highlightSeam[x];
          var idx2 = (sy * w + x) * 4;
          imgData.data[idx2] = 255;
          imgData.data[idx2 + 1] = 36;
          imgData.data[idx2 + 2] = 66;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    if (heatCanvas) {
      heatCanvas.style.display = state.showHeatmap ? 'block' : 'none';
      if (state.showHeatmap) {
        heatCanvas.width = w;
        heatCanvas.height = h;
        var hCtx = heatCanvas.getContext('2d');
        var energy = computeEnergyMap(state.curBuffer, state.mask);
        var hImg = hCtx.createImageData(w, h);
        for (var k = 0; k < w * h; k++) {
          var norm = clamp(energy[k] / 380, 0, 1);
          hImg.data[k * 4] = Math.round(norm * 255);
          hImg.data[k * 4 + 1] = Math.round(Math.sin(norm * Math.PI) * 210);
          hImg.data[k * 4 + 2] = Math.round((1 - norm) * 180);
          hImg.data[k * 4 + 3] = 255;
        }
        hCtx.putImageData(hImg, 0, 0);
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;
    var overlay = document.createElement('div');
    overlay.id = 'sc-modal';
    overlay.className = 'sc-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Content-Aware Seam Carving Studio');

    overlay.innerHTML =
      '<div class="sc-dialog">' +
        '<header class="sc-header">' +
          '<div>' +
            '<h2>Content-Aware Seam Carving Studio (DP Energy Maps)</h2>' +
            '<p class="sc-subtitle">Avidan-Shamir Dynamic Programming minimal-energy seam removal</p>' +
          '</div>' +
          '<button type="button" class="sc-close-btn" id="sc-close-btn">Close</button>' +
        '</header>' +
        '<div class="sc-body">' +
          '<aside class="sc-controls">' +
            '<div class="sc-group">' +
              '<label class="sc-label" for="sc-scene-select">Sample Scene</label>' +
              '<select id="sc-scene-select" class="sc-select">' +
                '<option value="lighthouse">Sunset Lighthouse</option>' +
                '<option value="pyramids">Geometric Pyramids</option>' +
                '<option value="mountains">Low-Poly Mountains</option>' +
              '</select>' +
            '</div>' +
            '<div class="sc-group">' +
              '<label class="sc-label" for="sc-upload-input">Upload Local Image (&lt;= 320px)</label>' +
              '<input id="sc-upload-input" type="file" accept="image/*" class="sc-file">' +
            '</div>' +
            '<div class="sc-group">' +
              '<label class="sc-label" for="sc-width-slider">Target Width (<span id="sc-width-val">280px</span>)</label>' +
              '<input id="sc-width-slider" type="range" min="126" max="280" step="1" value="280">' +
            '</div>' +
            '<div class="sc-group">' +
              '<label class="sc-label" for="sc-height-slider">Target Height (<span id="sc-height-val">190px</span>)</label>' +
              '<input id="sc-height-slider" type="range" min="86" max="190" step="1" value="190">' +
            '</div>' +
            '<div class="sc-group">' +
              '<label class="sc-label">Protect / Remove Brush</label>' +
              '<div class="sc-btn-row">' +
                '<button type="button" class="sc-btn is-active" data-brush="none">View</button>' +
                '<button type="button" class="sc-btn sc-btn-keep" data-brush="keep">Keep</button>' +
                '<button type="button" class="sc-btn sc-btn-remove" data-brush="remove">Remove</button>' +
                '<button type="button" class="sc-btn" data-brush="erase">Erase</button>' +
              '</div>' +
            '</div>' +
            '<div class="sc-group">' +
              '<label class="sc-label" for="sc-dp-select">DP Energy Mode</label>' +
              '<select id="sc-dp-select" class="sc-select">' +
                '<option value="backward">Backward Energy (Classic)</option>' +
                '<option value="forward">Forward Energy (Rubinstein)</option>' +
              '</select>' +
            '</div>' +
            '<label class="sc-check"><input type="checkbox" id="sc-heat-toggle"> Show Live Energy Heatmap</label>' +
            '<div class="sc-btn-row">' +
              '<button type="button" class="sc-btn sc-btn-accent" id="sc-carve-btn">Carve to Target</button>' +
              '<button type="button" class="sc-btn" id="sc-reset-btn">Reset</button>' +
            '</div>' +
          '</aside>' +
          '<div class="sc-stage-wrap">' +
            '<canvas id="sc-canvas" width="280" height="190"></canvas>' +
            '<canvas id="sc-heat-canvas" width="280" height="190" style="display:none"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#sc-canvas');

    overlay.querySelector('#sc-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#sc-scene-select').addEventListener('change', function () {
      resetScene(this.value);
    });

    overlay.querySelector('#sc-dp-select').addEventListener('change', function () {
      state.dpMode = this.value;
    });

    overlay.querySelector('#sc-heat-toggle').addEventListener('change', function () {
      state.showHeatmap = this.checked;
      renderStudio();
    });

    overlay.querySelector('#sc-width-slider').addEventListener('input', function () {
      state.targetWidth = parseInt(this.value, 10);
      overlay.querySelector('#sc-width-val').textContent = state.targetWidth + 'px';
    });

    overlay.querySelector('#sc-height-slider').addEventListener('input', function () {
      state.targetHeight = parseInt(this.value, 10);
      overlay.querySelector('#sc-height-val').textContent = state.targetHeight + 'px';
    });

    overlay.querySelector('#sc-carve-btn').addEventListener('click', function () {
      stopCarving();
      state.carvingTimer = window.requestAnimationFrame(stepCarveLoop);
    });

    overlay.querySelector('#sc-reset-btn').addEventListener('click', function () {
      resetScene(state.scene);
    });

    var brushBtns = overlay.querySelectorAll('[data-brush]');
    for (var i = 0; i < brushBtns.length; i++) {
      brushBtns[i].addEventListener('click', function () {
        for (var j = 0; j < brushBtns.length; j++) brushBtns[j].classList.remove('is-active');
        this.classList.add('is-active');
        state.brushMode = this.getAttribute('data-brush');
      });
    }

    overlay.querySelector('#sc-upload-input').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (loadEv) {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, 320 / Math.max(img.width, img.height));
          var tw = Math.max(40, Math.round(img.width * scale));
          var th = Math.max(40, Math.round(img.height * scale));
          var off = document.createElement('canvas');
          off.width = tw;
          off.height = th;
          var oCtx = off.getContext('2d');
          oCtx.drawImage(img, 0, 0, tw, th);
          loadBufferIntoStudio(oCtx.getImageData(0, 0, tw, th));
        };
        img.src = loadEv.target.result;
      };
      reader.readAsDataURL(file);
    });

    function paintAt(ev) {
      if (state.brushMode === 'none' || !state.mask || !state.curBuffer) return;
      var rect = canvas.getBoundingClientRect();
      var cx = Math.floor(((ev.clientX - rect.left) / rect.width) * canvas.width);
      var cy = Math.floor(((ev.clientY - rect.top) / rect.height) * canvas.height);
      var val = state.brushMode === 'keep' ? 1 : state.brushMode === 'remove' ? -1 : 0;
      var r = 8;
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          var px = cx + dx;
          var py = cy + dy;
          if (px >= 0 && px < state.curBuffer.width && py >= 0 && py < state.curBuffer.height) {
            state.mask[py * state.curBuffer.width + px] = val;
          }
        }
      }
      renderStudio();
    }

    canvas.addEventListener('pointerdown', function (ev) {
      state.isPainting = true;
      paintAt(ev);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (state.isPainting) paintAt(ev);
    });
    canvas.addEventListener('pointerup', function () {
      state.isPainting = false;
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (!state.curBuffer) resetScene('lighthouse');
    overlay.classList.add('is-open');
    renderStudio();
  }

  function closeModal() {
    stopCarving();
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('sc-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'sc-trigger-btn';
    btn.type = 'button';
    btn.className = 'sc-nav-btn';
    btn.setAttribute('aria-label', 'Open Content-Aware Seam Carving Studio');
    btn.setAttribute('title', 'Seam Carving DP Studio');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="3" y="3" width="18" height="18" rx="2"></rect>' +
      '<path d="M12 3c-2 6 2 12 0 18"></path>' +
      '</svg>';
    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    computeEnergyMap: computeEnergyMap,
    findVerticalSeam: findVerticalSeam,
    findHorizontalSeam: findHorizontalSeam,
    removeVerticalSeam: removeVerticalSeam,
    removeHorizontalSeam: removeHorizontalSeam,
    generateSampleScene: generateSampleScene,
    openModal: openModal,
    closeModal: closeModal
  };
});
