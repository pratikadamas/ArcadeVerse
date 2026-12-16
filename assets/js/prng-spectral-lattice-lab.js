/* ============================================================================
 * ArcadeVerse — PRNG Spectral Lattice & Hyperplane Plane Tester
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PrngSpectralLatticeLab = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function createRandu(seed = 1) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = Math.imul(s, 65539) & 0x7fffffff;
      return s / 0x80000000;
    };
  }

  function createMulberry32(seed = 42) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createPcg32(seed = 42n, seq = 54n) {
    let state = 0n;
    const inc = (seq << 1n) | 1n;
    const mask64 = 0xffffffffffffffffn;
    const step = () => {
      const old = state;
      state = (old * 6364136223846793005n + inc) & mask64;
      const xorshifted = Number(((old >> 18n) ^ old) >> 27n) >>> 0;
      const rot = Number(old >> 59n);
      return ((xorshifted >>> rot) | (xorshifted << ((-rot) & 31))) >>> 0;
    };
    step();
    state = (state + seed) & mask64;
    step();
    return () => step() / 4294967296;
  }

  function chiSquaredUniform(samples, bins = 16) {
    const counts = new Int32Array(bins);
    for (const v of samples) {
      const b = Math.min(bins - 1, Math.max(0, Math.floor(v * bins)));
      counts[b]++;
    }
    const expected = samples.length / bins;
    let chi2 = 0;
    for (let i = 0; i < bins; i++) {
      const diff = counts[i] - expected;
      chi2 += (diff * diff) / expected;
    }
    return chi2;
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('PrngSpectralLatticeLab: container not found');

    el.classList.add('av-prng-lab');
    el.innerHTML = `
      <div class="av-prng-toolbar">
        <button type="button" data-gen="pcg32" class="av-prng-btn">PCG32</button>
        <button type="button" data-gen="mulberry" class="av-prng-btn">Mulberry32</button>
        <button type="button" data-gen="randu" class="av-prng-btn">RANDU (LCG)</button>
        <span class="av-prng-status">Chi2: 0.00</span>
      </div>
      <canvas class="av-prng-canvas" width="420" height="420"></canvas>
    `;

    const canvas = el.querySelector('.av-prng-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-prng-status');

    function render(mode = 'pcg32') {
      const rng = mode === 'randu' ? createRandu(1) : mode === 'mulberry' ? createMulberry32(42) : createPcg32(42n, 54n);
      const samples = Array.from({ length: 1200 }, () => rng());
      const chi2 = chiSquaredUniform(samples, 16);
      statusEl.textContent = `${mode.toUpperCase()} | Chi2(16 bins): ${chi2.toFixed(2)}`;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = mode === 'randu' ? '#f43f5e' : '#38bdf8';
      for (let i = 0; i < samples.length - 1; i++) {
        ctx.fillRect(samples[i] * canvas.width, samples[i + 1] * canvas.height, 2, 2);
      }
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-gen]');
      if (btn) render(btn.dataset.gen);
    });

    render('pcg32');
    return { render };
  }

  return { createRandu, createMulberry32, createPcg32, chiSquaredUniform, mount };
});
