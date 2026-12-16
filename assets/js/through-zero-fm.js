/* ============================================================================
 * ArcadeVerse — Band-Limited FM Through-Zero Phase Modulation & Bessel Explorer
 * Pure Vanilla JS/2D Canvas/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ThroughZeroFM = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Compute Bessel function of the first kind J_n(beta) via series expansion.
   */
  function besselJ(n, beta, terms = 18) {
    const absN = Math.abs(n);
    let sum = 0;
    let factK = 1;
    let factNK = 1;
    for (let i = 1; i <= absN; i++) factNK *= i;

    for (let k = 0; k < terms; k++) {
      if (k > 0) {
        factK *= k;
        factNK *= (k + absN);
      }
      const sign = k % 2 === 0 ? 1 : -1;
      sum += (sign * Math.pow(beta * 0.5, 2 * k + absN)) / (factK * factNK);
    }
    return n < 0 && absN % 2 === 1 ? -sum : sum;
  }

  /**
   * Through-Zero FM sample generator:
   * Instantaneous frequency f_inst = fc + beta * fm * cos(2*pi*fm*t)
   * Phase = 2*pi*fc*t + beta * sin(2*pi*fm*t), smoothly reversing phase when f_inst < 0.
   */
  function generateTZFM(fc, fm, beta, sampleRate = 48000, samples = 256) {
    const out = new Float64Array(samples);
    for (let i = 0; i < samples; i++) {
      const t = i / sampleRate;
      const phase = 2 * Math.PI * fc * t + beta * Math.sin(2 * Math.PI * fm * t);
      out[i] = Math.sin(phase);
    }
    return out;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('ThroughZeroFM: container not found');

    el.classList.add('av-tzfm-lab');
    el.innerHTML = `
      <div class="av-tzfm-toolbar">
        <label class="av-tzfm-label">Modulation Index beta:
          <input type="range" min="0" max="8" step="0.2" value="2.4" data-param="beta" />
        </label>
        <span class="av-tzfm-status">J0(2.4): 0.00</span>
      </div>
      <canvas class="av-tzfm-canvas" width="640" height="300"></canvas>
    `;

    const canvas = el.querySelector('.av-tzfm-canvas');
    const ctx = canvas.getContext('2d');
    const betaInput = el.querySelector('[data-param="beta"]');
    const statusEl = el.querySelector('.av-tzfm-status');

    function render() {
      const beta = parseFloat(betaInput.value);
      const j0 = besselJ(0, beta);
      statusEl.textContent = `beta: ${beta.toFixed(1)} | Carrier J0(beta): ${j0.toFixed(3)}`;

      const wave = generateTZFM(440, 220, beta, 48000, 240);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Waveform
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      wave.forEach((v, i) => {
        const x = (i / (wave.length - 1)) * canvas.width;
        const y = canvas.height / 2 - v * (canvas.height * 0.36);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    betaInput.addEventListener('input', render);
    render();
    return { render };
  }

  return { besselJ, generateTZFM, mount };
});
