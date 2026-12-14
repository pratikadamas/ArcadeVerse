(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VisibilityPolygon2D = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function raySegmentIntersection(ox, oy, dx, dy, ax, ay, bx, by) {
    const sx = bx - ax;
    const sy = by - ay;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-9) return null;
    const qx = ax - ox;
    const qy = ay - oy;
    const t = (qx * sy - qy * sx) / denom;
    const u = (qx * dy - qy * dx) / denom;
    if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6) {
      return { t, x: ox + dx * t, y: oy + dy * t };
    }
    return null;
  }

  function computeVisibilityPolygon(ox, oy, segments, bounds = { w: 600, h: 400 }) {
    const allSegs = [
      [0, 0, bounds.w, 0],
      [bounds.w, 0, bounds.w, bounds.h],
      [bounds.w, bounds.h, 0, bounds.h],
      [0, bounds.h, 0, 0],
      ...(segments || [])
    ];

    const angles = [];
    const eps = 1e-4;
    allSegs.forEach(([ax, ay, bx, by]) => {
      const a1 = Math.atan2(ay - oy, ax - ox);
      const a2 = Math.atan2(by - oy, bx - ox);
      angles.push(a1 - eps, a1, a1 + eps, a2 - eps, a2, a2 + eps);
    });

    const hits = [];
    for (const angle of angles) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let closest = null;
      for (const [ax, ay, bx, by] of allSegs) {
        const hit = raySegmentIntersection(ox, oy, dx, dy, ax, ay, bx, by);
        if (hit && (!closest || hit.t < closest.t)) {
          closest = hit;
        }
      }
      if (closest) {
        hits.push({ angle, x: closest.x, y: closest.y, t: closest.t });
      }
    }

    hits.sort((a, b) => a.angle - b.angle);
    return hits;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = `
      <div class="av-vis-lab">
        <div class="av-vis-header">
          <h3>2D Visibility Polygon &amp; Shadow Raycaster</h3>
          <label><input id="vis-soft" type="checkbox" checked> Soft Penumbra</label>
        </div>
        <canvas id="vis-canvas" width="600" height="360"></canvas>
      </div>
    `;
    const canvas = container.querySelector('#vis-canvas');
    const ctx = canvas.getContext('2d');
    const softEl = container.querySelector('#vis-soft');
    const segments = [
      [140, 80, 220, 80], [220, 80, 220, 170], [220, 170, 140, 170], [140, 170, 140, 80],
      [360, 160, 480, 130], [480, 130, 460, 250], [460, 250, 360, 160]
    ];
    let lx = 300;
    let ly = 180;

    function render() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const poly = computeVisibilityPolygon(lx, ly, segments, { w: canvas.width, h: canvas.height });
      if (poly.length > 2) {
        ctx.save();
        if (softEl.checked) ctx.filter = 'blur(3px)';
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      segments.forEach(([ax, ay, bx, by]) => {
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      });
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();
    }

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      lx = ((e.clientX - r.left) / r.width) * canvas.width;
      ly = ((e.clientY - r.top) / r.height) * canvas.height;
      render();
    });
    softEl.addEventListener('change', render);
    render();
    return { render };
  }

  return { raySegmentIntersection, computeVisibilityPolygon, mount };
}));
