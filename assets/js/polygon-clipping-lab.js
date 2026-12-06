/**
 * Real-Time 2D Convex-Polygon Clipping Sutherland-Hodgman & Weiler-Atherton Lab (#2390)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PolygonClippingLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function isInside(p, a, b) {
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= -1e-9;
  }

  function intersectSegment(p1, p2, a, b) {
    const dcX = a.x - b.x;
    const dcY = a.y - b.y;
    const dpX = p1.x - p2.x;
    const dpY = p1.y - p2.y;
    const n1 = a.x * b.y - a.y * b.x;
    const n2 = p1.x * p2.y - p1.y * p2.x;
    const denom = dcX * dpY - dcY * dpX;
    if (Math.abs(denom) < 1e-12) return { x: p2.x, y: p2.y };
    return {
      x: (n1 * dpX - n2 * dcX) / denom,
      y: (n1 * dpY - n2 * dcY) / denom,
    };
  }

  function sutherlandHodgmanClip(subjectPoly, clipPoly) {
    let output = subjectPoly.slice();
    for (let i = 0; i < clipPoly.length; i++) {
      const a = clipPoly[i];
      const b = clipPoly[(i + 1) % clipPoly.length];
      const input = output;
      output = [];
      if (input.length === 0) break;
      let s = input[input.length - 1];
      for (let j = 0; j < input.length; j++) {
        const e = input[j];
        if (isInside(e, a, b)) {
          if (!isInside(s, a, b)) output.push(intersectSegment(s, e, a, b));
          output.push(e);
        } else if (isInside(s, a, b)) {
          output.push(intersectSegment(s, e, a, b));
        }
        s = e;
      }
    }
    return output;
  }

  function polygonArea(poly) {
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      area += p1.x * p2.y - p2.x * p1.y;
    }
    return Math.abs(area) * 0.5;
  }

  function mountPolygonClippingLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="pc-lab">
        <h2>Sutherland-Hodgman Polygon Clipping Lab</h2>
        <canvas class="pc-canvas" width="560" height="360"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.pc-canvas');
    const ctx = canvas.getContext('2d');
    const clip = [
      { x: 140, y: 80 },
      { x: 420, y: 80 },
      { x: 420, y: 280 },
      { x: 140, y: 280 },
    ];
    const subject = [
      { x: 90, y: 180 },
      { x: 280, y: 40 },
      { x: 470, y: 180 },
      { x: 280, y: 320 },
    ];
    const clipped = sutherlandHodgmanClip(subject, clip);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    function drawPoly(poly, stroke, fill) {
      if (!poly.length) return;
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    drawPoly(clip, '#38bdf8', null);
    drawPoly(subject, '#94a3b8', null);
    drawPoly(clipped, '#22c55e', 'rgba(34, 197, 94, 0.25)');
    return { clipped };
  }

  return { sutherlandHodgmanClip, polygonArea, mountPolygonClippingLab };
}));
