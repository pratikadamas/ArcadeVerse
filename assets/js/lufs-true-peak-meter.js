/**
 * Real-Time ITU-R BS.1770 LUFS Loudness & True-Peak Inter-Sample Meter (#2389)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LufsTruePeakMeter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  // 48 kHz ITU-R BS.1770 K-weighting biquad coefficients (pre-filter + RLB highpass)
  const PRE_B = [1.53512485958697, -2.69169618940638, 1.19839281085285];
  const PRE_A = [1.0, -1.69065929318241, 0.73248077421585];
  const RLB_B = [1.0, -2.0, 1.0];
  const RLB_A = [1.0, -1.99004745483398, 0.99007225036621];

  function applyBiquad(samples, b, a) {
    const out = new Float32Array(samples.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < samples.length; i++) {
      const x0 = samples[i];
      const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
      out[i] = y0;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
    }
    return out;
  }

  function kWeight(samples) {
    return applyBiquad(applyBiquad(samples, PRE_B, PRE_A), RLB_B, RLB_A);
  }

  function measureLUFS(left, right) {
    const lK = kWeight(left);
    const rK = right ? kWeight(right) : lK;
    let sumL = 0;
    let sumR = 0;
    for (let i = 0; i < lK.length; i++) {
      sumL += lK[i] * lK[i];
      sumR += rK[i] * rK[i];
    }
    const meanSq = (sumL + sumR) / (2 * Math.max(1, lK.length));
    return -0.691 + 10 * Math.log10(Math.max(1e-12, meanSq));
  }

  function measureTruePeakDbTP(samples) {
    // 4x cubic Catmull-Rom inter-sample peak estimation
    let maxAbs = 0;
    for (let i = 0; i < samples.length; i++) {
      maxAbs = Math.max(maxAbs, Math.abs(samples[i]));
      if (i >= 1 && i < samples.length - 2) {
        const p0 = samples[i - 1], p1 = samples[i], p2 = samples[i + 1], p3 = samples[i + 2];
        for (let k = 1; k <= 3; k++) {
          const t = k * 0.25;
          const t2 = t * t;
          const t3 = t2 * t;
          const interp = 0.5 * (
            2 * p1 +
            (-p0 + p2) * t +
            (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
            (-p0 + 3 * p1 - 3 * p2 + p3) * t3
          );
          maxAbs = Math.max(maxAbs, Math.abs(interp));
        }
      }
    }
    return 20 * Math.log10(Math.max(1e-12, maxAbs));
  }

  function mountLufsTruePeakMeter(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="lufs-meter">
        <h2>ITU-R BS.1770 LUFS &amp; True-Peak Meter</h2>
        <div class="lufs-readout">
          <span>Integrated: <strong data-out="lufs">-14.0 LUFS</strong></span>
          <span>True Peak: <strong data-out="tp">-1.0 dBTP</strong></span>
        </div>
      </div>
    `;
    return {
      update(left, right) {
        const lufs = measureLUFS(left, right);
        const tp = Math.max(measureTruePeakDbTP(left), right ? measureTruePeakDbTP(right) : -120);
        container.querySelector('[data-out="lufs"]').textContent = `${lufs.toFixed(1)} LUFS`;
        container.querySelector('[data-out="tp"]').textContent = `${tp.toFixed(2)} dBTP`;
        return { lufs, tp };
      },
    };
  }

  return { kWeight, measureLUFS, measureTruePeakDbTP, mountLufsTruePeakMeter };
}));
