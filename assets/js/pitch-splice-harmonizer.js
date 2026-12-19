(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePitchSpliceHarmonizer = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function semitonesToRatio(semitones) {
    return Math.pow(2, semitones / 12);
  }

  function hermiteInterpolate(buf, pos) {
    const N = buf.length;
    const wrapped = ((pos % N) + N) % N;
    const i1 = Math.floor(wrapped);
    const t = wrapped - i1;
    const i0 = (i1 - 1 + N) % N;
    const i2 = (i1 + 1) % N;
    const i3 = (i1 + 2) % N;

    const y0 = buf[i0], y1 = buf[i1], y2 = buf[i2], y3 = buf[i3];
    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * t + c2) * t + c1) * t + c0;
  }

  function crossfadeGains(phase) {
    const p = ((phase % 1) + 1) % 1;
    const gA = 0.5 * (1 - Math.cos(2 * Math.PI * p));
    const gB = 1 - gA;
    return { gA, gB };
  }

  function processPitchShift(input, semitones, windowSize) {
    const win = Math.max(64, Math.floor(windowSize || 512));
    const buf = new Float32Array(win * 2);
    const out = new Float32Array(input.length);
    const ratio = semitonesToRatio(semitones);
    const sweep = 1 - ratio;
    let writeIdx = 0;
    let phase = 0;

    for (let i = 0; i < input.length; i++) {
      buf[writeIdx] = input[i];
      phase = (phase + sweep / win) % 1;
      if (phase < 0) phase += 1;

      const dA = phase * win;
      const dB = ((phase + 0.5) % 1) * win;
      const sA = hermiteInterpolate(buf, writeIdx - dA);
      const sB = hermiteInterpolate(buf, writeIdx - dB);
      const { gA, gB } = crossfadeGains(phase);
      out[i] = Math.max(-1, Math.min(1, sA * gA + sB * gB));
      writeIdx = (writeIdx + 1) % buf.length;
    }
    return out;
  }

  function mount(container) {
    if (!container) return null;
    container.innerHTML = `
      <div class="psh-shell">
        <div class="psh-head">
          <h3>Pitch-Shifting Harmonizer &amp; Dual-Tap Splice Lab</h3>
          <span class="psh-badge">Cubic Hermite</span>
        </div>
        <canvas class="psh-canvas" width="720" height="260"></canvas>
        <div class="psh-controls">
          <label>Semitones: <input type="range" class="psh-semi" min="-12" max="12" step="1" value="7"></label>
          <label>Window: <input type="range" class="psh-win" min="128" max="1024" step="64" value="512"></label>
        </div>
      </div>
    `;
    const canvas = container.querySelector('.psh-canvas');
    const ctx = canvas.getContext('2d');
    const semiIn = container.querySelector('.psh-semi');
    const winIn = container.querySelector('.psh-win');

    const src = new Float32Array(512);
    for (let i = 0; i < src.length; i++) src[i] = 0.75 * Math.sin((2 * Math.PI * i) / 36);

    function render() {
      const out = processPitchShift(src, parseInt(semiIn.value, 10), parseInt(winIn.value, 10));
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < out.length; i++) {
        const x = (i / (out.length - 1)) * W;
        const y = H / 2 - out[i] * (H * 0.42);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    [semiIn, winIn].forEach((el) => el.addEventListener('input', render));
    render();
    return { render };
  }

  return {
    semitonesToRatio,
    hermiteInterpolate,
    crossfadeGains,
    processPitchShift,
    mount
  };
}));
