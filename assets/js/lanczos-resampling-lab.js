/**
 * lanczos-resampling-lab.js
 * Pure-JS ImageData resamplers for Nearest-Neighbor, Bilinear, Bicubic (Catmull-Rom),
 * and Lanczos-3 sinc kernels with partition-of-unity weight normalization.
 * Pure Vanilla JS / ImageData / CSS3 — zero external libs, zero emojis.
 */

'use strict';

function sinc(x) {
  if (Math.abs(x) < 1e-8) return 1.0;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczosKernel(x, a = 3) {
  const ax = Math.abs(x);
  if (ax >= a) return 0;
  return sinc(x) * sinc(x / a);
}

function catmullRomKernel(x) {
  const ax = Math.abs(x);
  if (ax <= 1) return 1.5 * ax * ax * ax - 2.5 * ax * ax + 1;
  if (ax < 2) return -0.5 * ax * ax * ax + 2.5 * ax * ax - 4 * ax + 2;
  return 0;
}

function bilinearKernel(x) {
  const ax = Math.abs(x);
  return ax < 1 ? 1 - ax : 0;
}

function normalizedKernelWeights(frac, radius, kernelFn) {
  const weights = [];
  let sum = 0;
  for (let i = -radius + 1; i <= radius; i++) {
    const w = kernelFn(i - frac);
    weights.push({ offset: i, w });
    sum += w;
  }
  if (Math.abs(sum) > 1e-12) {
    for (const item of weights) item.w /= sum;
  }
  return weights;
}

function resample1D(samples, outLen, mode = 'lanczos3') {
  const inLen = samples.length;
  const out = new Float64Array(outLen);
  const clamp = (i) => Math.max(0, Math.min(inLen - 1, i));

  for (let x = 0; x < outLen; x++) {
    const srcX = (x + 0.5) * (inLen / outLen) - 0.5;
    const base = Math.floor(srcX);
    const frac = srcX - base;

    if (mode === 'nearest') {
      out[x] = samples[clamp(Math.round(srcX))];
      continue;
    }

    const radius = mode === 'bilinear' ? 1 : mode === 'bicubic' ? 2 : 3;
    const fn = mode === 'bilinear' ? bilinearKernel : mode === 'bicubic' ? catmullRomKernel : (t) => lanczosKernel(t, 3);
    const weights = normalizedKernelWeights(frac, radius, fn);
    let acc = 0;
    for (const { offset, w } of weights) {
      acc += samples[clamp(base + offset)] * w;
    }
    out[x] = acc;
  }
  return out;
}

class LanczosResamplingLab {
  constructor(containerId = 'lanczos-resampling-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sinc, lanczosKernel, catmullRomKernel, bilinearKernel, normalizedKernelWeights, resample1D, LanczosResamplingLab };
}
if (typeof window !== 'undefined') {
  window.LanczosResamplingLab = LanczosResamplingLab;
}
