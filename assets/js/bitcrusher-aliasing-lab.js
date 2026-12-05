/**
 * bitcrusher-aliasing-lab.js
 * Pure-JS bit-depth quantizer (2^b steps) and zero-order-hold sample-rate decimator
 * with staircase waveform & Web Audio playback.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

class BitcrusherDSP {
  constructor(bits = 8, holdSamples = 1) {
    this.bits = Math.max(1, Math.min(16, bits));
    this.holdSamples = Math.max(1, Math.floor(holdSamples));
    this._holdCounter = 0;
    this._heldValue = 0;
  }

  quantizeSample(x) {
    const clamped = Math.max(-1, Math.min(1, x));
    const levels = Math.pow(2, this.bits);
    const step = 2 / levels;
    return Math.round(clamped / step) * step;
  }

  processSample(x) {
    if (this._holdCounter === 0) {
      this._heldValue = this.quantizeSample(x);
    }
    this._holdCounter = (this._holdCounter + 1) % this.holdSamples;
    return this._heldValue;
  }

  processBuffer(input) {
    this._holdCounter = 0;
    this._heldValue = 0;
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      out[i] = this.processSample(input[i]);
    }
    return out;
  }
}

class BitcrusherAliasingLab {
  constructor(containerId = 'bitcrusher-aliasing-lab') {
    this.dsp = new BitcrusherDSP(6, 4);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BitcrusherDSP, BitcrusherAliasingLab };
}
if (typeof window !== 'undefined') {
  window.BitcrusherDSP = BitcrusherDSP;
  window.BitcrusherAliasingLab = BitcrusherAliasingLab;
}
