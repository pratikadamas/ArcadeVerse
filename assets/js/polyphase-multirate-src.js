/* ============================================================================
 * ArcadeVerse — Polyphase Multirate Halfband FIR Decimator & Noble-Identity SRC
 * Pure Vanilla JS/Web Audio/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PolyphaseMultirateSrc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  /**
   * Design a symmetric windowed-sinc halfband FIR filter of odd length N = 4*k - 1.
   * Even-indexed coefficients away from center tap are strictly 0.
   */
  function designHalfbandFIR(halfOrder = 4) {
    const M = halfOrder * 2;
    const len = 2 * M + 1;
    const h = new Float64Array(len);
    for (let n = -M; n <= M; n++) {
      const idx = n + M;
      if (n === 0) {
        h[idx] = 0.5;
      } else if (n % 2 === 0) {
        h[idx] = 0.0;
      } else {
        const sinc = Math.sin(Math.PI * 0.5 * n) / (Math.PI * n);
        const win = 0.54 + 0.46 * Math.cos((Math.PI * n) / M);
        h[idx] = sinc * win;
      }
    }
    return h;
  }

  /**
   * Naive filter-then-downsample by integer factor M.
   */
  function naiveDecimate(signal, coeffs, M) {
    const out = [];
    for (let n = 0; n < signal.length; n += M) {
      let acc = 0;
      for (let k = 0; k < coeffs.length; k++) {
        if (n - k >= 0) acc += coeffs[k] * signal[n - k];
      }
      out.push(acc);
    }
    return out;
  }

  /**
   * Polyphase Noble-Identity decimator by integer factor M.
   * Mathematically identical to naiveDecimate(signal, coeffs, M) with zero wasted MACs.
   */
  function polyphaseDecimate(signal, coeffs, M) {
    const branches = Array.from({ length: M }, () => []);
    for (let k = 0; k < coeffs.length; k++) {
      branches[k % M].push({ tap: Math.floor(k / M), c: coeffs[k] });
    }

    const outLen = Math.ceil(signal.length / M);
    const out = new Array(outLen).fill(0);
    for (let m = 0; m < outLen; m++) {
      let acc = 0;
      const baseN = m * M;
      for (let p = 0; p < M; p++) {
        for (const item of branches[p]) {
          const idx = baseN - p - item.tap * M;
          if (idx >= 0) acc += item.c * signal[idx];
        }
      }
      out[m] = acc;
    }
    return out;
  }

  function mount(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('PolyphaseMultirateSrc: container not found');

    el.classList.add('av-polyphase-lab');
    el.innerHTML = `
      <div class="av-polyphase-toolbar">
        <button type="button" data-mode="polyphase" class="av-polyphase-btn">Polyphase Anti-Alias</button>
        <button type="button" data-mode="direct" class="av-polyphase-btn">Direct Downsample</button>
        <span class="av-polyphase-status">M=4 Polyphase Halfband Decimator</span>
      </div>
      <canvas class="av-polyphase-canvas" width="640" height="320"></canvas>
    `;

    const canvas = el.querySelector('.av-polyphase-canvas');
    const ctx = canvas.getContext('2d');
    const statusEl = el.querySelector('.av-polyphase-status');
    const coeffs = designHalfbandFIR(6);

    function render(mode = 'polyphase') {
      const N = 256;
      const chirp = Array.from({ length: N }, (_, n) => Math.sin(0.02 * n * n));
      const out = mode === 'polyphase'
        ? polyphaseDecimate(chirp, coeffs, 4)
        : chirp.filter((_, i) => i % 4 === 0);

      statusEl.textContent = `Mode: ${mode === 'polyphase' ? 'Polyphase FIR (Anti-Aliased)' : 'Direct Downsample (Aliased)'} | Out Samples: ${out.length}`;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = mode === 'polyphase' ? '#34d399' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      out.forEach((v, i) => {
        const x = (i / Math.max(1, out.length - 1)) * canvas.width;
        const y = canvas.height / 2 - v * (canvas.height * 0.38);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (btn) render(btn.dataset.mode);
    });

    render('polyphase');
    return { render };
  }

  return { designHalfbandFIR, naiveDecimate, polyphaseDecimate, mount };
});
