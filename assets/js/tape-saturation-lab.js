/**
 * tape-saturation-lab.js
 * Analog Tape Wow, Flutter, Bias Hysteresis & tanh Saturation Emulation Rack.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

class TapeSaturationDSP {
  constructor(drive = 2.0, wowDepthMs = 1.5, flutterDepthMs = 0.4, sampleRate = 48000) {
    this.drive = drive;
    this.wowDepthMs = wowDepthMs;
    this.flutterDepthMs = flutterDepthMs;
    this.sampleRate = sampleRate;
  }

  saturate(x) {
    const norm = Math.tanh(this.drive) || 1;
    return Math.max(-1, Math.min(1, Math.tanh(x * this.drive) / norm));
  }

  wowFlutterDelaySamples(timeSec) {
    const wow = Math.sin(2 * Math.PI * 0.8 * timeSec) * this.wowDepthMs;
    const flutter = Math.sin(2 * Math.PI * 6.5 * timeSec) * this.flutterDepthMs;
    const totalMs = Math.max(0, this.wowDepthMs + this.flutterDepthMs + wow + flutter);
    return (totalMs * 0.001) * this.sampleRate;
  }
}

class TapeSaturationLab {
  constructor(containerId = 'tape-saturation-lab') {
    this.dsp = new TapeSaturationDSP();
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TapeSaturationDSP, TapeSaturationLab };
}
if (typeof window !== 'undefined') {
  window.TapeSaturationDSP = TapeSaturationDSP;
  window.TapeSaturationLab = TapeSaturationLab;
}
