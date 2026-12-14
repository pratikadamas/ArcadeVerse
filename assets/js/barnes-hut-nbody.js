/* ============================================================================
 * ArcadeVerse — Barnes-Hut Quadtree N-Body Gravitational Galaxy Simulator
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BarnesHutNBody = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class QuadNode {
    constructor(x, y, size) {
      this.x = x; // center x
      this.y = y; // center y
      this.size = size; // full width
      this.mass = 0;
      this.cx = 0;
      this.cy = 0;
      this.body = null;
      this.children = null;
    }

    insert(body, depth = 0) {
      if (this.mass === 0 && this.children === null) {
        this.body = body;
        this.mass = body.mass;
        this.cx = body.x;
        this.cy = body.y;
        return;
      }

      if (depth > 16) {
        const total = this.mass + body.mass;
        this.cx = (this.cx * this.mass + body.x * body.mass) / total;
        this.cy = (this.cy * this.mass + body.y * body.mass) / total;
        this.mass = total;
        return;
      }

      if (this.children === null) {
        const half = this.size * 0.5;
        const q = half * 0.5;
        this.children = [
          new QuadNode(this.x - q, this.y - q, half),
          new QuadNode(this.x + q, this.y - q, half),
          new QuadNode(this.x - q, this.y + q, half),
          new QuadNode(this.x + q, this.y + q, half)
        ];
        const existing = this.body;
        this.body = null;
        this._insertChild(existing, depth + 1);
      }

      this._insertChild(body, depth + 1);
      const total = this.mass + body.mass;
      this.cx = (this.cx * this.mass + body.x * body.mass) / total;
      this.cy = (this.cy * this.mass + body.y * body.mass) / total;
      this.mass = total;
    }

    _insertChild(body, depth) {
      const idx = (body.x >= this.x ? 1 : 0) + (body.y >= this.y ? 2 : 0);
      this.children[idx].insert(body, depth);
    }

    computeForce(body, theta = 0.5, G = 1.0, softening = 12) {
      if (this.mass === 0 || (this.body === body && this.children === null)) {
        return { fx: 0, fy: 0 };
      }
      const dx = this.cx - body.x;
      const dy = this.cy - body.y;
      const distSq = dx * dx + dy * dy + softening * softening;
      const dist = Math.sqrt(distSq);

      if (this.children === null || (this.size / dist) < theta) {
        const f = (G * body.mass * this.mass) / (distSq * dist);
        return { fx: f * dx, fy: f * dy };
      }

      let fx = 0;
      let fy = 0;
      for (const child of this.children) {
        const cf = child.computeForce(body, theta, G, softening);
        fx += cf.fx;
        fy += cf.fy;
      }
      return { fx, fy };
    }
  }

  function buildQuadtree(bodies, bounds = 1000) {
    const root = new QuadNode(0, 0, bounds);
    for (const b of bodies) root.insert(b);
    return root;
  }

  function stepSimulation(bodies, dt = 0.016, theta = 0.5, G = 120) {
    const tree = buildQuadtree(bodies, 1200);
    for (const b of bodies) {
      const { fx, fy } = tree.computeForce(b, theta, G, 10);
      b.vx += (fx / b.mass) * dt;
      b.vy += (fy / b.mass) * dt;
    }
    for (const b of bodies) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    return tree;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('BarnesHutNBody: container not found');

    el.classList.add('av-nbody-lab');
    el.innerHTML = `
      <div class="av-nbody-toolbar">
        <button type="button" data-action="tree" class="av-nbody-btn">Quadtree: On</button>
        <button type="button" data-action="reset" class="av-nbody-btn">Reset Galaxy</button>
        <span class="av-nbody-status">Barnes-Hut O(N log N) theta=0.55</span>
      </div>
      <canvas class="av-nbody-canvas" width="${options.width || 720}" height="${options.height || 440}"></canvas>
    `;

    const canvas = el.querySelector('.av-nbody-canvas');
    const ctx = canvas.getContext('2d');
    let showTree = true;
    let bodies = [];
    let rafId = 0;

    function initGalaxy() {
      bodies = [{ x: 0, y: 0, vx: 0, vy: 0, mass: 600, color: '#fbbf24' }];
      for (let i = 0; i < 140; i++) {
        const r = 35 + Math.random() * 170;
        const a = Math.random() * Math.PI * 2;
        const speed = Math.sqrt((120 * 600) / r) * 0.9;
        bodies.push({
          x: Math.cos(a) * r,
          y: Math.sin(a) * r,
          vx: -Math.sin(a) * speed,
          vy: Math.cos(a) * speed,
          mass: 1 + Math.random() * 2,
          color: '#38bdf8'
        });
      }
    }

    function drawNode(node) {
      if (!node || node.mass === 0) return;
      const sx = canvas.width / 2 + node.x - node.size / 2;
      const sy = canvas.height / 2 + node.y - node.size / 2;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeRect(sx, sy, node.size, node.size);
      if (node.children) node.children.forEach(drawNode);
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'tree') {
        showTree = !showTree;
        btn.textContent = `Quadtree: ${showTree ? 'On' : 'Off'}`;
      } else if (btn.dataset.action === 'reset') {
        initGalaxy();
      }
    });

    function tick() {
      const tree = stepSimulation(bodies, 0.016, 0.55, 120);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (showTree) drawNode(tree);

      for (const b of bodies) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(canvas.width / 2 + b.x, canvas.height / 2 + b.y, b.mass > 100 ? 5 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    }

    initGalaxy();
    tick();
    return { destroy() { cancelAnimationFrame(rafId); } };
  }

  return { QuadNode, buildQuadtree, stepSimulation, mount };
});
