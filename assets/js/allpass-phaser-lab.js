/**
 * allpass-phaser-lab.js
 * First-order All-Pass Filter stage cascade (2..12 stages) with feedback,
 * Shepard-Risset barberpole phaser sweep, and unity-magnitude frequency response.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

class AllPassStage {
  constructor(a = 0.5) {
    this.a = a;
    this.x1 = 0;
    this.y1 = 0;
  }

  setFrequency(freqHz, sampleRate = 48000) {
    const t = Math.tan(Math.PI * Math.min(0.45, freqHz / sampleRate));
    this.a = (t - 1) / (t + 1);
  }

  process(x) {
    const y = this.a * x + this.x1 - this.a * this.y1;
    this.x1 = x;
    this.y1 = y;
    return y;
  }

  /**
   * Evaluate complex frequency response H(e^jw) = (a + e^-jw) / (1 + a*e^-jw).
   */
  frequencyResponse(omega) {
    const cosW = Math.cos(omega), sinW = -Math.sin(omega);
    const numRe = this.a + cosW, numIm = sinW;
    const denRe = 1 + this.a * cosW, denIm = this.a * sinW;
    const denMag2 = denRe * denRe + denIm * denIm;
    const re = (numRe * denRe + numIm * denIm) / denMag2;
    const im = (numIm * denRe - numRe * denIm) / denMag2;
    return { re, im, mag: Math.hypot(re, im), phase: Math.atan2(im, re) };
  }
}

class AllPassPhaserLab {
  constructor(containerId = 'allpass-phaser-lab') {
    this.stages = Array.from({ length: 6 }, () => new AllPassStage(0.4));
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AllPassStage, AllPassPhaserLab };
}
if (typeof window !== 'undefined') {
  window.AllPassStage = AllPassStage;
  window.AllPassPhaserLab = AllPassPhaserLab;
}
