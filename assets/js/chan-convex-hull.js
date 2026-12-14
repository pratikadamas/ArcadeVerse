(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChanConvexHull = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function cross(o, a, b) {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  function andrewMonotoneChain(points) {
    const uniq = Array.from(new Map(points.map((p) => [`${p.x},${p.y}`, p])).values())
      .sort((a, b) => a.x - b.x || a.y - b.y);
    if (uniq.length <= 2) return uniq;
    const lower = [];
    for (const p of uniq) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = uniq.length - 1; i >= 0; i--) {
      const p = uniq[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  function chanHull(points) {
    const uniq = Array.from(new Map(points.map((p) => [`${p.x},${p.y}`, p])).values());
    const n = uniq.length;
    if (n <= 3) return andrewMonotoneChain(uniq);

    for (let t = 1; t <= 10; t++) {
      const m = Math.min(n, Math.pow(2, Math.pow(2, t)));
      const groups = [];
      for (let i = 0; i < n; i += m) {
        groups.push(andrewMonotoneChain(uniq.slice(i, i + m)));
      }
      let p0 = uniq[0];
      for (const p of uniq) {
        if (p.x < p0.x || (p.x === p0.x && p.y < p0.y)) p0 = p;
      }
      const hull = [p0];
      for (let step = 0; step < m; step++) {
        const cur = hull[hull.length - 1];
        let next = null;
        for (const g of groups) {
          for (const cand of g) {
            if (cand.x === cur.x && cand.y === cur.y) continue;
            if (!next) { next = cand; continue; }
            const c = cross(cur, next, cand);
            if (c < 0 || (c === 0 && (Math.hypot(cand.x - cur.x, cand.y - cur.y) > Math.hypot(next.x - cur.x, next.y - cur.y)))) {
              next = cand;
            }
          }
        }
        if (!next || (next.x === p0.x && next.y === p0.y)) return hull;
        hull.push(next);
      }
    }
    return andrewMonotoneChain(uniq);
  }

  var _modal = null;
  function renderHull(canvas) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var pts = [];
    for (var i = 0; i < 40; i++) {
      pts.push({ x: 80 + ((i * 137) % (w - 160)), y: 40 + ((i * 97) % (h - 80)) });
    }
    var hull = chanHull(pts);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    hull.forEach(function (p, idx) {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    pts.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-chan-lab-modal';
    _modal.innerHTML = '<div class="av-chan-lab"><div class="av-chan-lab-head"><h2 class="av-chan-lab-title">Chan Output-Sensitive O(n log h) Convex Hull</h2><button class="av-chan-lab-close" aria-label="Close">x</button></div><div class="av-chan-lab-body"><canvas class="av-chan-lab-canvas" width="660" height="260"></canvas></div><div class="av-chan-lab-stats"><span>Mini-Hull Partitioning</span><span>Jarvis Tangent Wrapping</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-chan-lab-close').addEventListener('click', closeModal);
    renderHull(_modal.querySelector('canvas'));
  }

  return { cross, andrewMonotoneChain, chanHull, openModal, closeModal };
}));
