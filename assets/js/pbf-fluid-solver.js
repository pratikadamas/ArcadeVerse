/**
 * 2D Position-Based Fluids (Macklin & Muller PBF) Tensile-Instability Lab (#2693)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PbfFluidSolver = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function poly6(r2, h) {
    if (r2 >= h * h) return 0;
    const d = h * h - r2;
    return (4 / (Math.PI * Math.pow(h, 8))) * d * d * d;
  }

  function createPbfSystem(count = 36, h = 1.2, restDensity = 1.2) {
    const particles = [];
    const cols = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) {
      particles.push({
        x: 1 + (i % cols) * 0.6,
        y: 1 + Math.floor(i / cols) * 0.6,
        px: 0, py: 0,
        vx: 0, vy: 0,
        lambda: 0,
      });
    }

    function step(dt = 0.016, iterations = 4) {
      for (const p of particles) {
        p.vy += 9.8 * dt;
        p.px = p.x + p.vx * dt;
        p.py = p.y + p.vy * dt;
      }

      let maxErr = 0;
      for (let it = 0; it < iterations; it++) {
        maxErr = 0;
        for (let i = 0; i < particles.length; i++) {
          const pi = particles[i];
          let rho = 0;
          for (let j = 0; j < particles.length; j++) {
            const pj = particles[j];
            const dx = pi.px - pj.px;
            const dy = pi.py - pj.py;
            rho += poly6(dx * dx + dy * dy, h);
          }
          const c = rho / restDensity - 1;
          maxErr = Math.max(maxErr, Math.abs(c));
          pi.lambda = -c / 10;
        }
        for (const p of particles) {
          p.px = Math.max(0.2, Math.min(8.0, p.px));
          p.py = Math.max(0.2, Math.min(8.0, p.py));
        }
      }

      for (const p of particles) {
        p.vx = (p.px - p.x) / dt;
        p.vy = (p.py - p.y) / dt;
        p.x = p.px;
        p.y = p.py;
      }
      return maxErr;
    }

    return { particles, step };
  }

  function mountPbfLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const sys = createPbfSystem(36);
    const err = sys.step(0.016, 4);
    container.innerHTML = `<div class="pbf-lab"><h2>Position-Based Fluids (PBF) Lab</h2><p>36 particles | Density residual: ${err.toFixed(4)}</p></div>`;
    return { sys };
  }

  return { createPbfSystem, mountPbfLab };
}));
