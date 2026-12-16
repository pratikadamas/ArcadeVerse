/* ============================================================================
 * ArcadeVerse — Jump-Flooding Weighted Centroidal Voronoi (JFA-LBG) Stippler
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.JfaVoronoiStippler = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Run O(log N) Jump-Flooding Algorithm (JFA) on a (w x h) grid
   * to assign each pixel to its nearest seed index.
   */
  function jumpFloodingVoronoi(w, h, seeds) {
    const grid = new Int32Array(w * h).fill(-1);
    for (let i = 0; i < seeds.length; i++) {
      const sx = Math.max(0, Math.min(w - 1, Math.round(seeds[i].x)));
      const sy = Math.max(0, Math.min(h - 1, Math.round(seeds[i].y)));
      grid[sy * w + sx] = i;
    }

    let step = 1;
    while (step < Math.max(w, h)) step <<= 1;
    step >>= 1;

    const next = new Int32Array(grid);
    while (step >= 1) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let bestIdx = grid[y * w + x];
          let bestDist = bestIdx >= 0
            ? (x - seeds[bestIdx].x) ** 2 + (y - seeds[bestIdx].y) ** 2
            : Infinity;

          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx * step;
              const ny = y + dy * step;
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
              const cand = grid[ny * w + nx];
              if (cand < 0) continue;
              const d = (x - seeds[cand].x) ** 2 + (y - seeds[cand].y) ** 2;
              if (d < bestDist) {
                bestDist = d;
                bestIdx = cand;
              }
            }
          }
          next[y * w + x] = bestIdx;
        }
      }
      grid.set(next);
      step >>= 1;
    }
    return grid;
  }

  function lloydRelaxStep(w, h, seeds, densityMap = null) {
    const voronoi = jumpFloodingVoronoi(w, h, seeds);
    const sumX = new Float64Array(seeds.length);
    const sumY = new Float64Array(seeds.length);
    const sumW = new Float64Array(seeds.length);
    let energy = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = voronoi[y * w + x];
        if (idx < 0) continue;
        const weight = densityMap ? densityMap[y * w + x] : 1.0;
        sumX[idx] += x * weight;
        sumY[idx] += y * weight;
        sumW[idx] += weight;
        energy += weight * ((x - seeds[idx].x) ** 2 + (y - seeds[idx].y) ** 2);
      }
    }

    for (let i = 0; i < seeds.length; i++) {
      if (sumW[i] > 1e-6) {
        seeds[i].x = sumX[i] / sumW[i];
        seeds[i].y = sumY[i] / sumW[i];
      }
    }
    return energy;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('JfaVoronoiStippler: container not found');

    const W = options.width || 160;
    const H = options.height || 160;
    let seeds = Array.from({ length: options.count || 120 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H
    }));

    el.classList.add('av-jfa-lab');
    el.innerHTML = `
      <div class="av-jfa-toolbar">
        <button type="button" data-step="1" class="av-jfa-btn">+1 Lloyd Step</button>
        <button type="button" data-step="5" class="av-jfa-btn">+5 Lloyd Steps</button>
        <button type="button" data-action="reset" class="av-jfa-btn">Reset Seeds</button>
        <span class="av-jfa-status">Energy: 0</span>
      </div>
      <canvas class="av-jfa-canvas" width="480" height="480"></canvas>
    `;

    const canvas = el.querySelector('.av-jfa-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-jfa-status');

    function render(energy = 0) {
      statusEl.textContent = `Seeds: ${seeds.length} | Energy: ${Math.round(energy)}`;
      const scale = canvas.width / W;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      for (const s of seeds) {
        ctx.beginPath();
        ctx.arc(s.x * scale, s.y * scale, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.action === 'reset') {
        seeds = Array.from({ length: options.count || 120 }, () => ({
          x: Math.random() * W,
          y: Math.random() * H
        }));
        render(0);
        return;
      }
      const steps = parseInt(btn.dataset.step || '1', 10);
      let energy = 0;
      for (let i = 0; i < steps; i++) energy = lloydRelaxStep(W, H, seeds);
      render(energy);
    });

    render(lloydRelaxStep(W, H, seeds));
    return { seeds, render };
  }

  return { jumpFloodingVoronoi, lloydRelaxStep, mount };
});
