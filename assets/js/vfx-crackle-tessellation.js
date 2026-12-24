(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxCrackleTessellation = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateJitteredSeeds(width, height, cols, rows, seed) {
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error('Width and height must be positive finite numbers.');
    }
    if (!Number.isInteger(cols) || cols < 1 || !Number.isInteger(rows) || rows < 1) {
      throw new Error('Cols and rows must be positive integers.');
    }
    var rng = mulberry32(typeof seed === 'number' ? seed : 4261);
    var cellW = width / cols;
    var cellH = height / rows;
    var seeds = [];

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        seeds.push({
          x: (c + 0.15 + 0.7 * rng()) * cellW,
          y: (r + 0.15 + 0.7 * rng()) * cellH
        });
      }
    }
    return seeds;
  }

  function clipPolygonHalfPlane(poly, a, b) {
    if (poly.length === 0) return [];
    var midX = 0.5 * (a.x + b.x);
    var midY = 0.5 * (a.y + b.y);
    var nx = a.x - b.x;
    var ny = a.y - b.y;
    if (Math.hypot(nx, ny) < 1e-12) return poly;

    var inside = function (p) {
      return (p.x - midX) * nx + (p.y - midY) * ny >= -1e-9;
    };

    var intersect = function (p1, p2) {
      var d1 = (p1.x - midX) * nx + (p1.y - midY) * ny;
      var d2 = (p2.x - midX) * nx + (p2.y - midY) * ny;
      var denom = d1 - d2;
      if (Math.abs(denom) < 1e-12) return { x: p1.x, y: p1.y };
      var t = d1 / denom;
      return {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y)
      };
    };

    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var curr = poly[i];
      var prev = poly[(i - 1 + poly.length) % poly.length];
      var currIn = inside(curr);
      var prevIn = inside(prev);

      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  }

  function polygonArea(poly) {
    if (!Array.isArray(poly) || poly.length < 3) return 0;
    var sum = 0;
    for (var i = 0; i < poly.length; i++) {
      var p1 = poly[i];
      var p2 = poly[(i + 1) % poly.length];
      sum += p1.x * p2.y - p2.x * p1.y;
    }
    return Math.abs(sum) * 0.5;
  }

  function computeVoronoiFracture(width, height, seeds) {
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error('Width and height must be positive finite numbers.');
    }
    if (!Array.isArray(seeds) || seeds.length === 0) {
      throw new Error('Seeds must be a non-empty array.');
    }

    var bounds = [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height }
    ];

    var cells = [];
    var totalArea = 0;

    for (var i = 0; i < seeds.length; i++) {
      var poly = bounds.slice();
      for (var j = 0; j < seeds.length; j++) {
        if (i === j) continue;
        poly = clipPolygonHalfPlane(poly, seeds[i], seeds[j]);
        if (poly.length === 0) break;
      }
      var area = polygonArea(poly);
      totalArea += area;
      cells.push({
        seed: seeds[i],
        vertices: poly,
        area: area
      });
    }

    return {
      cells: cells,
      totalArea: totalArea,
      expectedArea: width * height
    };
  }

  function isReducedMotionActive() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement && document.documentElement.classList.contains('a11y-reduced-motion')) {
        return true;
      }
      if (document.body && document.body.classList.contains('arcade-reduced-motion')) {
        return true;
      }
    }
    return false;
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var seed = typeof opts.seed === 'number' ? opts.seed : 4261;
    var rafId = null;
    var phase = 0;

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'vct-root';
    rootEl.innerHTML =
      '<div class="vct-header">' +
      '  <div class="vct-title">Crackle Voronoi Fracture Overlay</div>' +
      '  <button type="button" class="vct-btn" data-role="regen">New Fracture</button>' +
      '</div>' +
      '<canvas class="vct-canvas" width="440" height="240" role="img" aria-label="Voronoi fracture seam glow canvas"></canvas>';

    container.appendChild(rootEl);

    var canvas = rootEl.querySelector('.vct-canvas');
    var ctx = canvas.getContext('2d');
    var regenBtn = rootEl.querySelector('[data-role="regen"]');

    var seeds = generateJitteredSeeds(canvas.width, canvas.height, 6, 4, seed);
    var fracture = computeVoronoiFracture(canvas.width, canvas.height, seeds);

    function drawFrame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var glow = isReducedMotionActive() ? 0.75 : 0.45 + 0.45 * Math.sin(phase);

      for (var i = 0; i < fracture.cells.length; i++) {
        var verts = fracture.cells[i].vertices;
        if (verts.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(verts[0].x, verts[0].y);
        for (var k = 1; k < verts.length; k++) {
          ctx.lineTo(verts[k].x, verts[k].y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fill();
        ctx.lineWidth = 1.75;
        ctx.strokeStyle = 'rgba(56, 189, 248, ' + glow.toFixed(3) + ')';
        ctx.stroke();
      }
    }

    function tick() {
      drawFrame();
      if (!isReducedMotionActive()) {
        phase += 0.04;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    regenBtn.addEventListener('click', function () {
      seed += 1;
      seeds = generateJitteredSeeds(canvas.width, canvas.height, 6, 4, seed);
      fracture = computeVoronoiFracture(canvas.width, canvas.height, seeds);
      drawFrame();
    });

    tick();

    return {
      destroy: function () {
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    generateJitteredSeeds: generateJitteredSeeds,
    polygonArea: polygonArea,
    computeVoronoiFracture: computeVoronoiFracture,
    isReducedMotionActive: isReducedMotionActive,
    mount: mount
  };
}));
