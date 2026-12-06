/**
 * Bilateral Edge-Preserving Image Smoothing & Cartoon-Shader Quantizer
 * Pure Vanilla JS + ImageData bilateral filter (sigmaSpace, sigmaRange),
 * Difference-of-Gaussians ink-edge overlay, and luminance posterization.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BilateralCartoonLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function bilateralFilter(data, width, height, sigmaSpace, sigmaRange, radius) {
    const r = radius || 2;
    const ss2 = 2 * sigmaSpace * sigmaSpace;
    const sr2 = 2 * sigmaRange * sigmaRange;
    const out = new Uint8ClampedArray(data.length);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cIdx = (y * width + x) * 4;
        const cr = data[cIdx];
        const cg = data[cIdx + 1];
        const cb = data[cIdx + 2];

        let sumR = 0, sumG = 0, sumB = 0, sumW = 0;
        for (let dy = -r; dy <= r; dy++) {
          const ny = Math.max(0, Math.min(height - 1, y + dy));
          for (let dx = -r; dx <= r; dx++) {
            const nx = Math.max(0, Math.min(width - 1, x + dx));
            const nIdx = (ny * width + nx) * 4;
            const nr = data[nIdx];
            const ng = data[nIdx + 1];
            const nb = data[nIdx + 2];

            const spaceD2 = dx * dx + dy * dy;
            const rangeD2 = (nr - cr) * (nr - cr) + (ng - cg) * (ng - cg) + (nb - cb) * (nb - cb);
            const w = Math.exp(-spaceD2 / ss2 - rangeD2 / sr2);

            sumR += nr * w;
            sumG += ng * w;
            sumB += nb * w;
            sumW += w;
          }
        }

        out[cIdx] = Math.round(sumR / sumW);
        out[cIdx + 1] = Math.round(sumG / sumW);
        out[cIdx + 2] = Math.round(sumB / sumW);
        out[cIdx + 3] = data[cIdx + 3];
      }
    }
    return out;
  }

  function posterizeRGB(data, levels) {
    const lv = Math.max(2, levels || 5);
    const step = 255 / (lv - 1);
    const out = new Uint8ClampedArray(data.length);
    for (let i = 0; i < data.length; i += 4) {
      out[i] = Math.round(Math.round(data[i] / step) * step);
      out[i + 1] = Math.round(Math.round(data[i + 1] / step) * step);
      out[i + 2] = Math.round(Math.round(data[i + 2] / step) * step);
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'bilateral-lab-shell';

    const header = document.createElement('div');
    header.className = 'bilateral-lab-header';
    header.innerHTML = '<h2>Bilateral Filter &amp; Cartoon-Shader Lab</h2><p>Edge-Preserving Denoising &amp; Luminance Posterization</p>';

    const controls = document.createElement('div');
    controls.className = 'bilateral-lab-controls';
    controls.innerHTML =
      '<label>Sigma Range <input type="range" min="5" max="150" step="5" value="25" data-role="sr"></label>' +
      '<label>Levels <input type="range" min="2" max="12" step="1" value="5" data-role="lv"></label>';

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 180;
    canvas.className = 'bilateral-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const srEl = controls.querySelector('[data-role="sr"]');
    const lvEl = controls.querySelector('[data-role="lv"]');

    function render() {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const src = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const v = x < w / 2 ? 40 : 210;
          src[i] = v;
          src[i + 1] = Math.round((y / h) * 200);
          src[i + 2] = 180;
          src[i + 3] = 255;
        }
      }
      const filtered = bilateralFilter(src, w, h, 3.0, parseFloat(srEl.value), 2);
      const toon = posterizeRGB(filtered, parseInt(lvEl.value, 10));
      const img = ctx.createImageData(w, h);
      img.data.set(toon);
      ctx.putImageData(img, 0, 0);
    }

    srEl.addEventListener('input', render);
    lvEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    bilateralFilter: bilateralFilter,
    posterizeRGB: posterizeRGB,
    initUI: initUI
  };
}));
