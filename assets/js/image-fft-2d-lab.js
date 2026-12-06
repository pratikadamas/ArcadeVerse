/**
 * Fast Fourier Transform (2D FFT) Frequency-Domain Image Filter & Phase-Swap Lab
 * Pure Vanilla JS + ImageData separable 2D radix-2 FFT/IFFT.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ImageFFT2DLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function fft1d(re, im, inverse) {
    const n = re.length;
    let j = 0;
    for (let i = 0; i < n; i++) {
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
      let m = n >> 1;
      while (m >= 1 && j >= m) { j -= m; m >>= 1; }
      j += m;
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const angle = ((inverse ? 2 : -2) * Math.PI) / size;
      const wStepRe = Math.cos(angle);
      const wStepIm = Math.sin(angle);
      for (let start = 0; start < n; start += size) {
        let wRe = 1, wIm = 0;
        for (let k = 0; k < half; k++) {
          const even = start + k;
          const odd = even + half;
          const tRe = wRe * re[odd] - wIm * im[odd];
          const tIm = wRe * im[odd] + wIm * re[odd];
          re[odd] = re[even] - tRe; im[odd] = im[even] - tIm;
          re[even] += tRe; im[even] += tIm;
          const nw = wRe * wStepRe - wIm * wStepIm;
          wIm = wRe * wStepIm + wIm * wStepRe;
          wRe = nw;
        }
      }
    }
    if (inverse) {
      for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
    }
  }

  function fft2d(re, im, size, inverse) {
    const rowRe = new Float64Array(size);
    const rowIm = new Float64Array(size);
    for (let y = 0; y < size; y++) {
      const off = y * size;
      for (let x = 0; x < size; x++) { rowRe[x] = re[off + x]; rowIm[x] = im[off + x]; }
      fft1d(rowRe, rowIm, inverse);
      for (let x = 0; x < size; x++) { re[off + x] = rowRe[x]; im[off + x] = rowIm[x]; }
    }
    const colRe = new Float64Array(size);
    const colIm = new Float64Array(size);
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) { colRe[y] = re[y * size + x]; colIm[y] = im[y * size + x]; }
      fft1d(colRe, colIm, inverse);
      for (let y = 0; y < size; y++) { re[y * size + x] = colRe[y]; im[y * size + x] = colIm[y]; }
    }
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'fft2d-lab-shell';
    root.innerHTML = '<h2>2D Image FFT &amp; Phase-Swap Lab</h2><p>Separable 2D Radix-2 FFT/IFFT Frequency-Domain Workbench</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    canvas.className = 'fft2d-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    fft2d: fft2d,
    initUI: initUI
  };
}));
