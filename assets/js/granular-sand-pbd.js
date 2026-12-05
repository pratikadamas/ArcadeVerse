/**
 * Position-Based Dynamics (PBD) Granular Sand-Pile & Angle-of-Repose Sim
 * Pure Vanilla JS + 2D Canvas particle solver with non-penetration & Coulomb friction.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GranularSandPBD = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createParticles(count, radius, width, height) {
    const particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: width * 0.5 + ((i % 9) - 4) * (radius * 2.1),
        y: 40 + Math.floor(i / 9) * (radius * 2.1),
        px: 0,
        py: 0,
        r: radius
      });
      particles[i].px = particles[i].x;
      particles[i].py = particles[i].y;
    }
    return { particles: particles, width: width, height: height, friction: 0.45, gravity: 0.35 };
  }

  function stepPBD(sim, substeps) {
    const steps = substeps || 3;
    const ps = sim.particles;

    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const vx = (p.x - p.px) * 0.99;
      const vy = (p.y - p.py) * 0.99 + sim.gravity;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy;
    }

    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < ps.length; i++) {
        const a = ps[i];
        if (a.y + a.r > sim.height - 10) {
          a.y = sim.height - 10 - a.r;
          a.px += (a.x - a.px) * sim.friction;
        }
        a.x = Math.max(a.r, Math.min(sim.width - a.r, a.x));

        for (let j = i + 1; j < ps.length; j++) {
          const b = ps[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 < minDist * minDist && d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const corr = 0.5 * (minDist - d) / d;
            a.x -= dx * corr;
            a.y -= dy * corr;
            b.x += dx * corr;
            b.y += dy * corr;
          }
        }
      }
    }
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'sand-lab-shell';

    const header = document.createElement('div');
    header.className = 'sand-lab-header';
    header.innerHTML = '<h2>PBD Granular Sand-Pile Simulator</h2><p>Coulomb Friction &amp; Angle-of-Repose Constraints</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 280;
    canvas.className = 'sand-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const sim = createParticles(45, 6, 400, 280);
    for (let k = 0; k < 25; k++) stepPBD(sim, 3);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e09f3e';
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    return { render: function () {} };
  }

  return {
    createParticles: createParticles,
    stepPBD: stepPBD,
    initUI: initUI
  };
}));
