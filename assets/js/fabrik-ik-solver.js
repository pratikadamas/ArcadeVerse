/* ============================================================================
 * ArcadeVerse — FABRIK Inverse Kinematics (IK) Multi-Jointed Tentacle Solver
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FabrikIKSolver = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function clampAngle(dx, dy, refDx, refDy, maxAngle) {
    const a = Math.atan2(dy, dx);
    const ref = Math.atan2(refDy, refDx);
    let diff = a - ref;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= maxAngle) return { x: dx, y: dy };
    const clamped = ref + Math.sign(diff) * maxAngle;
    const len = Math.hypot(dx, dy);
    return { x: Math.cos(clamped) * len, y: Math.sin(clamped) * len };
  }

  class FabrikChain {
    constructor(origin, lengths, options = {}) {
      this.origin = { x: origin.x, y: origin.y };
      this.lengths = lengths.slice();
      this.maxAngle = options.maxAngle ?? Math.PI; // per-joint cone limit
      this.constrainAngles = Boolean(options.constrainAngles);
      this.joints = [{ x: origin.x, y: origin.y }];
      let x = origin.x;
      for (const len of this.lengths) {
        x += len;
        this.joints.push({ x, y: origin.y });
      }
      this.totalLength = this.lengths.reduce((a, b) => a + b, 0);
    }

    solve(target, iterations = 12, tolerance = 0.5) {
      const n = this.joints.length;
      if (n < 2) return;

      const dToTarget = dist(this.origin, target);
      if (dToTarget >= this.totalLength) {
        // Out of reach: collinear extension toward target
        const dx = (target.x - this.origin.x) / (dToTarget || 1);
        const dy = (target.y - this.origin.y) / (dToTarget || 1);
        this.joints[0] = { x: this.origin.x, y: this.origin.y };
        for (let i = 0; i < this.lengths.length; i++) {
          this.joints[i + 1] = {
            x: this.joints[i].x + dx * this.lengths[i],
            y: this.joints[i].y + dy * this.lengths[i]
          };
        }
        return;
      }

      for (let iter = 0; iter < iterations; iter++) {
        if (dist(this.joints[n - 1], target) <= tolerance) break;

        // Backward reaching: end-effector -> root
        this.joints[n - 1] = { x: target.x, y: target.y };
        for (let i = n - 2; i >= 0; i--) {
          const r = Math.max(1e-6, dist(this.joints[i + 1], this.joints[i]));
          const lambda = this.lengths[i] / r;
          this.joints[i] = {
            x: (1 - lambda) * this.joints[i + 1].x + lambda * this.joints[i].x,
            y: (1 - lambda) * this.joints[i + 1].y + lambda * this.joints[i].y
          };
        }

        // Forward reaching: root -> end-effector
        this.joints[0] = { x: this.origin.x, y: this.origin.y };
        for (let i = 0; i < n - 1; i++) {
          let dx = this.joints[i + 1].x - this.joints[i].x;
          let dy = this.joints[i + 1].y - this.joints[i].y;
          const r = Math.max(1e-6, Math.hypot(dx, dy));
          dx = (dx / r) * this.lengths[i];
          dy = (dy / r) * this.lengths[i];

          if (this.constrainAngles && i > 0) {
            const refDx = this.joints[i].x - this.joints[i - 1].x;
            const refDy = this.joints[i].y - this.joints[i - 1].y;
            const c = clampAngle(dx, dy, refDx, refDy, this.maxAngle);
            dx = c.x;
            dy = c.y;
          }

          this.joints[i + 1] = {
            x: this.joints[i].x + dx,
            y: this.joints[i].y + dy
          };
        }
      }
    }
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('FabrikIKSolver: container not found');

    el.classList.add('av-ik-lab');
    el.innerHTML = `
      <div class="av-ik-toolbar">
        <button type="button" data-action="angle" class="av-ik-btn">Joint Limits: Off</button>
        <button type="button" data-action="reset" class="av-ik-btn">Reset Target</button>
        <span class="av-ik-status">Drag anywhere on canvas to move IK target.</span>
      </div>
      <canvas class="av-ik-canvas" width="${options.width || 720}" height="${options.height || 400}"></canvas>
    `;

    const canvas = el.querySelector('.av-ik-canvas');
    const ctx = canvas.getContext('2d');
    const chain = new FabrikChain({ x: 140, y: 200 }, [80, 70, 60, 50, 40], { maxAngle: Math.PI / 3 });
    const target = { x: 480, y: 160 };
    let dragging = false;

    function render() {
      chain.solve(target, 16, 0.25);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Reach circle
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(chain.origin.x, chain.origin.y, chain.totalLength, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bones
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      chain.joints.forEach((j, i) => (i === 0 ? ctx.moveTo(j.x, j.y) : ctx.lineTo(j.x, j.y)));
      ctx.stroke();

      // Joints
      chain.joints.forEach((j, i) => {
        ctx.fillStyle = i === 0 ? '#f59e0b' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(j.x, j.y, 6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Target
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(target.x, target.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'angle') {
        chain.constrainAngles = !chain.constrainAngles;
        btn.textContent = `Joint Limits: ${chain.constrainAngles ? 'On' : 'Off'}`;
      } else if (btn.dataset.action === 'reset') {
        target.x = 480;
        target.y = 160;
      }
      render();
    });

    const moveTarget = (e) => {
      const rect = canvas.getBoundingClientRect();
      target.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      target.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      render();
    };

    canvas.addEventListener('pointerdown', (e) => { dragging = true; moveTarget(e); });
    canvas.addEventListener('pointermove', (e) => { if (dragging) moveTarget(e); });
    window.addEventListener('pointerup', () => { dragging = false; });

    render();
    return { chain, render };
  }

  return { FabrikChain, mount };
});
