'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { rgbToCmyk, applyDotGain } = require('../assets/js/cmyk-halftone-studio.js');

describe('rgbToCmyk & applyDotGain', () => {
  it('converts pure black (0,0,0) to K=1, C=M=Y=0', () => {
    const res = rgbToCmyk(0, 0, 0);
    assert.deepStrictEqual(res, { c: 0, m: 0, y: 0, k: 1 });
  });

  it('keeps all CMYK channels within [0, 1]', () => {
    for (const [r, g, b] of [[255, 255, 255], [255, 0, 128], [40, 180, 220]]) {
      const res = rgbToCmyk(r, g, b);
      for (const ch of [res.c, res.m, res.y, res.k]) {
        assert.ok(ch >= 0 && ch <= 1);
      }
    }
    assert.ok(applyDotGain(0.5, 0.2) > 0.5);
  });
});
