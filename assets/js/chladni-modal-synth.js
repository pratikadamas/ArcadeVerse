/**
 * Polyphonic Plucked-Plate (Chladni) Modal Resonance Synthesizer
 * Pure Vanilla JS + Web Audio API (m, n) plate eigenfrequency solver,
 * modal excitation gain by strike coordinates (x, y), and Chladni Canvas preview.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChladniModalSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computePlateModes(baseFreq, maxM, maxN, aspect) {
    const f0 = baseFreq || 110;
    const M = maxM || 4;
    const N = maxN || 4;
    const r = aspect || 1.0;
    const modes = [];
    for (let m = 1; m <= M; m++) {
      for (let n = 1; n <= N; n++) {
        const freq = f0 * (m * m + (n * n) / (r * r)) * 0.5;
        modes.push({ m: m, n: n, freq: freq });
      }
    }
    modes.sort(function (a, b) { return a.freq - b.freq; });
    return modes;
  }

  function modalExcitationGain(m, n, xNorm, yNorm) {
    return Math.sin(m * Math.PI * xNorm) * Math.sin(n * Math.PI * yNorm);
  }

  function chladniAmplitude(m, n, xNorm, yNorm) {
    return Math.cos(m * Math.PI * xNorm) * Math.cos(n * Math.PI * yNorm) -
      Math.cos(n * Math.PI * xNorm) * Math.cos(m * Math.PI * yNorm);
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'chladni-lab-shell';

    const header = document.createElement('div');
    header.className = 'chladni-lab-header';
    header.innerHTML = '<h2>Chladni Modal Plate Synthesizer</h2><p>2D Eigenfrequency Solver &amp; Nodal-Line Sand Pattern</p>';

    const controls = document.createElement('div');
    controls.className = 'chladni-lab-controls';
    controls.innerHTML =
      '<label>Mode m <input type="range" min="1" max="6" step="1" value="3" data-role="m"></label>' +
      '<label>Mode n <input type="range" min="1" max="6" step="1" value="5" data-role="n"></label>' +
      '<span class="chladni-status" data-role="status">m=3, n=5</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    canvas.className = 'chladni-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const mEl = controls.querySelector('[data-role="m"]');
    const nEl = controls.querySelector('[data-role="n"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const m = parseInt(mEl.value, 10);
      const n = parseInt(nEl.value, 10);
      statusEl.textContent = 'm=' + m + ', n=' + n;

      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(canvas.width, canvas.height);
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const val = Math.abs(chladniAmplitude(m, n, x / canvas.width, y / canvas.height));
          const isNode = val < 0.08 ? 240 : 18;
          const idx = (y * canvas.width + x) * 4;
          img.data[idx] = isNode;
          img.data[idx + 1] = isNode;
          img.data[idx + 2] = isNode === 240 ? 190 : 28;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    mEl.addEventListener('input', render);
    nEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    computePlateModes: computePlateModes,
    modalExcitationGain: modalExcitationGain,
    chladniAmplitude: chladniAmplitude,
    initUI: initUI
  };
}));
