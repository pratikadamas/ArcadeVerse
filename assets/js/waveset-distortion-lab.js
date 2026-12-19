(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWavesetDistortionLab = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function findZeroCrossings(samples) {
    const crossings = [];
    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1];
      const curr = samples[i];
      if ((prev < 0 && curr >= 0) || (prev >= 0 && curr < 0)) {
        const denom = curr - prev;
        const frac = Math.abs(denom) > 1e-12 ? -prev / denom : 0;
        crossings.push({ index: i - 1 + frac, polarity: curr >= 0 ? 1 : -1 });
      }
    }
    return crossings;
  }

  function segmentWavesets(samples) {
    const crossings = findZeroCrossings(samples);
    const wavesets = [];
    for (let i = 0; i + 2 < crossings.length; i += 2) {
      const start = Math.floor(crossings[i].index);
      const end = Math.ceil(crossings[i + 2].index);
      if (end > start) {
        wavesets.push(samples.slice(start, end));
      }
    }
    return wavesets;
  }

  function transformWavesets(wavesets, options) {
    const opts = options || {};
    const repeat = Math.max(1, Math.floor(opts.repeat || 1));
    const omitEvery = Math.max(0, Math.floor(opts.omitEvery || 0));
    const invertAlternate = Boolean(opts.invertAlternate);
    const out = [];

    wavesets.forEach((ws, idx) => {
      if (omitEvery > 0 && (idx + 1) % omitEvery === 0) return;
      for (let r = 0; r < repeat; r++) {
        const sign = invertAlternate && (r % 2 === 1) ? -1 : 1;
        for (let k = 0; k < ws.length; k++) {
          out.push(Math.max(-1, Math.min(1, ws[k] * sign)));
        }
      }
    });
    return new Float32Array(out);
  }

  function computeEnergy(samples) {
    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    return sum;
  }

  function mount(container) {
    if (!container) return null;
    container.innerHTML = `
      <div class="ws-shell">
        <div class="ws-head">
          <h3>Waveset Distortion &amp; Zero-Crossing Lab</h3>
          <span class="ws-badge">Time-Domain Granulator</span>
        </div>
        <canvas class="ws-canvas" width="720" height="260"></canvas>
        <div class="ws-controls">
          <label>Repeat: <input type="range" class="ws-repeat" min="1" max="4" step="1" value="2"></label>
          <label>Omit Every: <input type="range" class="ws-omit" min="0" max="5" step="1" value="0"></label>
          <label><input type="checkbox" class="ws-invert"> Invert Alternate</label>
        </div>
      </div>
    `;
    const canvas = container.querySelector('.ws-canvas');
    const ctx = canvas.getContext('2d');
    const repIn = container.querySelector('.ws-repeat');
    const omitIn = container.querySelector('.ws-omit');
    const invIn = container.querySelector('.ws-invert');

    const src = new Float32Array(512);
    for (let i = 0; i < src.length; i++) {
      src[i] = 0.7 * Math.sin((2 * Math.PI * i) / 48) + 0.25 * Math.sin((2 * Math.PI * i) / 19);
    }

    function render() {
      const sets = segmentWavesets(src);
      const out = transformWavesets(sets, {
        repeat: parseInt(repIn.value, 10),
        omitEvery: parseInt(omitIn.value, 10),
        invertAlternate: invIn.checked
      });
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const len = Math.min(out.length, W);
      for (let i = 0; i < len; i++) {
        const x = (i / Math.max(1, len - 1)) * W;
        const y = H / 2 - out[i] * (H * 0.42);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    [repIn, omitIn, invIn].forEach((el) => el.addEventListener('input', render));
    render();
    return { render };
  }

  return {
    findZeroCrossings,
    segmentWavesets,
    transformWavesets,
    computeEnergy,
    mount
  };
}));
