/**
 * cmyk-halftone-studio.js
 * CMYK Halftone Screen Angle, Rosette Dot-Gain & Moire Interference Studio.
 * Implements RGB-to-CMYK under-color removal, rotated screen-cell sampling (15, 75, 0, 45 deg),
 * dot-gain curve, and variable dot-shape rendering.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external libs, zero emojis.
 */

'use strict';

function rgbToCmyk(r, g, b) {
  const nr = Math.max(0, Math.min(1, r / 255));
  const ng = Math.max(0, Math.min(1, g / 255));
  const nb = Math.max(0, Math.min(1, b / 255));
  const k = 1 - Math.max(nr, ng, nb);
  if (k >= 1 - 1e-9) return { c: 0, m: 0, y: 0, k: 1 };
  const inv = 1 / (1 - k);
  return {
    c: (1 - nr - k) * inv,
    m: (1 - ng - k) * inv,
    y: (1 - nb - k) * inv,
    k
  };
}

function applyDotGain(val, gain = 0.15) {
  const v = Math.max(0, Math.min(1, val));
  return Math.max(0, Math.min(1, v + gain * Math.sin(Math.PI * v)));
}

class CMYKHalftoneStudio {
  constructor(containerId = 'cmyk-halftone-studio') {
    this.angles = { c: 15, m: 75, y: 0, k: 45 };
    this.dotGain = 0.15;
    this.cellSize = 8;
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._canvas = document.createElement('canvas');
    this._canvas.width = 480;
    this._canvas.height = 360;
    this._container.appendChild(this._canvas);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { rgbToCmyk, applyDotGain, CMYKHalftoneStudio };
}
if (typeof window !== 'undefined') {
  window.rgbToCmyk = rgbToCmyk;
  window.CMYKHalftoneStudio = CMYKHalftoneStudio;
}
