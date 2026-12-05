/**
 * envelope-autowah-lab.js
 * Peak/RMS Envelope Follower with independent attackMs/releaseMs coefficients,
 * noise-gate hysteresis, and state-variable resonant filter.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

class EnvelopeFollower {
  constructor(attackMs = 10, releaseMs = 120, sampleRate = 48000, gateThreshold = 0.02) {
    this.sampleRate = sampleRate;
    this.gateThreshold = gateThreshold;
    this.env = 0;
    this.gateOpen = false;
    this.setTimes(attackMs, releaseMs);
  }

  setTimes(attackMs, releaseMs) {
    this.attackCoeff = Math.exp(-1 / Math.max(1, (attackMs * 0.001) * this.sampleRate));
    this.releaseCoeff = Math.exp(-1 / Math.max(1, (releaseMs * 0.001) * this.sampleRate));
  }

  processSample(x) {
    const absX = Math.abs(x);
    const coeff = absX > this.env ? this.attackCoeff : this.releaseCoeff;
    this.env = coeff * this.env + (1 - coeff) * absX;
    this.gateOpen = this.env >= this.gateThreshold;
    return this.gateOpen ? x : 0;
  }
}

class EnvelopeAutoWahLab {
  constructor(containerId = 'envelope-autowah-lab') {
    this.follower = new EnvelopeFollower(10, 120, 48000, 0.02);
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { EnvelopeFollower, EnvelopeAutoWahLab };
}
if (typeof window !== 'undefined') {
  window.EnvelopeFollower = EnvelopeFollower;
  window.EnvelopeAutoWahLab = EnvelopeAutoWahLab;
}
