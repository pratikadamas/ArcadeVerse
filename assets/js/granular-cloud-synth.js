/**
 * Granular Cloud-Freeze & Time-Stretch Grain-Density Synthesizer (#2352)
 * Pure Vanilla JS + Hann-windowed overlap-add granular DSP, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GranularCloudSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function hannWindow(n, length) {
    if (length <= 1) return 1;
    return 0.5 * (1 - Math.cos((2 * Math.PI * n) / (length - 1)));
  }

  function synthesizeGranularCloud(source, opts = {}) {
    const sampleRate = opts.sampleRate || 44100;
    const grainMs = opts.grainMs || 45;
    const densityHz = opts.densityHz || 35;
    const position = Math.max(0, Math.min(1, opts.position ?? 0.5));
    const spread = opts.spread ?? 0.08;
    const pitchRatio = opts.pitchRatio ?? 1.0;
    const outDurationSec = opts.outDurationSec || 0.5;
    const freeze = Boolean(opts.freeze);

    const outLen = Math.floor(sampleRate * outDurationSec);
    const out = new Float32Array(outLen);
    const grainSamples = Math.max(32, Math.floor((grainMs / 1000) * sampleRate));
    const hopOut = Math.max(16, Math.floor(sampleRate / densityHz));

    let seed = opts.seed ?? 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let start = 0; start < outLen; start += hopOut) {
      const basePos = freeze ? position : (start / outLen) * (1 - spread) + position * spread;
      const jitter = (rand() - 0.5) * spread;
      const srcCenter = Math.floor(Math.max(0, Math.min(1, basePos + jitter)) * Math.max(1, source.length - grainSamples));

      for (let i = 0; i < grainSamples && start + i < outLen; i++) {
        const srcIdx = Math.floor(srcCenter + i * pitchRatio);
        if (srcIdx >= 0 && srcIdx < source.length) {
          out[start + i] += source[srcIdx] * hannWindow(i, grainSamples) * 0.45;
        }
      }
    }
    return out;
  }

  function mountGranularCloudSynth(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="gc-synth">
        <h2>Granular Cloud-Freeze Synthesizer</h2>
        <canvas class="gc-canvas" width="720" height="200"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.gc-canvas');
    const ctx = canvas.getContext('2d');
    const src = new Float32Array(22050);
    for (let i = 0; i < src.length; i++) {
      src[i] = Math.sin((2 * Math.PI * 220 * i) / 44100) * 0.7;
    }
    const cloud = synthesizeGranularCloud(src, { freeze: true, position: 0.4, outDurationSec: 0.4 });
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    const mid = canvas.height / 2;
    for (let x = 0; x < canvas.width; x++) {
      const idx = Math.floor((x / canvas.width) * cloud.length);
      const y = mid - cloud[idx] * (mid * 0.8);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return { cloud };
  }

  return { hannWindow, synthesizeGranularCloud, mountGranularCloudSynth };
}));
