/* ============================================================================
 * ArcadeVerse — Catmull-Rom & Cubic Bezier Arc-Length Parameterized Spline Lab
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SplineArclengthLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  /**
   * Centripetal Catmull-Rom evaluation between p1 and p2 for t in [0, 1].
   */
  function evalCatmullRom(p0, p1, p2, p3, t, alpha = 0.5) {
    const eps = 1e-6;
    const d01 = Math.max(eps, Math.pow(dist(p0, p1), alpha));
    const d12 = Math.max(eps, Math.pow(dist(p1, p2), alpha));
    const d23 = Math.max(eps, Math.pow(dist(p2, p3), alpha));

    const t0 = 0;
    const t1 = t0 + d01;
    const t2 = t1 + d12;
    const t3 = t2 + d23;
    const u = t1 + t * (t2 - t1);

    const lerpPt = (a, b, ta, tb) => {
      const denom = Math.max(eps, tb - ta);
      const w1 = (tb - u) / denom;
      const w2 = (u - ta) / denom;
      return { x: a.x * w1 + b.x * w2, y: a.y * w1 + b.y * w2 };
    };

    const A1 = lerpPt(p0, p1, t0, t1);
    const A2 = lerpPt(p1, p2, t1, t2);
    const A3 = lerpPt(p2, p3, t2, t3);
    const B1 = lerpPt(A1, A2, t0, t2);
    const B2 = lerpPt(A2, A3, t1, t3);
    return lerpPt(B1, B2, t1, t2);
  }

  function evalCubicBezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    return {
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
    };
  }

  class SplineCurve {
    constructor(points, options = {}) {
      this.points = points.map((p) => ({ x: p.x, y: p.y }));
      this.mode = options.mode || 'catmull'; // 'catmull' | 'bezier'
      this.closed = Boolean(options.closed);
      this.alpha = options.alpha ?? 0.5;
      this.lutSamples = options.lutSamples || 256;
      this.lut = [];
      this.totalLength = 0;
      this.rebuildLUT();
    }

    evaluateAtT(t) {
      const pts = this.points;
      const n = pts.length;
      if (n === 0) return { x: 0, y: 0 };
      if (n === 1) return { x: pts[0].x, y: pts[0].y };

      const clamped = Math.max(0, Math.min(1, t));
      if (this.mode === 'bezier' && n >= 4) {
        const segCount = Math.floor((n - 1) / 3);
        const scaled = clamped * segCount;
        const seg = Math.min(segCount - 1, Math.floor(scaled));
        const localT = scaled - seg;
        const i = seg * 3;
        return evalCubicBezier(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], localT);
      }

      const segCount = this.closed ? n : n - 1;
      const scaled = clamped * segCount;
      const seg = Math.min(segCount - 1, Math.floor(scaled));
      const localT = scaled - seg;

      const getPt = (idx) => {
        if (this.closed) return pts[((idx % n) + n) % n];
        return pts[Math.max(0, Math.min(n - 1, idx))];
      };
      return evalCatmullRom(getPt(seg - 1), getPt(seg), getPt(seg + 1), getPt(seg + 2), localT, this.alpha);
    }

    rebuildLUT() {
      this.lut = [{ t: 0, s: 0, pt: this.evaluateAtT(0) }];
      let accum = 0;
      let prev = this.lut[0].pt;
      for (let i = 1; i <= this.lutSamples; i++) {
        const t = i / this.lutSamples;
        const pt = this.evaluateAtT(t);
        accum += dist(prev, pt);
        this.lut.push({ t, s: accum, pt });
        prev = pt;
      }
      this.totalLength = accum;
    }

    /**
     * Map normalized arc-length sNorm in [0, 1] -> parameter t in [0, 1].
     */
    arcLengthToT(sNorm) {
      if (this.totalLength <= 1e-9) return Math.max(0, Math.min(1, sNorm));
      const target = Math.max(0, Math.min(1, sNorm)) * this.totalLength;
      let lo = 0;
      let hi = this.lut.length - 1;
      while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (this.lut[mid].s < target) lo = mid;
        else hi = mid;
      }
      const a = this.lut[lo];
      const b = this.lut[hi];
      const span = Math.max(1e-9, b.s - a.s);
      const frac = (target - a.s) / span;
      return a.t + frac * (b.t - a.t);
    }

    evaluateAtArcLength(sNorm) {
      return this.evaluateAtT(this.arcLengthToT(sNorm));
    }

    frenetFrame(t, eps = 0.002) {
      const t0 = Math.max(0, t - eps);
      const t1 = Math.min(1, t + eps);
      const p0 = this.evaluateAtT(t0);
      const p1 = this.evaluateAtT(t1);
      const pm = this.evaluateAtT(t);
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.max(1e-6, Math.hypot(dx, dy));
      const tx = dx / len;
      const ty = dy / len;
      const nx = -ty;
      const ny = tx;
      // Second derivative approximation for curvature
      const ddx = p1.x - 2 * pm.x + p0.x;
      const ddy = p1.y - 2 * pm.y + p0.y;
      const dt = Math.max(1e-6, (t1 - t0) * 0.5);
      const curvature = (dx * ddy - dy * ddx) / Math.pow(len, 3) * dt;
      return { point: pm, tangent: { x: tx, y: ty }, normal: { x: nx, y: ny }, curvature };
    }
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('SplineArclengthLab: container not found');

    el.classList.add('av-spline-lab');
    el.innerHTML = `
      <div class="av-spline-toolbar">
        <div class="av-spline-group">
          <button type="button" data-action="mode" class="av-spline-btn">Mode: Catmull-Rom</button>
          <button type="button" data-action="closed" class="av-spline-btn">Closed: Off</button>
          <button type="button" data-action="comb" class="av-spline-btn">Curvature Comb: On</button>
          <button type="button" data-action="reset" class="av-spline-btn">Reset Points</button>
        </div>
        <div class="av-spline-legend">
          <span class="av-spline-chip av-chip-s">Arc-Length s (Constant Speed)</span>
          <span class="av-spline-chip av-chip-t">Naive t (Bunches)</span>
        </div>
      </div>
      <canvas class="av-spline-canvas" width="${options.width || 720}" height="${options.height || 420}"></canvas>
      <div class="av-spline-status">Drag control points to test uneven spacing.</div>
    `;

    const canvas = el.querySelector('.av-spline-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-spline-status');
    const defaultPts = () => [
      { x: 90, y: 290 },
      { x: 140, y: 120 },
      { x: 185, y: 110 },
      { x: 340, y: 310 },
      { x: 520, y: 120 },
      { x: 640, y: 250 }
    ];

    const state = {
      mode: 'catmull',
      closed: false,
      showComb: true,
      points: defaultPts(),
      dragIdx: -1,
      progress: 0,
      rafId: 0
    };

    let curve = new SplineCurve(state.points, { mode: state.mode, closed: state.closed });

    function rebuild() {
      curve = new SplineCurve(state.points, { mode: state.mode, closed: state.closed });
      statusEl.textContent = `Total Arc Length: ${curve.totalLength.toFixed(1)} px | Points: ${state.points.length}`;
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Control polygon
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      state.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      if (state.closed) ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      // Curvature comb
      if (state.showComb) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
          const t = i / 64;
          const f = curve.frenetFrame(t);
          const scale = Math.max(-45, Math.min(45, f.curvature * 1800));
          ctx.moveTo(f.point.x, f.point.y);
          ctx.lineTo(f.point.x + f.normal.x * scale, f.point.y + f.normal.y * scale);
        }
        ctx.stroke();
      }

      // Main spline
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const pt = curve.evaluateAtT(i / 160);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Naive t tracer (amber)
      const ptT = curve.evaluateAtT(state.progress);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(ptT.x, ptT.y, 7, 0, Math.PI * 2);
      ctx.fill();

      // Constant-speed s tracer (emerald) + Frenet tangent/normal
      const sT = curve.arcLengthToT(state.progress);
      const frame = curve.frenetFrame(sT);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(frame.point.x, frame.point.y);
      ctx.lineTo(frame.point.x + frame.tangent.x * 26, frame.point.y + frame.tangent.y * 26);
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(frame.point.x, frame.point.y, 8, 0, Math.PI * 2);
      ctx.fill();

      // Control points
      state.points.forEach((p, idx) => {
        ctx.fillStyle = idx === state.dragIdx ? '#f43f5e' : '#f8fafc';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    function tick() {
      state.progress = (state.progress + 0.004) % 1;
      draw();
      state.rafId = requestAnimationFrame(tick);
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === 'mode') {
        state.mode = state.mode === 'catmull' ? 'bezier' : 'catmull';
        btn.textContent = `Mode: ${state.mode === 'catmull' ? 'Catmull-Rom' : 'Cubic Bezier'}`;
      } else if (act === 'closed') {
        state.closed = !state.closed;
        btn.textContent = `Closed: ${state.closed ? 'On' : 'Off'}`;
      } else if (act === 'comb') {
        state.showComb = !state.showComb;
        btn.textContent = `Curvature Comb: ${state.showComb ? 'On' : 'Off'}`;
      } else if (act === 'reset') {
        state.points = defaultPts();
      }
      rebuild();
    });

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      state.dragIdx = state.points.findIndex((p) => Math.hypot(p.x - x, p.y - y) < 14);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (state.dragIdx < 0) return;
      const rect = canvas.getBoundingClientRect();
      state.points[state.dragIdx].x = Math.max(12, Math.min(canvas.width - 12, ((e.clientX - rect.left) / rect.width) * canvas.width));
      state.points[state.dragIdx].y = Math.max(12, Math.min(canvas.height - 12, ((e.clientY - rect.top) / rect.height) * canvas.height));
      rebuild();
    });

    window.addEventListener('pointerup', () => {
      state.dragIdx = -1;
    });

    rebuild();
    tick();

    return {
      destroy() {
        cancelAnimationFrame(state.rafId);
      }
    };
  }

  return {
    evalCatmullRom,
    evalCubicBezier,
    SplineCurve,
    mount
  };
});
