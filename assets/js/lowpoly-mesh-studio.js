/**
 * Delaunay-Based Low-Poly Image Triangulation & Edge-Guided Mesh Simplifier
 * Pure Vanilla JS + 2D Canvas Bowyer-Watson Delaunay triangulation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LowpolyMeshStudio = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function inCircumcircle(ax, ay, bx, by, cx, cy, px, py) {
    const adx = ax - px, ady = ay - py;
    const bdx = bx - px, bdy = by - py;
    const cdx = cx - px, cdy = cy - py;
    const abdet = adx * bdy - bdx * ady;
    const bcdet = bdx * cdy - cdx * bdy;
    const cadet = cdx * ady - adx * cdy;
    const alift = adx * adx + ady * ady;
    const blift = bdx * bdx + bdy * bdy;
    const clift = cdx * cdx + cdy * cdy;
    const orient = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const det = alift * bcdet + blift * cadet + clift * abdet;
    return orient > 0 ? det > 1e-9 : det < -1e-9;
  }

  function bowyerWatson(points) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < points.length; i++) {
      if (points[i].x < minX) minX = points[i].x;
      if (points[i].y < minY) minY = points[i].y;
      if (points[i].x > maxX) maxX = points[i].x;
      if (points[i].y > maxY) maxY = points[i].y;
    }
    const dx = (maxX - minX) || 1;
    const dy = (maxY - minY) || 1;
    const dMax = Math.max(dx, dy) * 10;
    const st0 = { x: minX - dMax, y: minY - dMax, super: true };
    const st1 = { x: minX + dMax * 2, y: minY - dMax, super: true };
    const st2 = { x: minX, y: minY + dMax * 2, super: true };

    let triangles = [[st0, st1, st2]];

    for (let pIdx = 0; pIdx < points.length; pIdx++) {
      const p = points[pIdx];
      const bad = [];
      for (let t = 0; t < triangles.length; t++) {
        const tri = triangles[t];
        if (inCircumcircle(tri[0].x, tri[0].y, tri[1].x, tri[1].y, tri[2].x, tri[2].y, p.x, p.y)) {
          bad.push(tri);
        }
      }

      const polygon = [];
      for (let b = 0; b < bad.length; b++) {
        const tri = bad[b];
        const edges = [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]];
        for (let e = 0; e < 3; e++) {
          const edge = edges[e];
          let shared = false;
          for (let ob = 0; ob < bad.length; ob++) {
            if (ob === b) continue;
            const ot = bad[ob];
            if (ot.indexOf(edge[0]) !== -1 && ot.indexOf(edge[1]) !== -1) {
              shared = true;
              break;
            }
          }
          if (!shared) polygon.push(edge);
        }
      }

      triangles = triangles.filter(function (tri) { return bad.indexOf(tri) === -1; });
      for (let e = 0; e < polygon.length; e++) {
        triangles.push([polygon[e][0], polygon[e][1], p]);
      }
    }

    return triangles.filter(function (tri) {
      return !tri[0].super && !tri[1].super && !tri[2].super;
    });
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'lowpoly-lab-shell';
    root.innerHTML = '<h2>Delaunay Low-Poly Mesh Studio</h2><p>Bowyer-Watson Triangulation</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 240;
    canvas.className = 'lowpoly-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const pts = [
      { x: 20, y: 20 }, { x: 340, y: 20 }, { x: 340, y: 220 }, { x: 20, y: 220 },
      { x: 180, y: 120 }, { x: 100, y: 80 }, { x: 260, y: 160 }
    ];
    const tris = bowyerWatson(pts);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#58a6ff';
    for (let i = 0; i < tris.length; i++) {
      ctx.beginPath();
      ctx.moveTo(tris[i][0].x, tris[i][0].y);
      ctx.lineTo(tris[i][1].x, tris[i][1].y);
      ctx.lineTo(tris[i][2].x, tris[i][2].y);
      ctx.closePath();
      ctx.stroke();
    }
    return { render: function () {} };
  }

  return {
    inCircumcircle: inCircumcircle,
    bowyerWatson: bowyerWatson,
    initUI: initUI
  };
}));
