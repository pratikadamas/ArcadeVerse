/**
 * Algorithmic Velvet-Noise Sparse Convolution Reverb Generator (#2388)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VelvetNoiseReverb = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateVelvetNoiseIR(opts = {}) {
    const sampleRate = opts.sampleRate || 44100;
    const durationSec = opts.durationSec || 1.2;
    const densityHz = opts.densityHz || 1500;
    const rt60Sec = opts.rt60Sec || 1.0;
    const seed = opts.seed ?? 42;

    const length = Math.floor(sampleRate * durationSec);
    const ir = new Float32Array(length);
    const rng = mulberry32(seed);
    const gridSize = sampleRate / densityHz;
    const numPulses = Math.floor(durationSec * densityHz);
    const tau = rt60Sec / Math.log(1000);
    const taps = [];

    for (let m = 0; m < numPulses; m++) {
      const k = Math.floor(m * gridSize + rng() * (gridSize - 1));
      if (k >= 0 && k < length) {
        const sign = rng() < 0.5 ? -1 : 1;
        const env = Math.exp(-(k / sampleRate) / tau);
        const amp = sign * env;
        ir[k] = amp;
        taps.push({ index: k, amp });
      }
    }
    return { ir, taps, length, sampleRate };
  }

  function convolveSparse(input, taps, outLength) {
    const n = outLength || input.length;
    const out = new Float32Array(n);
    for (let t = 0; t < taps.length; t++) {
      const { index, amp } = taps[t];
      for (let i = 0; i + index < n && i < input.length; i++) {
        out[i + index] += input[i] * amp;
      }
    }
    return out;
  }

  function mountVelvetNoiseReverb(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="vn-reverb">
        <div class="vn-head">
          <h2>Velvet-Noise Sparse Reverb</h2>
          <button type="button" class="vn-btn" data-action="gen">Generate IR</button>
        </div>
        <canvas class="vn-canvas" width="760" height="220"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.vn-canvas');
    const ctx = canvas.getContext('2d');
    function render() {
      const { ir } = generateVelvetNoiseIR({ durationSec: 0.8, densityHz: 1200, rt60Sec: 0.7 });
      ctx.fillStyle = '#0b101b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const mid = canvas.height / 2;
      ctx.strokeStyle = '#a78bfa';
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x++) {
        const idx = Math.floor((x / canvas.width) * ir.length);
        ctx.moveTo(x, mid);
        ctx.lineTo(x, mid - ir[idx] * (mid * 0.9));
      }
      ctx.stroke();
    }
    container.querySelector('[data-action="gen"]').addEventListener('click', render);
    render();
    return { render };
  }

  return { generateVelvetNoiseIR, convolveSparse, mountVelvetNoiseReverb };
}));
