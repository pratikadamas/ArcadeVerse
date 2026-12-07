/**
 * Dynamic 4-Band Linkwitz-Riley Crossover & Phase-Alignment Studio (#2353)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LinkwitzRileyCrossover = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function butterworth2Coeff(type, fc, sampleRate) {
    const w0 = (2 * Math.PI * fc) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const alpha = sinW0 / Math.SQRT2;
    const a0 = 1 + alpha;
    let b0, b1, b2;
    if (type === 'lp') {
      b0 = (1 - cosW0) / 2;
      b1 = 1 - cosW0;
      b2 = (1 - cosW0) / 2;
    } else {
      b0 = (1 + cosW0) / 2;
      b1 = -(1 + cosW0);
      b2 = (1 + cosW0) / 2;
    }
    return {
      b0: b0 / a0,
      b1: b1 / a0,
      b2: b2 / a0,
      a1: (-2 * cosW0) / a0,
      a2: (1 - alpha) / a0,
    };
  }

  function runBiquad(samples, c) {
    const out = new Float32Array(samples.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < samples.length; i++) {
      const x0 = samples[i];
      const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      out[i] = y0;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
    }
    return out;
  }

  function lr4Split(samples, fc, sampleRate = 44100) {
    const lpC = butterworth2Coeff('lp', fc, sampleRate);
    const hpC = butterworth2Coeff('hp', fc, sampleRate);
    const low = runBiquad(runBiquad(samples, lpC), lpC);
    const high = runBiquad(runBiquad(samples, hpC), hpC);
    return { low, high };
  }

  function split4Band(samples, crossovers = [120, 1200, 5500], sampleRate = 44100) {
    const [f1, f2, f3] = crossovers;
    const s1 = lr4Split(samples, f1, sampleRate);
    const s2 = lr4Split(s1.high, f2, sampleRate);
    const s3 = lr4Split(s2.high, f3, sampleRate);
    return {
      sub: s1.low,
      lowMid: s2.low,
      highMid: s3.low,
      air: s3.high,
    };
  }

  function mountLinkwitzRileyStudio(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="lr-studio">
        <h2>4-Band Linkwitz-Riley (LR4) Crossover Studio</h2>
        <div class="lr-bands">
          <span>Sub: &lt; 120 Hz</span>
          <span>Low-Mid: 120 - 1.2 kHz</span>
          <span>High-Mid: 1.2 - 5.5 kHz</span>
          <span>Air: &gt; 5.5 kHz</span>
        </div>
      </div>
    `;
    return { split4Band };
  }

  return { lr4Split, split4Band, mountLinkwitzRileyStudio };
}));
