'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { BitcrusherDSP } = require('../assets/js/bitcrusher-aliasing-lab.js');

describe('BitcrusherDSP — quantization & decimation', () => {
  it('quantizes to exact 2^b step grid', () => {
    const dsp = new BitcrusherDSP(2, 1); // 4 levels -> step 0.5
    const unique = new Set();
    for (let x = -1; x <= 1; x += 0.05) {
      unique.add(Number(dsp.quantizeSample(x).toFixed(4)));
    }
    assert.ok(unique.size <= 5);
  });

  it('zero-order-hold decimator holds identical value for holdSamples', () => {
    const dsp = new BitcrusherDSP(16, 4);
    const input = Float32Array.from({ length: 16 }, (_, i) => Math.sin(i * 0.4));
    const out = dsp.processBuffer(input);
    for (let i = 0; i < 16; i += 4) {
      assert.strictEqual(out[i], out[i + 1]);
      assert.strictEqual(out[i], out[i + 2]);
      assert.strictEqual(out[i], out[i + 3]);
    }
  });
});
