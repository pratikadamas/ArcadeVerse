/**
 * 2D Active-Matter Vicsek Flocking & Topological Phase-Transition Lab (#2698)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VicsekActiveMatter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createVicsekSwarm(count = 40, boxSize = 10, speed = 0.05, rInteract = 2.0) {
    const particles = Array.from({ length: count }, (_, i) => ({
      x: ((i * 1.7) % boxSize),
      y: ((i * 2.3) % boxSize),
      theta: 0.5,
      speed,
    }));

    function polarization() {
      let sx = 0, sy = 0;
      for (const p of particles) {
        sx += Math.cos(p.theta);
        sy += Math.sin(p.theta);
      }
      return Math.hypot(sx, sy) / Math.max(1, particles.length);
    }

    function step(eta = 0.1, rng = Math.random) {
      const nextTheta = new Float64Array(particles.length);
      for (let i = 0; i < particles.length; i++) {
        const pi = particles[i];
        let sx = 0, sy = 0;
        for (let j = 0; j < particles.length; j++) {
          const pj = particles[j];
          if (Math.hypot(pi.x - pj.x, pi.y - pj.y) <= rInteract) {
            sx += Math.cos(pj.theta);
            sy += Math.sin(pj.theta);
          }
        }
        nextTheta[i] = Math.atan2(sy, sx) + (rng() - 0.5) * eta;
      }
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.theta = nextTheta[i];
        p.x = (p.x + Math.cos(p.theta) * p.speed + boxSize) % boxSize;
        p.y = (p.y + Math.sin(p.theta) * p.speed + boxSize) % boxSize;
      }
      return polarization();
    }

    return { particles, step, polarization };
  }

  function mountVicsekLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const swarm = createVicsekSwarm(40);
    const phi = swarm.step(0.05);
    container.innerHTML = `<div class="vam-lab"><h2>Vicsek Active-Matter Flocking Lab</h2><p>Polarization Phi = ${phi.toFixed(3)}</p></div>`;
    return { swarm };
  }

  return { createVicsekSwarm, mountVicsekLab };
}));
