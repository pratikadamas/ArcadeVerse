/**
 * Dynamic Transient-Shaper Attack/Sustain Envelope Splitter DSP Lab (#2386)
 * Pure Vanilla JS + Web Audio API / Float32Array DSP, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TransientShaperLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function envelopeFollower(samples, sampleRate, attackMs, releaseMs) {
    const n = samples.length;
    const env = new Float32Array(n);
    const aCoeff = Math.exp(-1 / Math.max(1, (attackMs / 1000) * sampleRate));
    const rCoeff = Math.exp(-1 / Math.max(1, (releaseMs / 1000) * sampleRate));
    let y = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.abs(samples[i]);
      const c = x > y ? aCoeff : rCoeff;
      y = c * y + (1 - c) * x;
      env[i] = y;
    }
    return env;
  }

  function processTransientShaper(samples, opts = {}) {
    const sampleRate = opts.sampleRate || 44100;
    const attackGainDb = opts.attackGainDb ?? 0;
    const sustainGainDb = opts.sustainGainDb ?? 0;
    const sensitivity = opts.sensitivity ?? 1.0;

    const fastEnv = envelopeFollower(samples, sampleRate, 1.5, 25);
    const slowEnv = envelopeFollower(samples, sampleRate, 35, 180);

    const out = new Float32Array(samples.length);
    const transientMask = new Float32Array(samples.length);
    const atkLin = Math.pow(10, attackGainDb / 20);
    const susLin = Math.pow(10, sustainGainDb / 20);

    for (let i = 0; i < samples.length; i++) {
      const diff = Math.max(0, fastEnv[i] - slowEnv[i]);
      const tRatio = Math.min(1, (diff * sensitivity * 12) / (slowEnv[i] + 1e-4));
      transientMask[i] = tRatio;
      const gain = tRatio * atkLin + (1 - tRatio) * susLin;
      out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
    }

    return { output: out, fastEnv, slowEnv, transientMask };
  }

  function generateTestDrumHit(sampleRate = 44100, durationSec = 0.25) {
    const n = Math.floor(sampleRate * durationSec);
    const buf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const attackEnv = Math.exp(-t * 140);
      const bodyEnv = Math.exp(-t * 12);
      const click = Math.sin(2 * Math.PI * 1800 * t) * attackEnv * 0.7;
      const body = Math.sin(2 * Math.PI * 110 * t) * bodyEnv * 0.5;
      buf[i] = Math.max(-1, Math.min(1, click + body));
    }
    return buf;
  }

  function mountTransientShaperLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="ts-lab">
        <div class="ts-header">
          <h2>Transient Shaper DSP Lab</h2>
          <button type="button" class="ts-btn" data-action="render">Process Drum Hit</button>
        </div>
        <div class="ts-controls">
          <label>Attack (dB) <input type="range" min="-12" max="12" step="0.5" value="6" data-param="attack"></label>
          <label>Sustain (dB) <input type="range" min="-12" max="12" step="0.5" value="-4" data-param="sustain"></label>
          <label>Sensitivity <input type="range" min="0.2" max="3" step="0.1" value="1.2" data-param="sens"></label>
        </div>
        <canvas class="ts-canvas" width="760" height="240"></canvas>
      </div>
    `;
    const canvas = container.querySelector('.ts-canvas');
    const ctx = canvas.getContext('2d');
    const atkInput = container.querySelector('[data-param="attack"]');
    const susInput = container.querySelector('[data-param="sustain"]');
    const sensInput = container.querySelector('[data-param="sens"]');
    const dry = generateTestDrumHit();

    function render() {
      const res = processTransientShaper(dry, {
        attackGainDb: parseFloat(atkInput.value),
        sustainGainDb: parseFloat(susInput.value),
        sensitivity: parseFloat(sensInput.value),
      });
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const mid = canvas.height / 2;
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      for (let x = 0; x < canvas.width; x++) {
        const idx = Math.floor((x / canvas.width) * res.output.length);
        const y = mid - res.output[idx] * (mid * 0.85);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    container.querySelector('[data-action="render"]').addEventListener('click', render);
    atkInput.addEventListener('input', render);
    susInput.addEventListener('input', render);
    sensInput.addEventListener('input', render);
    render();
    return { render };
  }

  return { envelopeFollower, processTransientShaper, generateTestDrumHit, mountTransientShaperLab };
}));
