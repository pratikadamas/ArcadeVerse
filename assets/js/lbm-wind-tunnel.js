/**
 * lbm-wind-tunnel.js
 * Interactive 2D Lattice-Boltzmann D2Q9 Wind Tunnel Airfoil Vorticity Lab.
 * 
 * Features:
 * - Standard 2D Lattice-Boltzmann Method (D2Q9) fluid dynamics solver:
 *     - 9 discrete velocity vectors e_i = (cx, cy)
 *     - Equilibrium weights: w_0 = 4/9, w_{1..4} = 1/9 (cardinal), w_{5..8} = 1/36 (diagonal)
 *     - BGK collision operator: f_i^{post} = f_i - (f_i - f_i^{eq}) / tau
 *     - Lattice streaming step
 *     - Bounce-back boundary conditions for solid obstacles (exact velocity reversal)
 *     - Zou-He / Inflow boundary condition on west wall with adjustable wind speed u0
 * - Real-time Visualization Modes:
 *     1. Vorticity / Curl (dv/dx - du/dy) with divergent blue-black-red colormap
 *     2. Wind Speed velocity magnitude heatmap
 * - Preset obstacles: Cylinder, NACA Airfoil, Flat Plate, plus interactive brush drawing
 * 
 * Pure Vanilla JS/2D Canvas ImageData, zero external packages, zero emojis.
 */

