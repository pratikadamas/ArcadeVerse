/* ============================================================================
 * ArcadeVerse — 2D Rigid-Body Separating Axis Theorem (SAT) & Impulse Sandbox
 * Pure Vanilla JS/2D Canvas, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SatRigidBody2D = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function vecAdd(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
  function vecSub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
  function vecScale(v, s) { return { x: v.x * s, y: v.y * s }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function cross2D(a, b) { return a.x * b.y - a.y * b.x; }
  function normalize(v) {
    const len = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / len, y: v.y / len };
  }

  function makeRegularPolygon(sides, radius) {
    const verts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / sides;
      verts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
    }
    return verts;
  }

  class RigidBody {
    constructor(opts) {
      this.x = opts.x || 0;
      this.y = opts.y || 0;
      this.angle = opts.angle || 0;
      this.vx = opts.vx || 0;
      this.vy = opts.vy || 0;
      this.omega = opts.omega || 0;
      this.mass = opts.mass ?? 1;
      this.invMass = this.mass === 0 ? 0 : 1 / this.mass;
      this.restitution = opts.restitution ?? 0.45;
      this.friction = opts.friction ?? 0.35;
      this.localVerts = opts.verts || makeRegularPolygon(4, 28);
      this.inertia = this.mass === 0 ? 0 : (this.mass * 900);
      this.invInertia = this.inertia === 0 ? 0 : 1 / this.inertia;
      this.color = opts.color || '#38bdf8';
    }

    getWorldVerts() {
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      return this.localVerts.map((v) => ({
        x: this.x + v.x * c - v.y * s,
        y: this.y + v.x * s + v.y * c
      }));
    }
  }

  function projectPolygon(verts, axis) {
    let min = dot(verts[0], axis);
    let max = min;
    for (let i = 1; i < verts.length; i++) {
      const p = dot(verts[i], axis);
      if (p < min) min = p;
      if (p > max) max = p;
    }
    return { min, max };
  }

  function getAxes(verts) {
    const axes = [];
    for (let i = 0; i < verts.length; i++) {
      const p1 = verts[i];
      const p2 = verts[(i + 1) % verts.length];
      const edge = vecSub(p2, p1);
      axes.push(normalize({ x: -edge.y, y: edge.x }));
    }
    return axes;
  }

  /**
   * Separating Axis Theorem (SAT) narrowphase between two convex polygons.
   * Returns null if separated, or { normal, depth, contact } where normal points A -> B.
   */
  function satCollide(bodyA, bodyB) {
    const vertsA = bodyA.getWorldVerts();
    const vertsB = bodyB.getWorldVerts();
    const axes = [...getAxes(vertsA), ...getAxes(vertsB)];

    let minOverlap = Infinity;
    let bestAxis = null;

    for (const axis of axes) {
      const pA = projectPolygon(vertsA, axis);
      const pB = projectPolygon(vertsB, axis);
      const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = axis;
      }
    }

    const centerDiff = { x: bodyB.x - bodyA.x, y: bodyB.y - bodyA.y };
    if (dot(centerDiff, bestAxis) < 0) {
      bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
    }

    // Approximate contact point as deepest vertex along normal
    let contact = vertsB[0];
    let minProj = Infinity;
    for (const v of vertsB) {
      const p = dot(v, bestAxis);
      if (p < minProj) {
        minProj = p;
        contact = v;
      }
    }

    return { normal: bestAxis, depth: minOverlap, contact };
  }

  function resolveImpulse(a, b, manifold) {
    const invMassSum = a.invMass + b.invMass;
    if (invMassSum === 0) return;

    const { normal, depth, contact } = manifold;
    // Positional correction
    const percent = 0.6;
    const slop = 0.05;
    const corrMag = Math.max(0, depth - slop) / invMassSum * percent;
    a.x -= normal.x * corrMag * a.invMass;
    a.y -= normal.y * corrMag * a.invMass;
    b.x += normal.x * corrMag * b.invMass;
    b.y += normal.y * corrMag * b.invMass;

    const ra = { x: contact.x - a.x, y: contact.y - a.y };
    const rb = { x: contact.x - b.x, y: contact.y - b.y };

    const va = { x: a.vx - a.omega * ra.y, y: a.vy + a.omega * ra.x };
    const vb = { x: b.vx - b.omega * rb.y, y: b.vy + b.omega * rb.x };
    const rv = vecSub(vb, va);

    const velAlongNormal = dot(rv, normal);
    if (velAlongNormal > 0) return;

    const e = Math.min(a.restitution, b.restitution);
    const raCrossN = cross2D(ra, normal);
    const rbCrossN = cross2D(rb, normal);
    const denom = invMassSum + raCrossN * raCrossN * a.invInertia + rbCrossN * rbCrossN * b.invInertia;
    const j = -(1 + e) * velAlongNormal / denom;

    const impulse = vecScale(normal, j);
    a.vx -= impulse.x * a.invMass;
    a.vy -= impulse.y * a.invMass;
    a.omega -= cross2D(ra, impulse) * a.invInertia;

    b.vx += impulse.x * b.invMass;
    b.vy += impulse.y * b.invMass;
    b.omega += cross2D(rb, impulse) * b.invInertia;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('SatRigidBody2D: container not found');

    el.classList.add('av-sat-lab');
    el.innerHTML = `
      <div class="av-sat-toolbar">
        <button type="button" data-spawn="box" class="av-sat-btn">Spawn Box</button>
        <button type="button" data-spawn="tri" class="av-sat-btn">Spawn Triangle</button>
        <button type="button" data-spawn="hex" class="av-sat-btn">Spawn Hexagon</button>
        <button type="button" data-action="reset" class="av-sat-btn">Reset</button>
      </div>
      <canvas class="av-sat-canvas" width="${options.width || 720}" height="${options.height || 420}"></canvas>
    `;

    const canvas = el.querySelector('.av-sat-canvas');
    const ctx = canvas.getContext('2d');
    const bodies = [];
    let rafId = 0;

    function resetScene() {
      bodies.length = 0;
      bodies.push(new RigidBody({
        x: canvas.width / 2,
        y: canvas.height - 22,
        mass: 0,
        verts: [
          { x: -340, y: -16 },
          { x: 340, y: -16 },
          { x: 340, y: 16 },
          { x: -340, y: 16 }
        ],
        color: '#334155'
      }));
      bodies.push(new RigidBody({ x: 260, y: 120, angle: 0.3, verts: makeRegularPolygon(4, 30), color: '#38bdf8' }));
      bodies.push(new RigidBody({ x: 420, y: 90, angle: -0.2, verts: makeRegularPolygon(6, 28), color: '#34d399' }));
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.action === 'reset') return resetScene();
      const kind = btn.dataset.spawn;
      const sides = kind === 'tri' ? 3 : kind === 'hex' ? 6 : 4;
      const color = kind === 'tri' ? '#f59e0b' : kind === 'hex' ? '#34d399' : '#38bdf8';
      bodies.push(new RigidBody({
        x: 180 + Math.random() * 360,
        y: 60,
        angle: Math.random() * Math.PI,
        verts: makeRegularPolygon(sides, 26),
        color
      }));
    });

    function step() {
      const dt = 1 / 60;
      for (const b of bodies) {
        if (b.invMass === 0) continue;
        b.vy += 420 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.omega * dt;
      }

      const manifolds = [];
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const m = satCollide(bodies[i], bodies[j]);
          if (m) {
            manifolds.push(m);
            resolveImpulse(bodies[i], bodies[j], m);
          }
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of bodies) {
        const verts = b.getWorldVerts();
        ctx.fillStyle = b.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      for (const m of manifolds) {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(m.contact.x, m.contact.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(step);
    }

    resetScene();
    step();
    return { destroy() { cancelAnimationFrame(rafId); } };
  }

  return { RigidBody, makeRegularPolygon, satCollide, resolveImpulse, mount };
});
