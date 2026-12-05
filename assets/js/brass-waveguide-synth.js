/**
 * brass-waveguide-synth.js
 * Physical-modeling Brass Waveguide Tube & Lip-Reed Embouchure Synthesizer.
 * Coupled lip-mass spring + bi-directional acoustic delay-line buffers.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

class BrassWaveguide {
  constructor(tubeSamples = 120, sampleRate = 48000) {
    this.sampleRate = sampleRate;
    this.tubeLen = Math.max(8, Math.floor(tubeSamples));
    this.fwd = new Float32Array(this.tubeLen);
    this.bwd = new Float32Array(this.tubeLen);
    this.ptr = 0;
    this.lipPos = 0.01;
    this.lipVel = 0;
    this.bellState = 0;
  }

  /**
   * Valve-length pitch ratio: f_new / f_base = L_base / L_new.
   */
  static valvePitchRatio(baseLen, extraLen) {
    return baseLen / (baseLen + extraLen);
  }

  step(blowPressure = 0.5) {
    const readIdx = (this.ptr + 1) % this.tubeLen;
    const pBwd = this.bwd[readIdx];
    const pFwd = this.fwd[readIdx];

    // Lip-reed spring-mass oscillation driven by pressure differential
    const deltaP = blowPressure - pBwd;
    const k = 0.08;
    const damp = 0.92;
    this.lipVel = this.lipVel * damp + (deltaP * 0.05 - k * this.lipPos);
    this.lipPos = Math.max(-0.5, Math.min(0.5, this.lipPos + this.lipVel));

    const reedOut = Math.tanh(blowPressure * 0.7 + this.lipPos * 0.6 + pBwd * 0.85);

    // Bell low-pass reflection
    this.bellState = 0.7 * this.bellState + 0.3 * pFwd;
    const reflected = -0.88 * this.bellState;

    this.fwd[this.ptr] = reedOut;
    this.bwd[this.ptr] = reflected;
    this.ptr = readIdx;

    return Math.max(-2, Math.min(2, pFwd - this.bellState));
  }
}

class BrassWaveguideSynth {
  constructor(containerId = 'brass-waveguide-synth') {
    this.wg = new BrassWaveguide(120, 48000);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BrassWaveguide, BrassWaveguideSynth };
}
if (typeof window !== 'undefined') {
  window.BrassWaveguide = BrassWaveguide;
  window.BrassWaveguideSynth = BrassWaveguideSynth;
}
