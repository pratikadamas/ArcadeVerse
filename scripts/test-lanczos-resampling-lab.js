'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizedKernelWeights, lanczosKernel, catmullRomKernel, resample1D } = require('../assets/js/lanczos-resampling-lab.js');

describe('Resampling Kernels — partition of unity & flat-color invariance', () => {
  it('normalized kernel weights sum to 1.0', () => {
    for (const frac of [0, 0.25, 0.5, 0.75]) {
      const wL = normalizedKernelWeights(frac, 3, (t) => lanczosKernel(t, 3));
      const sumL = wL.reduce((s, x) => s + x.w, 0);
      assert.ok(Math.abs(sumL - 1.0) < 1e-9);

      const wC = normalizedKernelWeights(frac, 2, catmullRomKernel);
      const sumC = wC.reduce((s, x) => s + x.w, 0);
      assert.ok(Math.abs(sumC - 1.0) < 1e-9);
    }
  });

  it('preserves flat constant signal across all modes', () => {
    const flat = new Float64Array(10).fill(128);
    for (const mode of ['nearest', 'bilinear', 'bicubic', 'lanczos3']) {
      const out = resample1D(flat, 25, mode);
      for (const v of out) assert.ok(Math.abs(v - 128) < 1e-6);
    }
  });
});
