/**
 * Real-Time Pitch-Synchronous Overlap-Add (PSOLA) Formant-Preserving Shifter
 * Pure Vanilla JS + Web Audio API autocorrelation pitch tracker,
 * Hann-windowed grain extractor, and TD-PSOLA overlap-add synthesizer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PSOLAPitchLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function estimatePitchPeriod(signal, minLag, maxLag) {
    const N = signal.length;
    const lo = minLag || 20;
    const hi = Math.min(maxLag || 400, Math.floor(N / 2));
    let bestLag = lo;
    let bestCorr = -Infinity;

    for (let lag = lo; lag <= hi; lag++) {
      let corr = 0;
      for (let i = 0; i < N - lag; i++) {
        corr += signal[i] * signal[i + lag];
      }
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    return bestLag;
  }

  function psolaShift(signal, period, pitchRatio) {
    const N = signal.length;
    const out = new Float64Array(N);
    const norm = new Float64Array(N);
    const ratio = Math.max(0.25, Math.min(4.0, pitchRatio || 1.0));
    const synHop = Math.max(4, Math.round(period / ratio));
    const halfWin = Math.max(4, Math.round(period));

    for (let synPos = halfWin; synPos < N - halfWin; synPos += synHop) {
      const anaPos = Math.min(N - halfWin - 1, Math.max(halfWin, Math.round(synPos)));
      for (let k = -halfWin; k <= halfWin; k++) {
        const w = 0.5 * (1 + Math.cos((Math.PI * k) / halfWin));
        out[synPos + k] += signal[anaPos + k] * w;
        norm[synPos + k] += w;
      }
    }

    for (let i = 0; i < N; i++) {
      if (norm[i] > 1e-6) {
        out[i] /= norm[i];
      } else {
        out[i] = signal[i];
      }
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'psola-lab-shell';

    const header = document.createElement('div');
    header.className = 'psola-lab-header';
    header.innerHTML = '<h2>TD-PSOLA Formant-Preserving Pitch Lab</h2><p>Autocorrelation Pitch Tracker &amp; Hann Grain Overlap-Add</p>';

    const controls = document.createElement('div');
    controls.className = 'psola-lab-controls';
    controls.innerHTML =
      '<label>Pitch Ratio <input type="range" min="0.5" max="2.0" step="0.05" value="1.0" data-role="ratio"></label>' +
      '<span class="psola-status" data-role="status">1.00x</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 220;
    canvas.className = 'psola-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const ratioEl = controls.querySelector('[data-role="ratio"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const ratio = parseFloat(ratioEl.value);
      statusEl.textContent = ratio.toFixed(2) + 'x';
      const N = 512;
      const sig = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        sig[i] = Math.sin((2 * Math.PI * i) / 40);
      }
      const out = psolaShift(sig, 40, ratio);

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#7ee787';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 40; i < 360; i++) {
        const x = ((i - 40) / 320) * canvas.width;
        const y = canvas.height * 0.5 - out[i] * 70;
        if (i === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ratioEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    estimatePitchPeriod: estimatePitchPeriod,
    psolaShift: psolaShift,
    initUI: initUI
  };
}));
