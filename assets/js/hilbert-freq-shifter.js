/**
 * Hilbert-Transform Single-Sideband (SSB) Frequency Shifter Lab
 * Pure Vanilla JS + Web Audio API 90-degree quadrature phase-splitter,
 * upper/lower sideband (f + df / f - df) mixer, and spectrum plot.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HilbertFreqShifter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Computes analytic signal (I, Q) via windowed FIR Hilbert transformer.
   * For a real input x[n], Q[n] is 90-degree phase-shifted relative to I[n].
   */
  function hilbertTransformFIR(signal, halfOrder) {
    const N = signal.length;
    const M = halfOrder || 31;
    const I = new Float64Array(N);
    const Q = new Float64Array(N);

    for (let n = 0; n < N; n++) {
      I[n] = signal[n];
      let sum = 0;
      for (let k = -M; k <= M; k++) {
        if (k === 0 || (k & 1) === 0) continue;
        const idx = n - k;
        if (idx >= 0 && idx < N) {
          const win = 0.54 - 0.46 * Math.cos((2 * Math.PI * (k + M)) / (2 * M));
          const h = (2 / (Math.PI * k)) * win;
          sum += signal[idx] * h;
        }
      }
      Q[n] = sum;
    }
    return { I: I, Q: Q };
  }

  /**
   * Single-sideband frequency shift by df Hz.
   * Upper sideband (f + df): I*cos(wt) - Q*sin(wt)
   * Lower sideband (f - df): I*cos(wt) + Q*sin(wt)
   */
  function shiftFrequencySSB(signal, sampleRate, shiftHz, sideband) {
    const analytic = hilbertTransformFIR(signal, 31);
    const N = signal.length;
    const out = new Float64Array(N);
    const sign = sideband === 'lower' ? 1 : -1;
    const omega = (2 * Math.PI * shiftHz) / sampleRate;

    for (let n = 0; n < N; n++) {
      const c = Math.cos(omega * n);
      const s = Math.sin(omega * n);
      out[n] = analytic.I[n] * c + sign * analytic.Q[n] * s;
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'hilbert-lab-shell';

    const header = document.createElement('div');
    header.className = 'hilbert-lab-header';
    header.innerHTML = '<h2>Hilbert SSB Frequency Shifter Lab</h2><p>90-Degree Quadrature Phase-Splitter &amp; Upper/Lower Sideband Mixer</p>';

    const controls = document.createElement('div');
    controls.className = 'hilbert-lab-controls';
    controls.innerHTML =
      '<label>Shift (Hz) <input type="range" min="-200" max="200" step="5" value="55" data-role="shift"></label>' +
      '<select data-role="sb"><option value="upper">Upper (f + df)</option><option value="lower">Lower (f - df)</option></select>' +
      '<span class="hilbert-status" data-role="status">+55 Hz</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 220;
    canvas.className = 'hilbert-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const shiftEl = controls.querySelector('[data-role="shift"]');
    const sbEl = controls.querySelector('[data-role="sb"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const df = parseFloat(shiftEl.value);
      statusEl.textContent = (df >= 0 ? '+' : '') + df + ' Hz (' + sbEl.value + ')';
      const sr = 8000;
      const sig = new Float64Array(512);
      for (let i = 0; i < sig.length; i++) {
        sig[i] = Math.sin((2 * Math.PI * 220 * i) / sr);
      }
      const out = shiftFrequencySSB(sig, sr, df, sbEl.value);

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 128; i < 384; i++) {
        const x = ((i - 128) / 256) * canvas.width;
        const y = canvas.height * 0.5 - out[i] * 70;
        if (i === 128) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    shiftEl.addEventListener('input', render);
    sbEl.addEventListener('change', render);
    render();
    return { render: render };
  }

  return {
    hilbertTransformFIR: hilbertTransformFIR,
    shiftFrequencySSB: shiftFrequencySSB,
    initUI: initUI
  };
}));
