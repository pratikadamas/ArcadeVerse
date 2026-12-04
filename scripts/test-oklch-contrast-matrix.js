'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { wcagContrastRatio, srgbToOklch, oklchToSrgb } = require('../assets/js/oklch-contrast-matrix.js');

describe('OKLCH & WCAG 2.1 Contrast', () => {
  it('#000000 vs #FFFFFF yields exact 21:1 contrast ratio', () => {
    const ratio = wcagContrastRatio('#000000', '#FFFFFF');
    assert.ok(Math.abs(ratio - 21) < 1e-6);
  });

  it('sRGB -> OKLCH -> sRGB round-trips accurately', () => {
    const src = { r: 0.22, g: 0.74, b: 0.97 };
    const lch = srgbToOklch(src.r, src.g, src.b);
    const dst = oklchToSrgb(lch.L, lch.C, lch.H);
    assert.ok(Math.abs(dst.r - src.r) < 1e-4);
    assert.ok(Math.abs(dst.g - src.g) < 1e-4);
    assert.ok(Math.abs(dst.b - src.b) < 1e-4);
  });
});
