/* ============================================================================
 * ArcadeVerse — Cytomic TPT Zero-Delay-Feedback State-Variable Filter (SVF)
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ZdfSvfFilter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class CytomicSVF {
    constructor(sampleRate = 48000, cutoffHz = 1200, q = 0.707) {
      this.sr = sampleRate;
      this.ic1eq = 0;
      this.ic2eq = 0;
      this.setParams(cutoffHz, q);
    }

    setParams(cutoffHz, q) {
      const fc = Math.max(10, Math.min(this.sr * 0.49, cutoffHz));
      const res = Math.max(0.5, Math.min(25, q));
      this.g = Math.tan((Math.PI * fc) / this.sr);
      this.k = 1 / res;
      this.a1 = 1 / (1 + this.g * (this.g + this.k));
      this.a2 = this.g * this.a1;
      this.a3 = this.g * this.a2;
    }

    processSample(v0) {
      const v3 = v0 - this.ic2eq;
      const v1 = this.a1 * this.ic1eq + this.a2 * v3;
      const v2 = this.ic2eq + this.a2 * this.ic1eq + this.a3 * v3;
      this.ic1eq = 2 * v1 - this.ic1eq;
      this.ic2eq = 2 * v2 - this.ic2eq;
      return {
        lp: v2,
        bp: v1,
        hp: v0 - this.k * v1 - v2,
        notch: v0 - this.k * v1
      };
    }

    reset() {
      this.ic1eq = 0;
      this.ic2eq = 0;
    }
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ZdfSvfFilter: container not found');

    el.classList.add('av-svf-lab');
    el.innerHTML = `
      <div class="av-svf-toolbar">
        <label class="av-svf-label">Cutoff Hz:
          <input type="range" min="80" max="12000" step="20" value="1400" data-param="fc" />
        </label>
        <label class="av-svf-label">Resonance Q:
          <input type="range" min="0.5" max="12.0" step="0.25" value="2.5" data-param="q" />
        </label>
        <span class="av-svf-status">TPT ZDF SVF</span>
      </div>
      <canvas class="av-svf-canvas" width="640" height="300"></canvas>
    `;

    const canvas = el.querySelector('.av-svf-canvas');
    const ctx = canvas.getContext('2d');
    const fcInput = el.querySelector('[data-param="fc"]');
    const qInput = el.querySelector('[data-param="q"]');
    const statusEl = el.querySelector('.av-svf-status');

    function render() {
      const fc = parseFloat(fcInput.value);
      const q = parseFloat(qInput.value);
      statusEl.textContent = `Cutoff: ${fc} Hz | Q: ${q.toFixed(2)}`;

      const svf = new CytomicSVF(48000, fc, q);
      const N = 240;
      const out = [];
      for (let i = 0; i < N; i++) {
        const inp = i === 0 ? 1.0 : 0.0;
        out.push(svf.processSample(inp).lp);
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      out.forEach((v, i) => {
        const x = (i / (N - 1)) * canvas.width;
        const y = canvas.height / 2 - v * (canvas.height * 2.2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    fcInput.addEventListener('input', render);
    qInput.addEventListener('input', render);
    render();
    return { render };
  }

  return { CytomicSVF, mount };
});