(function (global) {
  'use strict';

  // D2Q9 Discrete Lattice Velocities
  // 0: Rest (0, 0)
  // 1: E (1, 0), 2: N (0, 1), 3: W (-1, 0), 4: S (0, -1)
  // 5: NE (1, 1), 6: NW (-1, 1), 7: SW (-1, -1), 8: SE (1, -1)
  var CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
  var CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
  var WEIGHTS = [
    4 / 9,
    1 / 9, 1 / 9, 1 / 9, 1 / 9,
    1 / 36, 1 / 36, 1 / 36, 1 / 36
  ];
  // Opposite direction mapping for bounce-back
  var OPPOSITE = [0, 3, 4, 1, 2, 7, 8, 5, 6];

  function computeEquilibrium(i, rho, ux, uy) {
    var w = WEIGHTS[i];
    var cx = CX[i];
    var cy = CY[i];
    var cDotU = cx * ux + cy * uy;
    var u2 = ux * ux + uy * uy;
    return w * rho * (1 + 3 * cDotU + 4.5 * cDotU * cDotU - 1.5 * u2);
  }

  function LBMWindTunnel(options) {
    options = options || {};
    this.nx = options.nx || 200; // Grid columns
    this.ny = options.ny || 70;  // Grid rows
    var numCells = this.nx * this.ny;

    this.tau = options.tau || 0.6; // Relaxation time (viscosity = (tau - 0.5) / 3)
    this.u0 = options.u0 || 0.1;   // Inflow wind velocity
    this.visMode = options.visMode || 'vorticity'; // 'vorticity' or 'speed'

    // Population distributions f_i(x, y)
    this.f = new Float32Array(numCells * 9);
    this.fPost = new Float32Array(numCells * 9);

    // Macroscopic variables
    this.rho = new Float32Array(numCells);
    this.ux = new Float32Array(numCells);
    this.uy = new Float32Array(numCells);
    this.curl = new Float32Array(numCells);

    // Solid barrier mask: 1 = solid barrier, 0 = fluid
    this.barrier = new Uint8Array(numCells);

    this.initFlow();
    this.setPresetObstacle(options.preset || 'cylinder');
  }

  LBMWindTunnel.prototype.initFlow = function () {
    var numCells = this.nx * this.ny;
    for (var idx = 0; idx < numCells; idx++) {
      var rho = 1.0;
      var ux = this.u0;
      var uy = 0.0;
      this.rho[idx] = rho;
      this.ux[idx] = ux;
      this.uy[idx] = uy;

      for (var i = 0; i < 9; i++) {
        var eq = computeEquilibrium(i, rho, ux, uy);
        this.f[idx * 9 + i] = eq;
        this.fPost[idx * 9 + i] = eq;
      }
    }
  };

  LBMWindTunnel.prototype.setPresetObstacle = function (preset) {
    this.barrier.fill(0);
    var nx = this.nx;
    var ny = this.ny;

    var cx = Math.floor(nx / 4);
    var cy = Math.floor(ny / 2);

    if (preset === 'cylinder') {
      var radius = Math.floor(ny / 7);
      for (var y = 0; y < ny; y++) {
        for (var x = 0; x < nx; x++) {
          var dx = x - cx;
          var dy = y - cy;
          if (dx * dx + dy * dy <= radius * radius) {
            this.barrier[y * nx + x] = 1;
          }
        }
      }
    } else if (preset === 'airfoil') {
      // Simplified tilted NACA camber line
      var chord = Math.floor(ny * 0.7);
      for (var c = 0; c < chord; c++) {
        var normX = c / chord;
        var thick = 5 * 0.12 * (0.2969 * Math.sqrt(normX) - 0.126 * normX - 0.3516 * normX * normX + 0.2843 * Math.pow(normX, 3) - 0.1015 * Math.pow(normX, 4)) * chord;
        var ax = cx - Math.floor(chord / 2) + c;
        var ay = cy - Math.floor((c - chord / 2) * 0.2); // 12-degree tilt
        for (var t = -Math.ceil(thick); t <= Math.ceil(thick); t++) {
          var py = ay + t;
          if (ax >= 0 && ax < nx && py >= 0 && py < ny) {
            this.barrier[py * nx + ax] = 1;
          }
        }
      }
    } else if (preset === 'flat_plate') {
      // Vertical flat plate
      var len = Math.floor(ny * 0.4);
      for (var p = -Math.floor(len / 2); p <= Math.floor(len / 2); p++) {
        var fy = cy + p;
        if (fy >= 0 && fy < ny) {
          this.barrier[fy * nx + cx] = 1;
        }
      }
    }
  };

  LBMWindTunnel.prototype.collideAndStream = function () {
    var nx = this.nx;
    var ny = this.ny;
    var omega = 1.0 / this.tau;

    // 1. Collision step (BGK relaxation)
    for (var y = 0; y < ny; y++) {
      var rowOffset = y * nx;
      for (var x = 0; x < nx; x++) {
        var idx = rowOffset + x;
        var fBase = idx * 9;

        if (this.barrier[idx] === 1) {
          // Bounce-back: reverse directions
          for (var b = 0; b < 9; b++) {
            this.fPost[fBase + b] = this.f[fBase + OPPOSITE[b]];
          }
          continue;
        }

        // Calculate macroscopic rho and velocity
        var rho = 0;
        var jx = 0;
        var jy = 0;
        for (var i = 0; i < 9; i++) {
          var fi = this.f[fBase + i];
          rho += fi;
          jx += CX[i] * fi;
          jy += CY[i] * fi;
        }

        this.rho[idx] = rho;
        var ux = jx / rho;
        var uy = jy / rho;
        this.ux[idx] = ux;
        this.uy[idx] = uy;

        // BGK relaxation to equilibrium
        for (var k = 0; k < 9; k++) {
          var fEq = computeEquilibrium(k, rho, ux, uy);
          this.fPost[fBase + k] = this.f[fBase + k] - omega * (this.f[fBase + k] - fEq);
        }
      }
    }

    // 2. Streaming step
    for (var sy = 0; sy < ny; sy++) {
      var sRow = sy * nx;
      for (var sx = 0; sx < nx; sx++) {
        var sIdx = sRow + sx;
        var sBase = sIdx * 9;

        for (var m = 0; m < 9; m++) {
          var srcX = sx - CX[m];
          var srcY = sy - CY[m];

          if (srcX >= 0 && srcX < nx && srcY >= 0 && srcY < ny) {
            this.f[sBase + m] = this.fPost[(srcY * nx + srcX) * 9 + m];
          }
        }
      }
    }

    // 3. West boundary inflow (Zou-He constant velocity)
    for (var wy = 0; wy < ny; wy++) {
      var wIdx = wy * nx;
      var wBase = wIdx * 9;
      if (this.barrier[wIdx] === 0) {
        var uIn = this.u0;
        var rhoIn = 1.0;
        for (var wDir = 0; wDir < 9; wDir++) {
          this.f[wBase + wDir] = computeEquilibrium(wDir, rhoIn, uIn, 0);
        }
      }
    }

    // 4. Compute Vorticity / Curl: dv/dx - du/dy
    for (var cy = 1; cy < ny - 1; cy++) {
      for (var cx = 1; cx < nx - 1; cx++) {
        var cIdx = cy * nx + cx;
        var dv_dx = (this.uy[cIdx + 1] - this.uy[cIdx - 1]) * 0.5;
        var du_dy = (this.ux[cIdx + nx] - this.ux[cIdx - nx]) * 0.5;
        this.curl[cIdx] = dv_dx - du_dy;
      }
    }
  };

  LBMWindTunnel.prototype.step = function (numSteps) {
    numSteps = numSteps || 8; // Step multiple sub-cycles per frame for crisp flow development
    for (var s = 0; s < numSteps; s++) {
      this.collideAndStream();
    }
  };

  LBMWindTunnel.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var nx = this.nx;
    var ny = this.ny;

    var imgData = ctx.createImageData(nx, ny);
    var pixels = imgData.data;

    for (var y = 0; y < ny; y++) {
      for (var x = 0; x < nx; x++) {
        var idx = y * nx + x;
        var pIdx = idx * 4;

        if (this.barrier[idx] === 1) {
          // Solid obstacle: Silver / White
          pixels[pIdx] = 226;
          pixels[pIdx + 1] = 232;
          pixels[pIdx + 2] = 240;
          pixels[pIdx + 3] = 255;
          continue;
        }

        if (this.visMode === 'vorticity') {
          // Diverging blue-black-red colormap
          var c = this.curl[idx] * 40;
          if (c > 0) {
            // Clockwise vortex: Red
            var redInt = Math.min(255, Math.floor(c * 255));
            pixels[pIdx] = redInt;
            pixels[pIdx + 1] = Math.floor(redInt * 0.2);
            pixels[pIdx + 2] = Math.floor(redInt * 0.3);
          } else {
            // Counter-clockwise vortex: Blue/Cyan
            var blueInt = Math.min(255, Math.floor(-c * 255));
            pixels[pIdx] = Math.floor(blueInt * 0.15);
            pixels[pIdx + 1] = Math.floor(blueInt * 0.65);
            pixels[pIdx + 2] = blueInt;
          }
        } else {
          // Speed colormap
          var speed = Math.hypot(this.ux[idx], this.uy[idx]);
          var normSpeed = Math.min(1.0, speed / (this.u0 * 1.8));
          pixels[pIdx] = Math.floor(normSpeed * 56);
          pixels[pIdx + 1] = Math.floor(normSpeed * 189);
          pixels[pIdx + 2] = Math.floor(normSpeed * 248);
        }
        pixels[pIdx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  var API = {
    LBMWindTunnel: LBMWindTunnel,
    computeEquilibrium: computeEquilibrium,
    WEIGHTS: WEIGHTS,
    CX: CX,
    CY: CY,
    OPPOSITE: OPPOSITE
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.LBMWindTunnelAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
