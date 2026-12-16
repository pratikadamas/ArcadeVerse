(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFortunesBeachlineLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parabolaY(focus, directrixY, x) {
    var denom = 2 * (focus.y - directrixY);
    if (Math.abs(denom) < 1e-9) return -Infinity;
    var dx = x - focus.x;
    return (dx * dx + focus.y * focus.y - directrixY * directrixY) / denom;
  }

  function circumcircle(a, b, c) {
    var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 1e-9) return null;

    var a2 = a.x * a.x + a.y * a.y;
    var b2 = b.x * b.x + b.y * b.y;
    var c2 = c.x * c.x + c.y * c.y;

    var ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
    var uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
    var r2 = (ux - a.x) * (ux - a.x) + (uy - a.y) * (uy - a.y);

    return { x: ux, y: uy, r2: r2, r: Math.sqrt(r2) };
  }

  function computeVoronoi(sites, bounds) {
    var pts = Array.isArray(sites) ? sites : [];
    var n = pts.length;
    var b = bounds || { minX: 0, minY: 0, maxX: 560, maxY: 320 };
    if (n < 2) return { vertices: [], edges: [] };

    var vertices = [];
    var edgeMap = new Map();

    // Delaunay empty-circumcircle dual vertices
    for (var i = 0; i < n; i++) {
      for (var j = i + 1; j < n; j++) {
        for (var k = j + 1; k < n; k++) {
          var cc = circumcircle(pts[i], pts[j], pts[k]);
          if (!cc) continue;
          var empty = true;
          for (var m = 0; m < n; m++) {
            if (m === i || m === j || m === k) continue;
            var dx = pts[m].x - cc.x;
            var dy = pts[m].y - cc.y;
            if (dx * dx + dy * dy < cc.r2 - 1e-7) {
              empty = false;
              break;
            }
          }
          if (empty) {
            var vIdx = vertices.length;
            vertices.push({ x: cc.x, y: cc.y, r: cc.r, sites: [i, j, k] });
            var pairs = [[i, j], [j, k], [i, k]];
            pairs.forEach(function (pair) {
              var key = pair[0] + ':' + pair[1];
              if (!edgeMap.has(key)) edgeMap.set(key, []);
              edgeMap.get(key).push(vIdx);
            });
          }
        }
      }
    }

    var edges = [];
    edgeMap.forEach(function (vList, key) {
      var parts = key.split(':').map(Number);
      var sA = pts[parts[0]];
      var sB = pts[parts[1]];
      if (vList.length === 2) {
        edges.push({
          siteA: parts[0],
          siteB: parts[1],
          p1: { x: vertices[vList[0]].x, y: vertices[vList[0]].y },
          p2: { x: vertices[vList[1]].x, y: vertices[vList[1]].y }
        });
      } else if (vList.length === 1) {
        var v0 = vertices[vList[0]];
        var mx = 0.5 * (sA.x + sB.x);
        var my = 0.5 * (sA.y + sB.y);
        var dx = -(sB.y - sA.y);
        var dy = sB.x - sA.x;
        var len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        if ((mx - v0.x) * dx + (my - v0.y) * dy < 0) {
          dx = -dx;
          dy = -dy;
        }
        edges.push({
          siteA: parts[0],
          siteB: parts[1],
          p1: { x: v0.x, y: v0.y },
          p2: { x: v0.x + dx * 600, y: v0.y + dy * 600 }
        });
      }
    });

    // Degenerate collinear fallback when no circumcircles exist
    if (vertices.length === 0 && n >= 2) {
      var sorted = pts
        .map(function (p, idx) { return { x: p.x, y: p.y, idx: idx }; })
        .sort(function (a, c) { return a.x !== c.x ? a.x - c.x : a.y - c.y; });
      for (var s = 0; s < sorted.length - 1; s++) {
        var aPt = sorted[s];
        var bPt = sorted[s + 1];
        var midX = 0.5 * (aPt.x + bPt.x);
        var midY = 0.5 * (aPt.y + bPt.y);
        var nx = -(bPt.y - aPt.y);
        var ny = bPt.x - aPt.x;
        var nLen = Math.hypot(nx, ny) || 1;
        nx /= nLen;
        ny /= nLen;
        edges.push({
          siteA: aPt.idx,
          siteB: bPt.idx,
          p1: { x: midX - nx * 400, y: midY - ny * 400 },
          p2: { x: midX + nx * 400, y: midY + ny * 400 }
        });
      }
    }

    return { vertices: vertices, edges: edges, bounds: b };
  }

  var modalEl = null;

  function drawBeachline(canvas, sites, sweepY, diagram) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    // Voronoi edges
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    diagram.edges.forEach(function (e) {
      ctx.beginPath();
      ctx.moveTo(e.p1.x, e.p1.y);
      ctx.lineTo(e.p2.x, e.p2.y);
      ctx.stroke();
    });

    // Beachline upper envelope
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    var started = false;
    for (var x = 0; x < w; x += 2) {
      var bestY = -Infinity;
      for (var i = 0; i < sites.length; i++) {
        if (sites[i].y < sweepY - 1) {
          var py = parabolaY(sites[i], sweepY, x);
          if (py > bestY) bestY = py;
        }
      }
      if (Number.isFinite(bestY) && bestY >= -50 && bestY <= h + 50) {
        if (!started) {
          ctx.moveTo(x, bestY);
          started = true;
        } else {
          ctx.lineTo(x, bestY);
        }
      }
    }
    ctx.stroke();

    // Sweep line
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, sweepY);
    ctx.lineTo(w, sweepY);
    ctx.stroke();

    // Sites
    ctx.fillStyle = '#22c55e';
    sites.forEach(function (s) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'fbl-modal is-open';
    modalEl.innerHTML =
      '<div class="fbl-dialog" role="dialog" aria-modal="true" aria-label="Fortunes Sweep-Line Beachline Lab">' +
      '  <div class="fbl-header">' +
      '    <h2>Fortune Sweep-Line Beachline &amp; Voronoi Lab</h2>' +
      '    <button type="button" class="fbl-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="fbl-controls">' +
      '    <label>Sweep Line Y: <input type="range" id="fbl-sweep" min="20" max="310" step="2" value="180"></label>' +
      '  </div>' +
      '  <canvas id="fbl-canvas" width="560" height="320"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#fbl-canvas');
    var sweepEl = modalEl.querySelector('#fbl-sweep');
    var sites = [
      { x: 120, y: 80 },
      { x: 280, y: 60 },
      { x: 420, y: 110 },
      { x: 190, y: 190 },
      { x: 350, y: 220 },
      { x: 260, y: 265 }
    ];
    var diagram = computeVoronoi(sites);

    function update() {
      drawBeachline(canvas, sites, parseFloat(sweepEl.value), diagram);
    }

    sweepEl.addEventListener('input', update);
    modalEl.querySelector('.fbl-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    parabolaY: parabolaY,
    circumcircle: circumcircle,
    computeVoronoi: computeVoronoi,
    openModal: openModal,
    closeModal: closeModal
  };
});
