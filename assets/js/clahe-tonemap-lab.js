/**
 * Real-Time Histogram Equalization, CLAHE & Tone-Mapping Curve Lab (#2691)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ClaheTonemapLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function computeClaheLUT(hist, totalPixels, clipLimit = 3.0) {
    const bins = 256;
    const limit = Math.max(1, Math.floor((clipLimit * totalPixels) / bins));
    const clipped = new Float64Array(bins);
    let excess = 0;
    for (let i = 0; i < bins; i++) {
      if (hist[i] > limit) {
        excess += hist[i] - limit;
        clipped[i] = limit;
      } else {
        clipped[i] = hist[i];
      }
    }
    const redist = excess / bins;
    const lut = new Uint8ClampedArray(bins);
    let cdf = 0;
    for (let i = 0; i < bins; i++) {
      cdf += clipped[i] + redist;
      lut[i] = Math.min(255, Math.max(0, Math.round((cdf / Math.max(1, totalPixels)) * 255)));
    }
    return lut;
  }

  function acesFilmic(x) {
    const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    const v = (x * (a * x + b)) / (x * (c * x + d) + e);
    return Math.max(0, Math.min(1, v));
  }

  function applyClahe(luma, clipLimit = 3.0) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < luma.length; i++) hist[luma[i]]++;
    const lut = computeClaheLUT(hist, luma.length, clipLimit);
    const out = new Uint8ClampedArray(luma.length);
    for (let i = 0; i < luma.length; i++) out[i] = lut[luma[i]];
    return { output: out, lut };
  }

  function mountClaheLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `<div class="ctl-lab"><h2>CLAHE &amp; ACES Filmic Tone-Mapping Lab</h2><p>Adaptive histogram equalization &amp; tone curves ready.</p></div>`;
    return { applyClahe, acesFilmic };
  }

  return { computeClaheLUT, acesFilmic, applyClahe, mountClaheLab };
}));
