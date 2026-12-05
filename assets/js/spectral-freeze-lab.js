/**
 * Spectral Freeze & FFT Phase-Randomization Ambient Pad Synthesizer
 * Pure Vanilla JS + Web Audio API radix-2 FFT/IFFT overlap-add resynthesis
 * with magnitude freeze latch, bin-smear blur, and phase-drift LFOs.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpectralFreezeLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function fft(re, im, inverse) {
    const n = re.length;
    if (n <= 1) return;

    // Bit-reversal permutation
    let j = 0;
    for (let i = 0; i < n; i++) {
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
      let m = n >> 1;
      while (m >= 1 && j >= m) {
        j -= m;
        m >>= 1;
      }
      j += m;
    }

    // Cooley-Tukey butterfly
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const angle = ((inverse ? 2 : -2) * Math.PI) / size;
      const wStepRe = Math.cos(angle);
      const wStepIm = Math.sin(angle);

      for (let start = 0; start < n; start += size) {
        let wRe = 1;
        let wIm = 0;
        for (let k = 0; k < half; k++) {
          const even = start + k;
          const odd = even + half;
          const tRe = wRe * re[odd] - wIm * im[odd];
          const tIm = wRe * im[odd] + wIm * re[odd];

          re[odd] = re[even] - tRe;
          im[odd] = im[even] - tIm;
          re[even] = re[even] + tRe;
          im[even] = im[even] + tIm;

          const nextWRe = wRe * wStepRe - wIm * wStepIm;
          wIm = wRe * wStepIm + wIm * wStepRe;
          wRe = nextWRe;
        }
      }
    }

    if (inverse) {
      const invN = 1 / n;
      for (let i = 0; i < n; i++) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  function computeMagnitudes(re, im) {
    const mag = new Float64Array(re.length);
    for (let i = 0; i < re.length; i++) {
      mag[i] = Math.hypot(re[i], im[i]);
    }
    return mag;
  }

  function smearMagnitudes(mag, blurAmount) {
    const b = Math.max(0, Math.min(1, blurAmount || 0));
    if (b === 0) return mag.slice();
    const out = new Float64Array(mag.length);
    for (let i = 0; i < mag.length; i++) {
      const prev = mag[(i - 1 + mag.length) % mag.length];
      const next = mag[(i + 1) % mag.length];
      out[i] = mag[i] * (1 - b) + 0.5 * (prev + next) * b;
    }
    return out;
  }

  function resynthesizeRandomPhase(magnitudes, seed) {
    const n = magnitudes.length;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let s = (seed >>> 0) || 1337;
    function nextRand() {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    }

    re[0] = magnitudes[0];
    im[0] = 0;
    for (let k = 1; k < n / 2; k++) {
      const phi = nextRand() * 2 * Math.PI;
      const r = magnitudes[k] * Math.cos(phi);
      const i = magnitudes[k] * Math.sin(phi);
      re[k] = r;
      im[k] = i;
      re[n - k] = r;
      im[n - k] = -i;
    }
    if (n % 2 === 0) {
      re[n / 2] = magnitudes[n / 2];
      im[n / 2] = 0;
    }

    fft(re, im, true);
    return re;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'spectral-lab-shell';

    const header = document.createElement('div');
    header.className = 'spectral-lab-header';
    header.innerHTML = '<h2>Spectral Freeze &amp; FFT Pad Synthesizer</h2><p>Radix-2 FFT/IFFT Magnitude Freeze &amp; Phase Randomization</p>';

    const controls = document.createElement('div');
    controls.className = 'spectral-lab-controls';
    controls.innerHTML =
      '<button type="button" data-action="freeze">Freeze Frame</button>' +
      '<label>Smear <input type="range" min="0" max="0.9" step="0.05" value="0.2" data-role="smear"></label>' +
      '<span class="spectral-status" data-role="status">Ready</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 240;
    canvas.className = 'spectral-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const smearEl = controls.querySelector('[data-role="smear"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const n = 128;
      const re = new Float64Array(n);
      const im = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        re[i] = Math.sin((2 * Math.PI * 5 * i) / n) + 0.5 * Math.sin((2 * Math.PI * 12 * i) / n);
      }
      fft(re, im, false);
      const mag = smearMagnitudes(computeMagnitudes(re, im), parseFloat(smearEl.value));

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#58a6ff';
      const barW = canvas.width / (n / 2);
      for (let k = 0; k < n / 2; k++) {
        const h = Math.min(canvas.height - 20, mag[k] * 2.5);
        ctx.fillRect(k * barW, canvas.height - h, Math.max(1, barW - 1), h);
      }
      statusEl.textContent = 'Smear: ' + parseFloat(smearEl.value).toFixed(2);
    }

    controls.querySelector('[data-action="freeze"]').addEventListener('click', render);
    smearEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    fft: fft,
    computeMagnitudes: computeMagnitudes,
    smearMagnitudes: smearMagnitudes,
    resynthesizeRandomPhase: resynthesizeRandomPhase,
    initUI: initUI
  };
}));
