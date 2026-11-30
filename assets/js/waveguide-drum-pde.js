/**
 * waveguide-drum-pde.js
 * 2D Waveguide Drumhead Membrane PDE Percussion Physical Modeling Lab.
 * 
 * Features:
 * - 2D Finite-Difference Time-Domain (FDTD) wave equation solver:
 *   u_next[i,j] = 2*u[i,j] - u_prev[i,j] + c^2 * (Laplacian(u)) - d * (u[i,j] - u_prev[i,j])
 * - Courant-Friedrichs-Lewy (CFL) stability criterion enforcement: c <= 0.5 (c^2 <= 0.25)
 * - Clamped boundary mask support: Circular Drumhead Rim vs Square Resonant Plate
 * - Interactive 2D strike positioning (center hits produce fundamental, rim hits excite inharmonic overtones)
 * - Real-time 2D Canvas displacement heatmap rendering
 * - Synthesis of playable AudioBuffer / live Web Audio playback from virtual pickup points
 * - Acoustic material presets: Timpani, Snare Membrane, Tabla, Metal Plate
 * 
 * Pure Vanilla JS/2D Canvas/Web Audio API, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var DEFAULT_GRID_SIZE = 48; // 48x48 mesh for crisp real-time wave resolution
  var MAX_CFL_C = 0.5; // Courant limit for 2D 5-point stencil: c <= 1 / sqrt(2) ~ 0.707. We cap at 0.5 for absolute stability.

  var PRESETS = {
    timpani: {
      name: 'Timpani',
      c: 0.38,
      damping: 0.006,
      strikeRadius: 3.5,
      shape: 'circle',
      gain: 0.95
    },
    snare: {
      name: 'Snare Membrane',
      c: 0.48,
      damping: 0.025,
      strikeRadius: 2.0,
      shape: 'circle',
      gain: 0.85
    },
    tabla: {
      name: 'Tabla',
      c: 0.42,
      damping: 0.015,
      strikeRadius: 2.2,
      shape: 'circle',
      gain: 0.90
    },
    metal_plate: {
      name: 'Metal Plate',
      c: 0.46,
      damping: 0.003,
      strikeRadius: 1.5,
      shape: 'square',
      gain: 0.8
    }
  };

  function createBoundaryMask(gridSize, shape) {
    var mask = new Uint8Array(gridSize * gridSize);
    var center = (gridSize - 1) / 2;
    var radius = center - 0.5;

    for (var y = 0; y < gridSize; y++) {
      for (var x = 0; x < gridSize; x++) {
        var idx = y * gridSize + x;
        if (shape === 'square') {
          // Clamped along perimeter boundary
          if (x > 0 && x < gridSize - 1 && y > 0 && y < gridSize - 1) {
            mask[idx] = 1;
          } else {
            mask[idx] = 0;
          }
        } else {
          // Circular boundary
          var dx = x - center;
          var dy = y - center;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < radius) {
            mask[idx] = 1;
          } else {
            mask[idx] = 0;
          }
        }
      }
    }
    return mask;
  }

  function WaveguideDrumPDE(options) {
    options = options || {};
    this.gridSize = options.gridSize || DEFAULT_GRID_SIZE;
    this.shape = options.shape || 'circle'; // 'circle' or 'square'
    this.c = Math.min(MAX_CFL_C, options.c || 0.42);
    this.damping = Math.max(0.0005, Math.min(0.1, options.damping || 0.012));
    this.strikeRadius = options.strikeRadius || 2.5;

    var n = this.gridSize * this.gridSize;
    this.uPrev = new Float32Array(n);
    this.uCurr = new Float32Array(n);
    this.uNext = new Float32Array(n);
    this.mask = createBoundaryMask(this.gridSize, this.shape);

    // Audio context
    this.audioContext = null;
    this.pickupNode = { x: Math.floor(this.gridSize * 0.45), y: Math.floor(this.gridSize * 0.45) };
  }

  WaveguideDrumPDE.prototype.setShape = function (shape) {
    if (shape === 'circle' || shape === 'square') {
      this.shape = shape;
      this.mask = createBoundaryMask(this.gridSize, shape);
      this.resetMembrane();
    }
  };

  WaveguideDrumPDE.prototype.resetMembrane = function () {
    this.uPrev.fill(0);
    this.uCurr.fill(0);
    this.uNext.fill(0);
  };

  WaveguideDrumPDE.prototype.strike = function (normX, normY, force) {
    force = force || 1.0;
    var gx = Math.round(normX * (this.gridSize - 1));
    var gy = Math.round(normY * (this.gridSize - 1));
    var r = this.strikeRadius;
    var r2 = r * r;

    var minX = Math.max(0, Math.floor(gx - r * 2));
    var maxX = Math.min(this.gridSize - 1, Math.ceil(gx + r * 2));
    var minY = Math.max(0, Math.floor(gy - r * 2));
    var maxY = Math.min(this.gridSize - 1, Math.ceil(gy + r * 2));

    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var idx = y * this.gridSize + x;
        if (this.mask[idx] === 1) {
          var dx = x - gx;
          var dy = y - gy;
          var d2 = dx * dx + dy * dy;
          var displacement = Math.exp(-d2 / (2 * r2)) * force;
          this.uCurr[idx] += displacement;
          this.uPrev[idx] += displacement * 0.95; // Initial downward velocity
        }
      }
    }
  };

  WaveguideDrumPDE.prototype.stepPDE = function () {
    var N = this.gridSize;
    var c2 = this.c * this.c;
    var d = this.damping;
    var uC = this.uCurr;
    var uP = this.uPrev;
    var uN = this.uNext;
    var mask = this.mask;

    // Damped 2D FDTD discrete wave equation stencil
    // u_next = (2 - 4*c^2)*u + (d - 1)*u_prev + c^2*(sum of 4 neighbors) / (1 + d)
    var inv1d = 1 / (1 + d);

    for (var y = 1; y < N - 1; y++) {
      var row = y * N;
      for (var x = 1; x < N - 1; x++) {
        var idx = row + x;
        if (mask[idx] === 1) {
          var center = uC[idx];
          var up = uC[idx - N];
          var down = uC[idx + N];
          var left = uC[idx - 1];
          var right = uC[idx + 1];

          var laplacian = (up + down + left + right - 4 * center);
          var nextVal = (2 * center - uP[idx] + c2 * laplacian + d * uP[idx]) * inv1d;

          // Boundary clamping clamp check
          uN[idx] = nextVal;
        } else {
          uN[idx] = 0; // Strictly clamped zero boundary
        }
      }
    }

    // Buffer swap
    this.uPrev.set(this.uCurr);
    this.uCurr.set(this.uNext);
  };

  WaveguideDrumPDE.prototype.computeTotalEnergy = function () {
    var energy = 0;
    var N = this.gridSize;
    for (var i = 0; i < N * N; i++) {
      if (this.mask[i] === 1) {
        var disp = this.uCurr[i];
        var vel = this.uCurr[i] - this.uPrev[i];
        energy += (disp * disp + vel * vel);
      }
    }
    return energy;
  };

  WaveguideDrumPDE.prototype.synthesizeAudioBuffer = function (sampleRate, durationSec, normX, normY, force) {
    sampleRate = sampleRate || 44100;
    durationSec = durationSec || 1.2;
    force = force || 1.0;

    this.resetMembrane();
    this.strike(normX, normY, force);

    var totalSamples = Math.floor(sampleRate * durationSec);
    var pcm = new Float32Array(totalSamples);
    var pickupIdx = this.pickupNode.y * this.gridSize + this.pickupNode.x;

    // Run PDE iterations and extract pickup node displacement
    for (var s = 0; s < totalSamples; s++) {
      this.stepPDE();
      pcm[s] = this.uCurr[pickupIdx];
    }

    // Normalize output audio buffer
    var peak = 0.0001;
    for (var p = 0; p < totalSamples; p++) {
      var a = Math.abs(pcm[p]);
      if (a > peak) peak = a;
    }
    var gain = 0.95 / peak;
    for (var g = 0; g < totalSamples; g++) {
      pcm[g] *= gain;
    }

    return pcm;
  };

  WaveguideDrumPDE.prototype.playStrike = function (normX, normY, force) {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    var pcm = this.synthesizeAudioBuffer(this.audioContext.sampleRate, 1.2, normX, normY, force);
    var buf = this.audioContext.createBuffer(1, pcm.length, this.audioContext.sampleRate);
    buf.copyToChannel(pcm, 0);

    var src = this.audioContext.createBufferSource();
    src.buffer = buf;
    src.connect(this.audioContext.destination);
    src.start();
  };

  WaveguideDrumPDE.prototype.renderDisplacementHeatmap = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var N = this.gridSize;
    var w = canvas.width;
    var h = canvas.height;
    var cellW = w / N;
    var cellH = h / N;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    var imgData = ctx.createImageData(N, N);
    var data = imgData.data;

    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var idx = y * N + x;
        var pIdx = idx * 4;

        if (this.mask[idx] === 0) {
          // Clamped rim
          data[pIdx] = 15;
          data[pIdx + 1] = 23;
          data[pIdx + 2] = 42;
          data[pIdx + 3] = 255;
        } else {
          var val = this.uCurr[idx];
          // Color map: Positive is warm cyan/white, negative is deep magenta
          var clampedVal = Math.max(-1, Math.min(1, val * 3));
          if (clampedVal >= 0) {
            data[pIdx] = Math.floor(clampedVal * 56);
            data[pIdx + 1] = Math.floor(189 * clampedVal);
            data[pIdx + 2] = Math.floor(248 * clampedVal);
            data[pIdx + 3] = 255;
          } else {
            var neg = -clampedVal;
            data[pIdx] = Math.floor(244 * neg);
            data[pIdx + 1] = Math.floor(63 * neg);
            data[pIdx + 2] = Math.floor(94 * neg);
            data[pIdx + 3] = 255;
          }
        }
      }
    }

    // Scale up onto target canvas using image smoothing false for crisp pixels
    var offscreen = document.createElement('canvas');
    offscreen.width = N;
    offscreen.height = N;
    var offCtx = offscreen.getContext('2d');
    offCtx.putImageData(imgData, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offscreen, 0, 0, w, h);
  };

  var API = {
    WaveguideDrumPDE: WaveguideDrumPDE,
    createBoundaryMask: createBoundaryMask,
    MAX_CFL_C: MAX_CFL_C,
    PRESETS: PRESETS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.WaveguideDrumAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
