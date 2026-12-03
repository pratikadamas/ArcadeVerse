/**
 * phase-distortion-synth.js
 * Casio CZ-Style Phase-Distortion and Ring-Modulator Retro Synth Workstation.
 * 
 * Features:
 * - Pure Phase Distortion (PD) synthesis via phase-angle warping:
 *     output = -cos(2 * PI * warpedPhase)  [or 1 - cos for resonant styles]
 * - Five iconic CZ waveform distortion algorithms:
 *     1. Saw: phase warped toward 0.5 boundary
 *     2. Square: two asymmetric linear phase ramps
 *     3. Pulse: compressed phase burst followed by flat silence
 *     4. Double Sine: dual harmonic phase expansion
 *     5. Resonant Window: high-frequency cosine burst windowed by inverted cosine
 * - Digitally Controlled Wave (DCW) depth modulation [0..1]
 * - Multi-stage Breakpoint Envelope Generator (Rate/Level) with smooth linear interpolation
 * - Voice 1 x Voice 2 Ring Modulation multiplier stage
 * - Real-time Phase Transfer Curve & Output Waveform rendering on 2D Canvas
 * - Classic Factory Presets: CZ Brass, Resonant Bass, Metallic Bell, Cyber Pad
 * 
 * Pure Vanilla JS/Web Audio API/2D Canvas, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var TABLE_SIZE = 2048;

  // Warp normalized input phase [0, 1] based on waveform mode and dcw [0, 1]
  function warpPhase(phi, mode, dcw) {
    if (phi < 0) phi = phi - Math.floor(phi);
    if (phi > 1.0) phi = phi - Math.floor(phi);
    dcw = Math.max(0, Math.min(1, dcw));

    if (dcw === 0 || phi === 0 || phi === 1.0) {
      return phi; // When DCW is 0 or at boundaries, transfer curve is strictly phi -> phi
    }

    switch (mode) {
      case 'saw':
        // CZ Saw: stretches the first half of the cycle, compresses the second half
        var knee = 0.5 - 0.49 * dcw;
        if (phi < knee) {
          return (phi / knee) * 0.5;
        } else {
          return 0.5 + ((phi - knee) / (1 - knee)) * 0.5;
        }

      case 'square':
        // CZ Square: rapid phase ramp to 0.5, plateau, then rapid ramp to 1.0
        var sqKnee = 0.5 - 0.45 * dcw;
        if (phi < sqKnee) {
          return (phi / sqKnee) * 0.5;
        } else if (phi < 0.5) {
          return 0.5;
        } else if (phi < 0.5 + sqKnee) {
          return 0.5 + ((phi - 0.5) / sqKnee) * 0.5;
        } else {
          return 1.0;
        }

      case 'pulse':
        // CZ Pulse: cycle active phase compressed into 1 - 0.85*dcw width
        var activeSpan = 1.0 - 0.85 * dcw;
        if (phi < activeSpan) {
          return phi / activeSpan;
        } else {
          return 1.0;
        }

      case 'double_sine':
        // CZ Double Sine: expands phase into 2 cycles modulated by dcw
        var mult = 1 + dcw;
        return (phi * mult) % 1.0;

      case 'resonant_window':
      default:
        // CZ Resonance: high frequency phase acceleration inside window
        var resMult = 1 + Math.floor(dcw * 7); // Resonant harmonic multiplier
        return (phi * resMult) % 1.0;
    }
  }

  // Generate audio sample from phase and mode
  function evaluatePDSample(phi, mode, dcw) {
    phi = phi - Math.floor(phi);
    var warped = warpPhase(phi, mode, dcw);

    if (mode === 'resonant_window') {
      // Resonant waveform: resonant cosine multiplied by trapezoidal/cosine amplitude window
      var windowVal = 0.5 * (1 - Math.cos(2 * Math.PI * phi));
      var resWave = -Math.cos(2 * Math.PI * warped);
      return resWave * windowVal;
    } else {
      // Standard Casio CZ formula: -cos(2 * PI * warpedPhase)
      return -Math.cos(2 * Math.PI * warped);
    }
  }

  // Multi-stage Breakpoint Envelope Generator (Array of { time: seconds, level: 0..1 })
  function evaluateEnvelope(stages, t) {
    if (!stages || stages.length === 0) return 0;
    if (t <= 0) return stages[0].level;

    var curTime = 0;
    for (var i = 0; i < stages.length - 1; i++) {
      var sStart = stages[i];
      var sEnd = stages[i + 1];
      var duration = sEnd.time - sStart.time;

      if (t >= sStart.time && t <= sEnd.time) {
        if (duration <= 0) return sEnd.level;
        var frac = (t - sStart.time) / duration;
        return sStart.level + frac * (sEnd.level - sStart.level);
      }
    }

    return stages[stages.length - 1].level;
  }

  // Ring modulation: sample1 * sample2 strictly bounded in [-1, 1]
  function ringModulate(sample1, sample2) {
    var out = sample1 * sample2;
    return Math.max(-1.0, Math.min(1.0, out));
  }

  var PRESETS = {
    cz_brass: {
      name: 'CZ Brass',
      v1Mode: 'saw',
      v2Mode: 'resonant_window',
      dcw: 0.72,
      ringMod: false,
      attack: 0.08,
      decay: 0.3,
      sustain: 0.6,
      release: 0.25
    },
    resonant_bass: {
      name: 'Resonant Bass',
      v1Mode: 'resonant_window',
      v2Mode: 'saw',
      dcw: 0.88,
      ringMod: false,
      attack: 0.01,
      decay: 0.2,
      sustain: 0.3,
      release: 0.15
    },
    metallic_bell: {
      name: 'Metallic Bell',
      v1Mode: 'double_sine',
      v2Mode: 'pulse',
      dcw: 0.65,
      ringMod: true,
      attack: 0.005,
      decay: 0.8,
      sustain: 0.1,
      release: 0.6
    },
    cyber_pad: {
      name: 'Cyber Pad',
      v1Mode: 'square',
      v2Mode: 'saw',
      dcw: 0.5,
      ringMod: false,
      attack: 0.35,
      decay: 0.4,
      sustain: 0.7,
      release: 0.5
    }
  };

  function PhaseDistortionSynth(options) {
    options = options || {};
    this.v1Mode = options.v1Mode || 'saw';
    this.v2Mode = options.v2Mode || 'resonant_window';
    this.dcw = options.dcw !== undefined ? options.dcw : 0.7;
    this.ringMod = !!options.ringMod;

    this.ampEnvelope = [
      { time: 0, level: 0 },
      { time: options.attack || 0.04, level: 1.0 },
      { time: (options.attack || 0.04) + (options.decay || 0.25), level: options.sustain || 0.6 },
      { time: 1.5, level: 0.6 },
      { time: 1.5 + (options.release || 0.3), level: 0 }
    ];

    this.audioContext = null;
  }

  PhaseDistortionSynth.prototype.loadPreset = function (presetKey) {
    var p = PRESETS[presetKey];
    if (!p) return;
    this.v1Mode = p.v1Mode;
    this.v2Mode = p.v2Mode;
    this.dcw = p.dcw;
    this.ringMod = p.ringMod;

    this.ampEnvelope = [
      { time: 0, level: 0 },
      { time: p.attack, level: 1.0 },
      { time: p.attack + p.decay, level: p.sustain },
      { time: 1.0, level: p.sustain },
      { time: 1.0 + p.release, level: 0 }
    ];
  };

  PhaseDistortionSynth.prototype.synthesizeNotePcm = function (midiNote, durationSec, sampleRate) {
    sampleRate = sampleRate || 44100;
    durationSec = durationSec || 1.2;
    var totalSamples = Math.floor(sampleRate * durationSec);
    var pcm = new Float32Array(totalSamples);
    var freq = 440 * Math.pow(2, (midiNote - 69) / 12);

    var phaseStep1 = freq / sampleRate;
    // Voice 2 slight detune or interval for ring mod harmonics
    var freq2 = this.ringMod ? freq * 1.502 : freq * 1.003;
    var phaseStep2 = freq2 / sampleRate;

    var phi1 = 0;
    var phi2 = 0;

    for (var i = 0; i < totalSamples; i++) {
      var t = i / sampleRate;
      var env = evaluateEnvelope(this.ampEnvelope, t);

      var s1 = evaluatePDSample(phi1, this.v1Mode, this.dcw);
      var s2 = evaluatePDSample(phi2, this.v2Mode, this.dcw);

      var outSample;
      if (this.ringMod) {
        outSample = ringModulate(s1, s2);
      } else {
        outSample = (s1 + s2) * 0.5;
      }

      pcm[i] = outSample * env * 0.7;

      phi1 = (phi1 + phaseStep1) % 1.0;
      phi2 = (phi2 + phaseStep2) % 1.0;
    }

    return pcm;
  };

  PhaseDistortionSynth.prototype.playNote = function (midiNote) {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    var sr = this.audioContext.sampleRate;
    var pcm = this.synthesizeNotePcm(midiNote, 1.2, sr);
    var buf = this.audioContext.createBuffer(1, pcm.length, sr);
    buf.copyToChannel(pcm, 0);

    var src = this.audioContext.createBufferSource();
    src.buffer = buf;
    src.connect(this.audioContext.destination);
    src.start();
  };

  PhaseDistortionSynth.prototype.renderPhaseTransferCurve = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#03050a';
    ctx.fillRect(0, 0, w, h);

    // Diagonal reference
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();

    // Warped curve
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x <= w; x++) {
      var inPhi = x / w;
      var outPhi = warpPhase(inPhi, this.v1Mode, this.dcw);
      var y = h - outPhi * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  PhaseDistortionSynth.prototype.renderOutputWaveform = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#03050a';
    ctx.fillRect(0, 0, w, h);

    // Center line
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Waveform
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x <= w; x++) {
      var phi = x / w;
      var s1 = evaluatePDSample(phi, this.v1Mode, this.dcw);
      var s2 = evaluatePDSample(phi, this.v2Mode, this.dcw);
      var sample = this.ringMod ? ringModulate(s1, s2) : (s1 + s2) * 0.5;
      var y = h / 2 - sample * (h * 0.42);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  var API = {
    PhaseDistortionSynth: PhaseDistortionSynth,
    warpPhase: warpPhase,
    evaluatePDSample: evaluatePDSample,
    evaluateEnvelope: evaluateEnvelope,
    ringModulate: ringModulate,
    PRESETS: PRESETS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.PhaseDistortionSynthAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
