/**
 * Floyd-Steinberg vs. Stucki vs. Atkinson Error-Diffusion Dithering Comparator
 * Pure Vanilla JS + ImageData serpentine-scan error-diffusion kernels.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ErrorDiffusionLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KERNELS = {
    floydSteinberg: [
      [1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]
    ],
    atkinson: [
      [1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]
    ],
    stucki: [
      [1, 0, 8 / 42], [2, 0, 4 / 42],
      [-2, 1, 2 / 42], [-1, 1, 4 / 42], [0, 1, 8 / 42], [1, 1, 4 / 42], [2, 1, 2 / 42],
      [-2, 2, 1 / 42], [-1, 2, 2 / 42], [0, 2, 4 / 42], [1, 2, 2 / 42], [2, 2, 1 / 42]
    ]
  };

  function ditherGrayscale(gray, width, height, kernelName) {
    const k = KERNELS[kernelName] || KERNELS.floydSteinberg;
    const buf = Float64Array.from(gray);
    const out = new Uint8Array(width * height);

    for (let y = 0; y < height; y++) {
      const rev = (y & 1) === 1;
      for (let i = 0; i < width; i++) {
        const x = rev ? width - 1 - i : i;
        const idx = y * width + x;
        const oldVal = buf[idx];
        const newVal = oldVal >= 128 ? 255 : 0;
        out[idx] = newVal;
        const err = oldVal - newVal;

        for (let t = 0; t < k.length; t++) {
          const dx = rev ? -k[t][0] : k[t][0];
          const dy = k[t][1];
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            buf[ny * width + nx] += err * k[t][2];
          }
        }
      }
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'dither-lab-shell';
    root.innerHTML = '<h2>Error-Diffusion Dithering Comparator</h2><p>Floyd-Steinberg, Stucki &amp; Atkinson Kernels</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    canvas.className = 'dither-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    KERNELS: KERNELS,
    ditherGrayscale: ditherGrayscale,
    initUI: initUI
  };
}));
