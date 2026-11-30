/**
 * sph-fluid-solver.js
 * 2D Smoothed Particle Hydrodynamics (SPH) Liquid Fluid & Dam-Break Solver.
 * 
 * Features:
 * - Lagrangian particle fluid simulation (300 to 600 particles):
 *     - Poly6 density kernel: W_poly6(r, h) = (315 / (64 * PI * h^9)) * (h^2 - r^2)^3
 *     - Spiky pressure gradient kernel: grad_W_spiky(r, h) = (-45 / (PI * h^6)) * (h - r)^2 * (r / |r|)
 *     - Viscosity Laplacian kernel: lap_W_visc(r, h) = (45 / (PI * h^6)) * (h - r)
 *     - Tait / Ideal gas equation of state: P = k * (rho - rho0)
 * - O(N) Uniform Spatial-Hash neighbor grid for high-performance physics
 * - Symplectic Euler integration with elastic wall boundary collision damping
 * - Interactive Dam-Break gate initialization, gravity angle tilting, and mouse vortex pushing
 * 
 * Pure Vanilla JS/2D Canvas, zero external libraries, zero emojis.
 */

(function (global) {
  'use strict';

  var PI = Math.PI;

  // SPH Smoothing Kernels
  function poly6Kernel(r2, h) {
    var h2 = h * h;
    if (r2 >= h2 || r2 < 0) return 0;
    var diff = h2 - r2;
    var coeff = 315 / (64 * PI * Math.pow(h, 9));
    return coeff * diff * diff * diff;
  }

  function spikyGradientCoeff(r, h) {
    if (r >= h || r <= 0) return 0;
    var diff = h - r;
    var coeff = -45 / (PI * Math.pow(h, 6));
    return (coeff * diff * diff) / r;
  }

  function viscLaplacian(r, h) {
    if (r >= h || r < 0) return 0;
    var coeff = 45 / (PI * Math.pow(h, 6));
    return coeff * (h - r);
  }

  // Uniform Spatial Hash Grid for O(N) neighbor searches
  function SpatialHashGrid(cellSize, width, height) {
    this.cellSize = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.cells = new Map();
  }

  SpatialHashGrid.prototype.clear = function () {
    this.cells.clear();
  };

  SpatialHashGrid.prototype.hash = function (cx, cy) {
    return cy * this.cols + cx;
  };

  SpatialHashGrid.prototype.insert = function (particleIdx, x, y) {
    var cx = Math.floor(x / this.cellSize);
    var cy = Math.floor(y / this.cellSize);
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return;

    var key = this.hash(cx, cy);
    var cell = this.cells.get(key);
    if (!cell) {
      cell = [];
      this.cells.set(key, cell);
    }
    cell.push(particleIdx);
  };

  SpatialHashGrid.prototype.queryNeighbors = function (x, y, radius, particles, outNeighbors) {
    outNeighbors.length = 0;
    var minCx = Math.max(0, Math.floor((x - radius) / this.cellSize));
    var maxCx = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
    var minCy = Math.max(0, Math.floor((y - radius) / this.cellSize));
    var maxCy = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));
    var r2 = radius * radius;

    for (var cy = minCy; cy <= maxCy; cy++) {
      for (var cx = minCx; cx <= maxCx; cx++) {
        var key = this.hash(cx, cy);
        var cell = this.cells.get(key);
        if (cell) {
          for (var i = 0; i < cell.length; i++) {
            var pIdx = cell[i];
            var p = particles[pIdx];
            var dx = p.x - x;
            var dy = p.y - y;
            var d2 = dx * dx + dy * dy;
            if (d2 < r2) {
              outNeighbors.push(pIdx);
            }
          }
        }
      }
    }
    return outNeighbors;
  };

  function SPHFluidSolver(options) {
    options = options || {};
    this.width = options.width || 800;
    this.height = options.height || 400;

    // Physical constants
    this.h = options.h || 16; // Interaction radius (smoothing length)
    this.restDensity = options.restDensity || 1000;
    this.gasStiffness = options.gasStiffness || 2000; // k
    this.viscosity = options.viscosity || 250;
    this.particleMass = options.particleMass || 65;
    this.gravityX = 0;
    this.gravityY = options.gravityY || 980; // Standard downward gravity
    this.dt = options.dt || 0.003;

    this.particles = [];
    this.spatialGrid = new SpatialHashGrid(this.h, this.width, this.height);
    this.neighborBuffer = [];

    this.initDamBreak(options.numParticles || 350);
  }

  SPHFluidSolver.prototype.initDamBreak = function (count) {
    count = count || 350;
    this.particles = [];
    var startX = 20;
    var startY = 20;
    var spacing = this.h * 0.7;

    var curX = startX;
    var curY = startY;

    for (var i = 0; i < count; i++) {
      this.particles.push({
        x: curX,
        y: curY,
        vx: 0,
        vy: 0,
        ax: 0,
        ay: 0,
        density: this.restDensity,
        pressure: 0
      });

      curX += spacing;
      if (curX > this.width * 0.32) {
        curX = startX;
        curY += spacing;
      }
    }
  };

  SPHFluidSolver.prototype.computeDensitiesPressures = function () {
    var N = this.particles.length;
    var h = this.h;
    var h2 = h * h;
    var mass = this.particleMass;
    var k = this.gasStiffness;
    var rho0 = this.restDensity;

    // Populate spatial hash grid
    this.spatialGrid.clear();
    for (var p = 0; p < N; p++) {
      this.spatialGrid.insert(p, this.particles[p].x, this.particles[p].y);
    }

    var neighbors = this.neighborBuffer;

    for (var i = 0; i < N; i++) {
      var pi = this.particles[i];
      this.spatialGrid.queryNeighbors(pi.x, pi.y, h, this.particles, neighbors);

      var density = 0;
      for (var n = 0; n < neighbors.length; n++) {
        var pj = this.particles[neighbors[n]];
        var dx = pj.x - pi.x;
        var dy = pj.y - pi.y;
        var r2 = dx * dx + dy * dy;
        density += mass * poly6Kernel(r2, h);
      }

      pi.density = Math.max(density, rho0 * 0.5);
      // Equation of state
      pi.pressure = Math.max(0, k * (pi.density - rho0));
    }
  };

  SPHFluidSolver.prototype.computeForces = function () {
    var N = this.particles.length;
    var h = this.h;
    var mass = this.particleMass;
    var visc = this.viscosity;
    var neighbors = this.neighborBuffer;

    for (var i = 0; i < N; i++) {
      var pi = this.particles[i];
      var fPressX = 0;
      var fPressY = 0;
      var fViscX = 0;
      var fViscY = 0;

      this.spatialGrid.queryNeighbors(pi.x, pi.y, h, this.particles, neighbors);

      for (var n = 0; n < neighbors.length; n++) {
        var jIdx = neighbors[n];
        if (i === jIdx) continue;
        var pj = this.particles[jIdx];

        var dx = pj.x - pi.x;
        var dy = pj.y - pi.y;
        var r = Math.sqrt(dx * dx + dy * dy);

        if (r < h && r > 0.0001) {
          // Symmetric Pressure Force
          var pressGrad = spikyGradientCoeff(r, h);
          var avgPress = (pi.pressure + pj.pressure) / (2 * pj.density);
          fPressX += -mass * avgPress * pressGrad * dx;
          fPressY += -mass * avgPress * pressGrad * dy;

          // Viscosity Force
          var lap = viscLaplacian(r, h);
          fViscX += visc * mass * ((pj.vx - pi.vx) / pj.density) * lap;
          fViscY += visc * mass * ((pj.vy - pi.vy) / pj.density) * lap;
        }
      }

      // Acceleration = (F_press + F_visc) / rho + gravity
      pi.ax = (fPressX + fViscX) / pi.density + this.gravityX;
      pi.ay = (fPressY + fViscY) / pi.density + this.gravityY;
    }
  };

  SPHFluidSolver.prototype.integrate = function () {
    var N = this.particles.length;
    var dt = this.dt;
    var w = this.width;
    var h = this.height;
    var bounce = -0.55;
    var r = 4; // Particle display radius

    for (var i = 0; i < N; i++) {
      var p = this.particles[i];

      // Symplectic Euler
      p.vx += p.ax * dt;
      p.vy += p.ay * dt;

      // Velocity damping cap
      var speed2 = p.vx * p.vx + p.vy * p.vy;
      if (speed2 > 600000) {
        var scale = Math.sqrt(600000 / speed2);
        p.vx *= scale;
        p.vy *= scale;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Tank boundary collisions
      if (p.x < r) {
        p.x = r;
        p.vx *= bounce;
      } else if (p.x > w - r) {
        p.x = w - r;
        p.vx *= bounce;
      }

      if (p.y < r) {
        p.y = r;
        p.vy *= bounce;
      } else if (p.y > h - r) {
        p.y = h - r;
        p.vy *= bounce;
      }
    }
  };

  SPHFluidSolver.prototype.step = function () {
    this.computeDensitiesPressures();
    this.computeForces();
    this.integrate();
  };

  SPHFluidSolver.prototype.applyPointerForce = function (mx, my, forceX, forceY, radius) {
    radius = radius || 40;
    var r2 = radius * radius;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var dx = p.x - mx;
      var dy = p.y - my;
      var d2 = dx * dx + dy * dy;
      if (d2 < r2) {
        var factor = 1 - Math.sqrt(d2) / radius;
        p.vx += forceX * factor;
        p.vy += forceY * factor;
      }
    }
  };

  SPHFluidSolver.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Render fluid particles
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      var normSpeed = Math.min(1.0, speed / 350);

      // Interpolate from deep water blue to radiant bright cyan
      var r = Math.floor(10 + normSpeed * 46);
      var g = Math.floor(140 + normSpeed * 108);
      var b = Math.floor(220 + normSpeed * 35);

      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, 2 * PI);
      ctx.fill();
    }
  };

  var API = {
    SPHFluidSolver: SPHFluidSolver,
    poly6Kernel: poly6Kernel,
    spikyGradientCoeff: spikyGradientCoeff,
    viscLaplacian: viscLaplacian,
    SpatialHashGrid: SpatialHashGrid
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.SPHFluidSolverAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
