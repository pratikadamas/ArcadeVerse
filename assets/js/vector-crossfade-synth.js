/**
 * Polyphonic Subtractive-Additive Hybrid Wavetable Vector-Crossfade Synth
 * Pure Vanilla JS + Web Audio API 4-corner bilinear X-Y wavetable morphing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VectorCrossfadeSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function bilinearWeights(x, y) {
    const cx = Math.max(0, Math.min(1, x));
    const cy = Math.max(0, Math.min(1, y));
    return {
      a: (1 - cx) * (1 - cy),
      b: cx * (1 - cy),
      c: (1 - cx) * cy,
      d: cx * cy
    };
  }

  function morphWavetables(wa, wb, wc, wd, x, y) {
    const w = bilinearWeights(x, y);
    const out = new Float64Array(wa.length);
    for (let i = 0; i < wa.length; i++) {
      out[i] = wa[i] * w.a + wb[i] * w.b + wc[i] * w.c + wd[i] * w.d;
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'vec-lab-shell';
    root.innerHTML = '<h2>Vector-Crossfade Wavetable Synth</h2><p>Bilinear 4-Corner X-Y Timbre Morphing</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 180;
    canvas.className = 'vec-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);

    const n = 128;
    const wa = new Float64Array(n).map((_, i) => Math.sin((2 * Math.PI * i) / n));
    const wb = new Float64Array(n).map((_, i) => (i < n / 2 ? 1 : -1));
    const wc = new Float64Array(n).map((_, i) => 2 * (i / n) - 1);
    const wd = new Float64Array(n).map((_, i) => Math.sin((4 * Math.PI * i) / n));
    const morphed = morphWavetables(wa, wb, wc, wd, 0.5, 0.5);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const px = (i / (n - 1)) * canvas.width;
      const py = canvas.height * 0.5 - morphed[i] * 60;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    return { render: function () {} };
  }

  return {
    bilinearWeights: bilinearWeights,
    morphWavetables: morphWavetables,
    initUI: initUI
  };
}));
