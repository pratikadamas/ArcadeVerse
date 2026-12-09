/**
 * 2D Coupled Pendulum-Cart & Double-Well Duffing Chaos Attractor Lab (#2696)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DuffingChaosLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function duffingDeriv(x, v, t, params) {
    const { delta = 0.25, gamma = 0.3, omega = 1.2 } = params || {};
    const dx = v;
    const dv = -delta * v + x - x * x * x + gamma * Math.cos(omega * t);
    return [dx, dv];
  }

  function integrateDuffingRK4(x0, v0, steps = 500, dt = 0.02, params = {}) {
    let x = x0, v = v0, t = 0;
    const traj = [{ x, v, t }];
    for (let i = 0; i < steps; i++) {
      const [k1x, k1v] = duffingDeriv(x, v, t, params);
      const [k2x, k2v] = duffingDeriv(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v, t + 0.5 * dt, params);
      const [k3x, k3v] = duffingDeriv(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v, t + 0.5 * dt, params);
      const [k4x, k4v] = duffingDeriv(x + dt * k3x, v + dt * k3v, t + dt, params);
      x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
      v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      t += dt;
      traj.push({ x, v, t });
    }
    return traj;
  }

  function mountDuffingLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const traj = integrateDuffingRK4(0.5, 0.0, 400, 0.02, { delta: 0.25, gamma: 0.35, omega: 1.2 });
    container.innerHTML = `<div class="dcl-lab"><h2>Duffing Double-Well Chaos Lab</h2><p>Integrated ${traj.length} RK4 phase-portrait points.</p></div>`;
    return { traj };
  }

  return { duffingDeriv, integrateDuffingRK4, mountDuffingLab };
}));
