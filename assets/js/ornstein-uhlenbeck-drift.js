/* ============================================================================
 * ArcadeVerse — Ornstein-Uhlenbeck Mean-Reverting Brownian Drift & Fokker-Planck
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OrnsteinUhlenbeckDrift = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function randn(rng = Math.random) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function stepEulerMaruyama(x, theta, mu, sigma, dt, rng = Math.random) {
    const dw = Math.sqrt(dt) * randn(rng);
    return x + theta * (mu - x) * dt + sigma * dw;
  }

  function stationaryVariance(theta, sigma) {
    return (sigma * sigma) / (2 * Math.max(1e-9, theta));
  }

  function simulateEnsemble(count = 64, steps = 200, params = {}) {
    const theta = params.theta ?? 2.0;
    const mu = params.mu ?? 0.0;
    const sigma = params.sigma ?? 1.2;
    const dt = params.dt ?? 0.02;
    const x0 = params.x0 ?? mu;

    const paths = Array.from({ length: count }, () => [x0]);
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < count; i++) {
        const prev = paths[i][paths[i].length - 1];
        paths[i].push(stepEulerMaruyama(prev, theta, mu, sigma, dt));
      }
    }
    return paths;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('OrnsteinUhlenbeckDrift: container not found');

    el.classList.add('av-ou-lab');
    el.innerHTML = `
      <div class="av-ou-toolbar">
        <label class="av-ou-label">Mean-Reversion theta:
          <input type="range" min="0.5" max="6.0" step="0.25" value="2.0" data-param="theta" />
        </label>
        <button type="button" data-action="resim" class="av-ou-btn">Re-sample 64 Paths</button>
        <span class="av-ou-status">sigma_eq: 0.600</span>
      </div>
      <canvas class="av-ou-canvas" width="${options.width || 720}" height="${options.height || 380}"></canvas>
    `;

    const canvas = el.querySelector('.av-ou-canvas');
    const ctx = canvas.getContext('2d');
    const thetaInput = el.querySelector('[data-param="theta"]');
    const statusEl = el.querySelector('.av-ou-status');

    function render() {
      const theta = parseFloat(thetaInput.value);
      const sigma = 1.2;
      const mu = 0;
      const sigmaEq = Math.sqrt(stationaryVariance(theta, sigma));
      statusEl.textContent = `Stationary std sigma_eq: ${sigmaEq.toFixed(3)} (+/-2 sigma band)`;

      const paths = simulateEnsemble(64, 160, { theta, mu, sigma, dt: 0.02, x0: 2.2 });
      const w = canvas.width;
      const h = canvas.height;
      const midY = h / 2;
      const scaleY = 55;

      ctx.clearRect(0, 0, w, h);

      // +/- 2 sigma_eq band
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(0, midY - 2 * sigmaEq * scaleY, w, 4 * sigmaEq * scaleY);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1;
      for (const path of paths) {
        ctx.beginPath();
        path.forEach((val, idx) => {
          const px = (idx / (path.length - 1)) * w;
          const py = midY - val * scaleY;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }

    thetaInput.addEventListener('input', render);
    el.querySelector('[data-action="resim"]').addEventListener('click', render);
    render();
    return { render };
  }

  return { stepEulerMaruyama, stationaryVariance, simulateEnsemble, mount };
});
