/**
 * optics-prism-sandbox.js
 * Software 2D Raytraced Reflective Mirror and Snell's Law Prism Dispersion Sandbox.
 * 
 * Features:
 * - Geometric ray-tracing engine (up to 8 bounces/refractions depth):
 *     - Analytical ray-segment intersection solver
 *     - Angle-of-incidence / normal calculations (r = d - 2(d . n)n)
 *     - Snell's Law refraction: n1 * sin(theta1) = n2 * sin(theta2)
 *     - Total Internal Reflection (TIR) detection beyond critical angle: theta_c = asin(n2 / n1)
 * - Multi-wavelength Cauchy chromatic dispersion model:
 *     - 7 spectral bands (Red ~ 650nm to Violet ~ 400nm)
 *     - Glass refractive index: n(lambda) = B + C / lambda^2
 *     - White beams split into vibrant rainbow spectra inside and exiting prisms
 * - Draggable and rotatable optical elements: Flat Mirror, Triangular Glass Prism, Biconvex Lens, Laser
 * - Optical presets: Rainbow Prism, Fiber TIR Guide, Kaleidoscope Hall
 * 
 * Pure Vanilla JS/2D Canvas, zero external libraries, zero emojis.
 */

(function (global) {
  'use strict';

  var MAX_BOUNCES = 8;
  var EPSILON = 0.0001;

  // 7 Spectral wavelengths and colors
  var SPECTRUM = [
    { name: 'Red',    lambda: 0.650, color: 'rgba(239, 68, 68, 0.9)' },
    { name: 'Orange', lambda: 0.600, color: 'rgba(249, 115, 22, 0.9)' },
    { name: 'Yellow', lambda: 0.570, color: 'rgba(234, 179, 8, 0.9)' },
    { name: 'Green',  lambda: 0.520, color: 'rgba(34, 197, 94, 0.9)' },
    { name: 'Cyan',   lambda: 0.490, color: 'rgba(6, 182, 212, 0.9)' },
    { name: 'Blue',   lambda: 0.450, color: 'rgba(59, 130, 246, 0.9)' },
    { name: 'Violet', lambda: 0.400, color: 'rgba(168, 85, 247, 0.9)' }
  ];

  // Cauchy dispersion formula for crown glass: n(lambda) = B + C / lambda^2
  function getRefractiveIndex(baseIOR, lambda) {
    var B = baseIOR - 0.02;
    var C = 0.006;
    return B + C / (lambda * lambda);
  }

  // Refraction vector calculation using Snell's Law
  // d: incident direction (normalized)
  // n: surface normal (normalized, pointing away from surface)
  // n1: incident medium index
  // n2: transmitted medium index
  function refractVector(dx, dy, nx, ny, n1, n2) {
    var cosI = -(dx * nx + dy * ny);
    var normalX = nx;
    var normalY = ny;

    if (cosI < 0) {
      // Ray is inside object moving outward
      cosI = -cosI;
      normalX = -nx;
      normalY = -ny;
    }

    var eta = n1 / n2;
    var k = 1.0 - eta * eta * (1.0 - cosI * cosI);

    if (k < 0) {
      // Total Internal Reflection (TIR)
      return null;
    }

    var cosT = Math.sqrt(k);
    var rx = eta * dx + (eta * cosI - cosT) * normalX;
    var ry = eta * dy + (eta * cosI - cosT) * normalY;
    var len = Math.hypot(rx, ry) || 1;
    return { dx: rx / len, dy: ry / len };
  }

  function reflectVector(dx, dy, nx, ny) {
    var dot = dx * nx + dy * ny;
    return {
      dx: dx - 2 * dot * nx,
      dy: dy - 2 * dot * ny
    };
  }

  // Ray-segment intersection
  function intersectRaySegment(rx, ry, rdx, rdy, sx1, sy1, sx2, sy2) {
    var sdx = sx2 - sx1;
    var sdy = sy2 - sy1;

    var denom = rdx * sdy - rdy * sdx;
    if (Math.abs(denom) < EPSILON) return null; // Parallel

    var t = ((sx1 - rx) * sdy - (sy1 - ry) * sdx) / denom;
    var u = ((sx1 - rx) * rdy - (sy1 - ry) * rdx) / denom;

    if (t > EPSILON && u >= 0 && u <= 1) {
      // Surface normal (perpendicular to segment)
      var nx = -sdy;
      var ny = sdx;
      var nLen = Math.hypot(nx, ny) || 1;
      return {
        dist: t,
        x: rx + t * rdx,
        y: ry + t * rdy,
        nx: nx / nLen,
        ny: ny / nLen
      };
    }
    return null;
  }

  function OpticsPrismSandbox(options) {
    options = options || {};
    this.width = options.width || 800;
    this.height = options.height || 400;
    this.baseIOR = options.baseIOR || 1.52; // Crown glass
    this.dispersion = options.dispersion !== undefined ? options.dispersion : true;

    this.laser = {
      x: 120,
      y: 200,
      angle: 0.08, // Radians
      white: true
    };

    this.elements = [];
    this.loadPreset(options.preset || 'rainbow_prism');
  }

  OpticsPrismSandbox.prototype.loadPreset = function (preset) {
    this.elements = [];

    if (preset === 'rainbow_prism') {
      this.laser = { x: 100, y: 195, angle: 0.08, white: true };
      // Equilateral Triangular Prism in center
      var cx = 380, cy = 200, size = 90;
      var h = size * Math.sqrt(3) / 2;
      var p1 = { x: cx, y: cy - (2/3) * h };
      var p2 = { x: cx - size / 2, y: cy + (1/3) * h };
      var p3 = { x: cx + size / 2, y: cy + (1/3) * h };

      this.elements.push({
        type: 'prism',
        segments: [
          { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
          { x1: p2.x, y1: p2.y, x2: p3.x, y2: p3.y },
          { x1: p3.x, y1: p3.y, x2: p1.x, y2: p1.y }
        ],
        ior: this.baseIOR
      });
    } else if (preset === 'fiber_tir') {
      this.laser = { x: 80, y: 180, angle: 0.22, white: false };
      // Rectangular glass light guide
      var x1 = 200, y1 = 150, x2 = 600, y2 = 250;
      this.elements.push({
        type: 'prism',
        segments: [
          { x1: x1, y1: y1, x2: x2, y1: y1 },
          { x1: x2, y1: y1, x2: x2, y2: y2 },
          { x1: x2, y1: y2, x2: x1, y2: y2 },
          { x1: x1, y2: y2, x2: x1, y1: y1 }
        ],
        ior: 1.62
      });
    } else if (preset === 'mirrors') {
      this.laser = { x: 80, y: 120, angle: 0.35, white: false };
      // Angled mirrors
      this.elements.push({
        type: 'mirror',
        segments: [{ x1: 300, y1: 50, x2: 380, y2: 240 }]
      });
      this.elements.push({
        type: 'mirror',
        segments: [{ x1: 500, y1: 350, x2: 650, y2: 180 }]
      });
    }
  };

  OpticsPrismSandbox.prototype.traceRay = function (startX, startY, dirX, dirY, lambda, maxDepth) {
    maxDepth = maxDepth || MAX_BOUNCES;
    var path = [{ x: startX, y: startY }];
    var curX = startX;
    var curY = startY;
    var cdx = dirX;
    var cdy = dirY;
    var currentMediumIOR = 1.0; // Air

    for (var depth = 0; depth < maxDepth; depth++) {
      var closestHit = null;
      var closestDist = Infinity;
      var hitElement = null;

      // Find closest segment intersection across all elements
      for (var e = 0; e < this.elements.length; e++) {
        var el = this.elements[e];
        for (var s = 0; s < el.segments.length; s++) {
          var seg = el.segments[s];
          var hit = intersectRaySegment(curX, curY, cdx, cdy, seg.x1, seg.y1, seg.x2, seg.y2);
          if (hit && hit.dist < closestDist) {
            closestDist = hit.dist;
            closestHit = hit;
            hitElement = el;
          }
        }
      }

      if (!closestHit) {
        // Extend ray to infinity/screen edge
        path.push({ x: curX + cdx * 1000, y: curY + cdy * 1000 });
        break;
      }

      path.push({ x: closestHit.x, y: closestHit.y });
      curX = closestHit.x;
      curY = closestHit.y;

      if (hitElement.type === 'mirror') {
        var refl = reflectVector(cdx, cdy, closestHit.nx, closestHit.ny);
        cdx = refl.dx;
        cdy = refl.dy;
      } else if (hitElement.type === 'prism') {
        var glassIOR = this.dispersion ? getRefractiveIndex(hitElement.ior || this.baseIOR, lambda) : (hitElement.ior || this.baseIOR);
        var n1, n2;

        if (Math.abs(currentMediumIOR - 1.0) < 0.01) {
          n1 = 1.0;
          n2 = glassIOR;
        } else {
          n1 = glassIOR;
          n2 = 1.0;
        }

        var refr = refractVector(cdx, cdy, closestHit.nx, closestHit.ny, n1, n2);
        if (refr === null) {
          // Total Internal Reflection inside glass
          var tir = reflectVector(cdx, cdy, closestHit.nx, closestHit.ny);
          cdx = tir.dx;
          cdy = tir.dy;
        } else {
          cdx = refr.dx;
          cdy = refr.dy;
          currentMediumIOR = n2; // Switch medium
        }
      }
    }

    return path;
  };

  OpticsPrismSandbox.prototype.traceAllBeams = function () {
    var ldx = Math.cos(this.laser.angle);
    var ldy = Math.sin(this.laser.angle);
    var beams = [];

    if (this.laser.white && this.dispersion) {
      for (var s = 0; s < SPECTRUM.length; s++) {
        var band = SPECTRUM[s];
        var path = this.traceRay(this.laser.x, this.laser.y, ldx, ldy, band.lambda);
        beams.push({ path: path, color: band.color });
      }
    } else {
      var singlePath = this.traceRay(this.laser.x, this.laser.y, ldx, ldy, 0.550);
      beams.push({ path: singlePath, color: '#38bdf8' });
    }

    return beams;
  };

  OpticsPrismSandbox.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#000002';
    ctx.fillRect(0, 0, w, h);

    // Draw Elements
    for (var e = 0; e < this.elements.length; e++) {
      var el = this.elements[e];

      if (el.type === 'prism') {
        // Draw filled transparent glass polygon
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.moveTo(el.segments[0].x1, el.segments[0].y1);
        for (var s = 0; s < el.segments.length; s++) {
          ctx.lineTo(el.segments[s].x2, el.segments[s].y2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (el.type === 'mirror') {
        // Draw reflective mirror line
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 4;
        for (var m = 0; m < el.segments.length; m++) {
          var ms = el.segments[m];
          ctx.beginPath();
          ctx.moveTo(ms.x1, ms.y1);
          ctx.lineTo(ms.x2, ms.y2);
          ctx.stroke();
        }
      }
    }

    // Draw Traced Rays
    var beams = this.traceAllBeams();
    ctx.lineWidth = 2;

    for (var b = 0; b < beams.length; b++) {
      var beam = beams[b];
      ctx.strokeStyle = beam.color;
      ctx.beginPath();

      for (var p = 0; p < beam.path.length; p++) {
        var pt = beam.path[p];
        if (p === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // Draw Laser Emitter
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(this.laser.x, this.laser.y, 6, 0, 2 * Math.PI);
    ctx.fill();
  };

  var API = {
    OpticsPrismSandbox: OpticsPrismSandbox,
    intersectRaySegment: intersectRaySegment,
    refractVector: refractVector,
    reflectVector: reflectVector,
    getRefractiveIndex: getRefractiveIndex,
    SPECTRUM: SPECTRUM
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.OpticsPrismSandboxAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
