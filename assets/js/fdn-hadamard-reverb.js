/**
 * Acoustic Feedback-Delay-Network (FDN) 4x4 Hadamard Reverb Matrix Lab
 * Pure Vanilla JS + Web Audio API 4x4 orthogonal Hadamard feedback matrix.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FDNHadamardReverb = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HADAMARD_4X4 = [
    [0.5, 0.5, 0.5, 0.5],
    [0.5, -0.5, 0.5, -0.5],
    [0.5, 0.5, -0.5, -0.5],
    [0.5, -0.5, -0.5, 0.5]
  ];

  function applyHadamard4(vec) {
    const out = [0, 0, 0, 0];
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let c = 0; c < 4; c++) s += HADAMARD_4X4[r][c] * vec[c];
      out[r] = s;
    }
    return out;
  }

  function renderFDNImpulse(delayLengths, feedbackGain, numSamples) {
    const lines = delayLengths.map(function (len) { return new Float64Array(len); });
    const ptrs = [0, 0, 0, 0];
    const out = new Float64Array(numSamples);
    const g = feedbackGain !== undefined ? feedbackGain : 0.85;

    for (let n = 0; n < numSamples; n++) {
      const inp = n === 0 ? 1.0 : 0.0;
      const tapped = [
        lines[0][ptrs[0]],
        lines[1][ptrs[1]],
        lines[2][ptrs[2]],
        lines[3][ptrs[3]]
      ];
      out[n] = 0.25 * (tapped[0] + tapped[1] + tapped[2] + tapped[3]);
      const mixed = applyHadamard4(tapped);

      for (let ch = 0; ch < 4; ch++) {
        lines[ch][ptrs[ch]] = inp * 0.25 + g * mixed[ch];
        ptrs[ch] = (ptrs[ch] + 1) % lines[ch].length;
      }
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'fdn-lab-shell';
    root.innerHTML = '<h2>FDN 4x4 Hadamard Reverb Lab</h2><p>Orthogonal Feedback Matrix &amp; Impulse Decay</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 180;
    canvas.className = 'fdn-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    HADAMARD_4X4: HADAMARD_4X4,
    applyHadamard4: applyHadamard4,
    renderFDNImpulse: renderFDNImpulse,
    initUI: initUI
  };
}));
