/**
 * Interactive 2D Medial Axis Transform (MAT) & Straight-Skeleton Polygon Lab (#2393)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MedialAxisSkeletonLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = ((yi > y) !== (yj > y)) &&
        (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distPointToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  function computeMedialAxis(poly, gridW = 60, gridH = 40, bounds = { x0: 0, y0: 0, x1: 300, y1: 200 }) {
    const dist = new Float32Array(gridW * gridH);
    const sx = (bounds.x1 - bounds.x0) / gridW;
    const sy = (bounds.y1 - bounds.y0) / gridH;

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const px = bounds.x0 + (gx + 0.5) * sx;
        const py = bounds.y0 + (gy + 0.5) * sy;
        if (!pointInPolygon(px, py, poly)) {
          dist[gy * gridW + gx] = 0;
          continue;
        }
        let minD = 1e9;
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          minD = Math.min(minD, distPointToSegment(px, py, a.x, a.y, b.x, b.y));
        }
        dist[gy * gridW + gx] = minD;
      }
    }

    const ridges = [];
    for (let gy = 1; gy < gridH - 1; gy++) {
      for (let gx = 1; gx < gridW - 1; gx++) {
        const d = dist[gy * gridW + gx];
        if (d <= 0) continue;
        const n = dist[(gy - 1) * gridW + gx];
        const s = dist[(gy + 1) * gridW + gx];
        const w = dist[gy * gridW + (gx - 1)];
        const e = dist[gy * gridW + (gx + 1)];
        if ((d >= n && d >= s) || (d >= w && d >= e)) {
          ridges.push({
            x: bounds.x0 + (gx + 0.5) * sx,
            y: bounds.y0 + (gy + 0.5) * sy,
            radius: d,
          });
        }
      }
    }
    return { ridges, dist, gridW, gridH };
  }

  function mountMedialAxisSkeletonLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="ma-lab">
        <h2>Medial Axis Transform (MAT) Lab</h2>
        <canvas class="ma-canvas" width="420" height="280"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.ma-canvas');
    const ctx = canvas.getContext('2d');
    const poly = [
      { x: 40, y: 40 },
      { x: 380, y: 40 },
      { x: 380, y: 120 },
      { x: 140, y: 120 },
      { x: 140, y: 240 },
      { x: 40, y: 240 },
    ];
    const { ridges } = computeMedialAxis(poly, 84, 56, { x0: 0, y0: 0, x1: 420, y1: 280 });
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#f472b6';
    for (const r of ridges) {
      ctx.fillRect(r.x - 1.5, r.y - 1.5, 3, 3);
    }
    return { ridges };
  }

  return { pointInPolygon, computeMedialAxis, mountMedialAxisSkeletonLab };
}));
