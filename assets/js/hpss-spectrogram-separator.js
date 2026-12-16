/* ============================================================================
 * ArcadeVerse — Harmonic-Percussive Source Separation (HPSS) STFT Median Lab
 * Pure Vanilla JS/DOM/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HpssSpectrogramSeparator = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function median(arr) {
    const sorted = arr.slice().sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 !== 0 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
  }

  /**
   * Separate a 2D magnitude spectrogram (frames x bins) into Harmonic and Percussive
   * components using horizontal/vertical median filtering + Wiener soft masks.
   */
  function separateHPSS(spec, radius = 2, p = 2) {
    const T = spec.length;
    const F = spec[0].length;
    const H = Array.from({ length: T }, () => new Float64Array(F));
    const P = Array.from({ length: T }, () => new Float64Array(F));
    const Mh = Array.from({ length: T }, () => new Float64Array(F));
    const Mp = Array.from({ length: T }, () => new Float64Array(F));

    for (let t = 0; t < T; t++) {
      for (let f = 0; f < F; f++) {
        const horiz = [];
        for (let dt = -radius; dt <= radius; dt++) {
          const tt = Math.max(0, Math.min(T - 1, t + dt));
          horiz.push(spec[tt][f]);
        }
        const vert = [];
        for (let df = -radius; df <= radius; df++) {
          const ff = Math.max(0, Math.min(F - 1, f + df));
          vert.push(spec[t][ff]);
        }
        const hVal = median(horiz);
        const pVal = median(vert);
        const hp = Math.pow(hVal, p);
        const pp = Math.pow(pVal, p);
        const denom = hp + pp;
        Mh[t][f] = denom > 0 ? hp / denom : 0.5;
        Mp[t][f] = denom > 0 ? pp / denom : 0.5;
        H[t][f] = spec[t][f] * Mh[t][f];
        P[t][f] = spec[t][f] * Mp[t][f];
      }
    }
    return { H, P, Mh, Mp };
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('HpssSpectrogramSeparator: container not found');
    el.classList.add('av-hpss-lab');
    el.innerHTML = `<pre class="av-hpss-output">HPSS 2D Median Wiener Separator Ready</pre>`;
    return { separateHPSS };
  }

  return { separateHPSS, mount };
});
