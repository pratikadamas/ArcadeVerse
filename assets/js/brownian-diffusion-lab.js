/**
 * Brownian Motion, Langevin Dynamics & Diffusion MSD Lab
 * Pure Vanilla JS + Canvas 2D ensemble simulator for 2D Brownian random walks,
 * Langevin damping, and mean-squared displacement <r^2> = 4Dt analysis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BrownianDiffusionLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createRng(seed) {
    let s = (seed >>> 0) || 123456789;
    return function () {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function gaussianPair(rng) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const r = Math.sqrt(-2 * Math.log(u1));
    const theta = 2 * Math.PI * u2;
    return [r * Math.cos(theta), r * Math.sin(theta)];
  }

  function createEnsemble(count, options) {
    const opts = options || {};
    const particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        trail: [{ x: 0, y: 0 }]
      });
    }
    return {
      particles: particles,
      D: opts.D !== undefined ? opts.D : 1.0,
      gamma: opts.gamma !== undefined ? opts.gamma : 2.0,
      time: 0,
      rng: createRng(opts.seed || 42)
    };
  }

  function stepOverdamped(ensemble, dt) {
    const sigma = Math.sqrt(2 * ensemble.D * dt);
    for (let i = 0; i < ensemble.particles.length; i++) {
      const p = ensemble.particles[i];
      const g = gaussianPair(ensemble.rng);
      p.x += sigma * g[0];
      p.y += sigma * g[1];
      if (p.trail.length < 200) {
        p.trail.push({ x: p.x, y: p.y });
      }
    }
    ensemble.time += dt;
  }

  function stepLangevin(ensemble, dt) {
    const gamma = ensemble.gamma;
    const noiseAmp = Math.sqrt(2 * gamma * gamma * ensemble.D * dt);
    const decay = Math.exp(-gamma * dt);
    for (let i = 0; i < ensemble.particles.length; i++) {
      const p = ensemble.particles[i];
      const g = gaussianPair(ensemble.rng);
      p.vx = p.vx * decay + noiseAmp * g[0];
      p.vy = p.vy * decay + noiseAmp * g[1];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.trail.length < 200) {
        p.trail.push({ x: p.x, y: p.y });
      }
    }
    ensemble.time += dt;
  }

  function computeMSD(ensemble) {
    const n = ensemble.particles.length;
    if (n === 0) return { msd: 0, meanX: 0, meanY: 0 };
    let sumR2 = 0;
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < n; i++) {
      const p = ensemble.particles[i];
      sumR2 += p.x * p.x + p.y * p.y;
      sumX += p.x;
      sumY += p.y;
    }
    return {
      msd: sumR2 / n,
      meanX: sumX / n,
      meanY: sumY / n
    };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'brownian-lab-shell';

    const header = document.createElement('div');
    header.className = 'brownian-lab-header';
    header.innerHTML = '<h2>Brownian Motion &amp; Diffusion MSD Lab</h2><p>2D Random Walk &amp; Langevin Ensemble</p>';

    const controls = document.createElement('div');
    controls.className = 'brownian-lab-controls';
    controls.innerHTML =
      '<button type="button" data-action="step">Step 20</button>' +
      '<button type="button" data-action="reset">Reset</button>' +
      '<span class="brownian-status" data-role="status">MSD: 0.00</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    canvas.className = 'brownian-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    let ensemble = createEnsemble(60, { D: 1.0, seed: 101 });
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.5;
      const scale = 18;

      ctx.strokeStyle = 'rgba(88, 166, 255, 0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < ensemble.particles.length; i++) {
        const tr = ensemble.particles[i].trail;
        ctx.beginPath();
        for (let k = 0; k < tr.length; k++) {
          const px = cx + tr[k].x * scale;
          const py = cy + tr[k].y * scale;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      ctx.fillStyle = '#7ee787';
      for (let i = 0; i < ensemble.particles.length; i++) {
        const p = ensemble.particles[i];
        ctx.beginPath();
        ctx.arc(cx + p.x * scale, cy + p.y * scale, 2.5, 0, 2 * Math.PI);
        ctx.fill();
      }

      const stats = computeMSD(ensemble);
      statusEl.textContent = 't=' + ensemble.time.toFixed(2) + ' | MSD=' + stats.msd.toFixed(2);
    }

    controls.addEventListener('click', function (e) {
      const action = e.target && e.target.getAttribute('data-action');
      if (action === 'reset') {
        ensemble = createEnsemble(60, { D: 1.0, seed: 101 });
      } else if (action === 'step') {
        for (let i = 0; i < 20; i++) stepOverdamped(ensemble, 0.05);
      }
      render();
    });

    render();
    return { render: render };
  }

  return {
    createEnsemble: createEnsemble,
    stepOverdamped: stepOverdamped,
    stepLangevin: stepLangevin,
    computeMSD: computeMSD,
    initUI: initUI
  };
}));
