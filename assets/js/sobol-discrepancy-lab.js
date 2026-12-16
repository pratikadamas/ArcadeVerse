/* ============================================================================
 * ArcadeVerse — Halton vs. Sobol Low-Discrepancy Blue-Noise Sampler Lab
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SobolDiscrepancyLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function vanDerCorput(n, base) {
    let q = 0;
    let bk = 1 / base;
    let idx = n;
    while (idx > 0) {
      q += (idx % base) * bk;
      idx = Math.floor(idx / base);
      bk /= base;
    }
    return q;
  }

  function generateHalton2D(count) {
    const pts = [];
    for (let i = 1; i <= count; i++) {
      pts.push({ x: vanDerCorput(i, 2), y: vanDerCorput(i, 3) });
    }
    return pts;
  }

  // 2D Sobol sequence using Gray-code bit-XOR with direction numbers
  function generateSobol2D(count) {
    const pts = [];
    const v2 = new Uint32Array(30);
    for (let i = 0; i < 30; i++) v2[i] = 1 << (31 - i);
    // Second dimension direction numbers (primitive polynomial x^2 + x + 1)
    const v3 = new Uint32Array(30);
    v3[0] = 1 << 31;
    v3[1] = 3 << 30;
    for (let i = 2; i < 30; i++) {
      v3[i] = v3[i - 1] ^ (v3[i - 1] >>> 1) ^ (v3[i - 2] >>> 2);
    }

    let x = 0;
    let y = 0;
    const norm = 1 / 4294967296;
    for (let i = 0; i < count; i++) {
      pts.push({ x: (x >>> 0) * norm, y: (y >>> 0) * norm });
      // Gray code: find rightmost zero bit of i
      let c = 0;
      let val = i;
      while ((val & 1) !== 0) {
        val >>>= 1;
        c++;
      }
      x ^= v2[c];
      y ^= v3[c];
    }
    return pts;
  }

  /**
   * Compute L2 Star Discrepancy (Warnock's formula) for 2D points in [0, 1)^2.
   */
  function computeStarDiscrepancyL2(pts) {
    const N = pts.length;
    if (N === 0) return 0;
    let sum1 = 0;
    let sum2 = 0;
    for (let i = 0; i < N; i++) {
      const xi = pts[i].x;
      const yi = pts[i].y;
      sum1 += (1 - xi * xi) * (1 - yi * yi);
      for (let j = 0; j < N; j++) {
        sum2 += (1 - Math.max(xi, pts[j].x)) * (1 - Math.max(yi, pts[j].y));
      }
    }
    const val = (1 / 9) - (1 / (2 * N)) * sum1 + (1 / (N * N)) * sum2;
    return Math.sqrt(Math.max(0, val));
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('SobolDiscrepancyLab: container not found');

    el.classList.add('av-sobol-lab');
    el.innerHTML = `
      <div class="av-sobol-toolbar">
        <button type="button" data-mode="sobol" class="av-sobol-btn">Sobol</button>
        <button type="button" data-mode="halton" class="av-sobol-btn">Halton</button>
        <button type="button" data-mode="prng" class="av-sobol-btn">Uniform PRNG</button>
        <span class="av-sobol-status">L2* Discrepancy: 0.0000</span>
      </div>
      <canvas class="av-sobol-canvas" width="420" height="420"></canvas>
    `;

    const canvas = el.querySelector('.av-sobol-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-sobol-status');
    const count = options.count || 128;

    function render(mode = 'sobol') {
      let pts;
      if (mode === 'halton') pts = generateHalton2D(count);
      else if (mode === 'prng') pts = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random() }));
      else pts = generateSobol2D(count);

      const disc = computeStarDiscrepancyL2(pts);
      statusEl.textContent = `Sampler: ${mode.toUpperCase()} | N=${count} | L2*: ${disc.toFixed(4)}`;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = mode === 'sobol' ? '#38bdf8' : mode === 'halton' ? '#34d399' : '#f59e0b';
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x * canvas.width, p.y * canvas.height, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (btn) render(btn.dataset.mode);
    });

    render('sobol');
    return { render };
  }

  return { vanDerCorput, generateHalton2D, generateSobol2D, computeStarDiscrepancyL2, mount };
});
