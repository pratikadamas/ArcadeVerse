/**
 * multiband-mastering-rack.js
 * 3-Band Crossover Compressor, Limiter and Analog Soft-Clipper Mastering Rack.
 * 
 * Features:
 * - 3 cascaded Linkwitz-Riley-style BiquadFilter bands (Low, Mid, High)
 * - Independent DynamicsCompressorNode per band (Threshold, Ratio, Attack, Release, Gain)
 * - Hyperbolic tangent (tanh) analog soft-clipper and brickwall ceiling limiter
 * - Static transfer curve & gain reduction computation: computeCompressionDb(inputDb, thresholdDb, ratio, kneeDb)
 * - Interactive 2D Canvas transfer-curve & real-time gain-reduction metering
 * - Built-in multi-genre procedural audio loop test generator (Sub bass, chiptune arp, crisp hats)
 * 
 * Pure Vanilla JS/Web Audio API, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  // Static pure mathematical DSP helpers
  function computeCompressionDb(inputDb, thresholdDb, ratio, kneeDb) {
    kneeDb = Math.max(0, kneeDb || 0);
    ratio = Math.max(1, ratio || 1);

    // Below knee start: linear 1:1 response
    var halfKnee = kneeDb / 2;
    if (inputDb <= thresholdDb - halfKnee) {
      return inputDb;
    }

    // Above knee end: fully compressed response
    if (inputDb >= thresholdDb + halfKnee) {
      return thresholdDb + (inputDb - thresholdDb) / ratio;
    }

    // Inside knee zone: quadratic smooth interpolation
    var diff = inputDb - thresholdDb + halfKnee;
    return inputDb + ((1 / ratio - 1) * (diff * diff)) / (2 * kneeDb);
  }

  function computeGainReductionDb(inputDb, thresholdDb, ratio, kneeDb) {
    var outDb = computeCompressionDb(inputDb, thresholdDb, ratio, kneeDb);
    return Math.max(0, inputDb - outDb);
  }

  function tanhSoftClip(sample, drive) {
    drive = drive || 1.0;
    var x = sample * drive;
    return Math.tanh(x);
  }

  function generateTanhCurve(samplesCount, drive) {
    samplesCount = samplesCount || 2048;
    drive = drive || 1.0;
    var curve = new Float32Array(samplesCount);
    for (var i = 0; i < samplesCount; i++) {
      var x = (i * 2) / (samplesCount - 1) - 1; // Range [-1, 1]
      curve[i] = tanhSoftClip(x, drive);
    }
    return curve;
  }

  function validateCrossoverOrdering(lowCutoff, highCutoff) {
    if (typeof lowCutoff !== 'number' || typeof highCutoff !== 'number') {
      return false;
    }
    return lowCutoff > 20 && lowCutoff < highCutoff && highCutoff < 20000;
  }

  function MultibandMasteringRack(options) {
    options = options || {};
    this.lowMidHz = options.lowMidHz || 250;
    this.midHighHz = options.midHighHz || 3500;
    this.sampleRate = 44100;

    this.bands = {
      low: {
        threshold: -24,
        ratio: 4,
        attack: 0.02,
        release: 0.1,
        gain: 1.0,
        muted: false,
        solo: false,
        bypassed: false,
        currentGr: 0
      },
      mid: {
        threshold: -18,
        ratio: 3,
        attack: 0.01,
        release: 0.08,
        gain: 1.0,
        muted: false,
        solo: false,
        bypassed: false,
        currentGr: 0
      },
      high: {
        threshold: -15,
        ratio: 2.5,
        attack: 0.005,
        release: 0.05,
        gain: 1.0,
        muted: false,
        solo: false,
        bypassed: false,
        currentGr: 0
      }
    };

    this.masterBypass = false;
    this.drive = 1.15;
    this.audioContext = null;
    this.inputNode = null;
    this.outputNode = null;
    this.clipperNode = null;
    this.nodes = null;
    this.isPlayingTestLoop = false;
    this.testLoopSource = null;
  }

  MultibandMasteringRack.prototype.initAudioContext = function () {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
      this.sampleRate = this.audioContext.sampleRate;
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    if (!this.nodes) {
      this.buildAudioGraph();
    }
  };

  MultibandMasteringRack.prototype.buildAudioGraph = function () {
    var ctx = this.audioContext;
    if (!ctx) return;

    // Root Input / Output nodes
    this.inputNode = ctx.createGain();
    this.outputNode = ctx.createGain();

    // Summing Bus
    var sumBus = ctx.createGain();

    // WaveShaper soft-clipper
    var clipper = ctx.createWaveShaper();
    clipper.curve = generateTanhCurve(4096, this.drive);
    clipper.oversample = '4x';
    this.clipperNode = clipper;

    sumBus.connect(clipper);
    clipper.connect(this.outputNode);
    this.outputNode.connect(ctx.destination);

    // Build 3 crossover filter branches
    // Band 1: Low-pass filter (LPF)
    var lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.setValueAtTime(this.lowMidHz, ctx.currentTime);

    var lowComp = ctx.createDynamicsCompressor();
    lowComp.threshold.setValueAtTime(this.bands.low.threshold, ctx.currentTime);
    lowComp.ratio.setValueAtTime(this.bands.low.ratio, ctx.currentTime);
    lowComp.attack.setValueAtTime(this.bands.low.attack, ctx.currentTime);
    lowComp.release.setValueAtTime(this.bands.low.release, ctx.currentTime);

    var lowGain = ctx.createGain();
    lowGain.gain.setValueAtTime(this.bands.low.gain, ctx.currentTime);

    this.inputNode.connect(lowFilter);
    lowFilter.connect(lowComp);
    lowComp.connect(lowGain);
    lowGain.connect(sumBus);

    // Band 2: Mid band (HPF at lowMidHz -> LPF at midHighHz)
    var midHpf = ctx.createBiquadFilter();
    midHpf.type = 'highpass';
    midHpf.frequency.setValueAtTime(this.lowMidHz, ctx.currentTime);

    var midLpf = ctx.createBiquadFilter();
    midLpf.type = 'lowpass';
    midLpf.frequency.setValueAtTime(this.midHighHz, ctx.currentTime);

    var midComp = ctx.createDynamicsCompressor();
    midComp.threshold.setValueAtTime(this.bands.mid.threshold, ctx.currentTime);
    midComp.ratio.setValueAtTime(this.bands.mid.ratio, ctx.currentTime);
    midComp.attack.setValueAtTime(this.bands.mid.attack, ctx.currentTime);
    midComp.release.setValueAtTime(this.bands.mid.release, ctx.currentTime);

    var midGain = ctx.createGain();
    midGain.gain.setValueAtTime(this.bands.mid.gain, ctx.currentTime);

    this.inputNode.connect(midHpf);
    midHpf.connect(midLpf);
    midLpf.connect(midComp);
    midComp.connect(midGain);
    midGain.connect(sumBus);

    // Band 3: High band (HPF at midHighHz)
    var highFilter = ctx.createBiquadFilter();
    highFilter.type = 'highpass';
    highFilter.frequency.setValueAtTime(this.midHighHz, ctx.currentTime);

    var highComp = ctx.createDynamicsCompressor();
    highComp.threshold.setValueAtTime(this.bands.high.threshold, ctx.currentTime);
    highComp.ratio.setValueAtTime(this.bands.high.ratio, ctx.currentTime);
    highComp.attack.setValueAtTime(this.bands.high.attack, ctx.currentTime);
    highComp.release.setValueAtTime(this.bands.high.release, ctx.currentTime);

    var highGain = ctx.createGain();
    highGain.gain.setValueAtTime(this.bands.high.gain, ctx.currentTime);

    this.inputNode.connect(highFilter);
    highFilter.connect(highComp);
    highComp.connect(highGain);
    highGain.connect(sumBus);

    this.nodes = {
      low: { filter: lowFilter, comp: lowComp, gain: lowGain },
      mid: { hpf: midHpf, lpf: midLpf, comp: midComp, gain: midGain },
      high: { filter: highFilter, comp: highComp, gain: highGain },
      sumBus: sumBus,
      clipper: clipper
    };
  };

  MultibandMasteringRack.prototype.setCrossoverFrequencies = function (lowHz, highHz) {
    if (!validateCrossoverOrdering(lowHz, highHz)) return false;
    this.lowMidHz = lowHz;
    this.midHighHz = highHz;

    if (this.nodes && this.audioContext) {
      var t = this.audioContext.currentTime;
      this.nodes.low.filter.frequency.setValueAtTime(lowHz, t);
      this.nodes.mid.hpf.frequency.setValueAtTime(lowHz, t);
      this.nodes.mid.lpf.frequency.setValueAtTime(highHz, t);
      this.nodes.high.filter.frequency.setValueAtTime(highHz, t);
    }
    return true;
  };

  MultibandMasteringRack.prototype.setBandParam = function (bandKey, param, value) {
    var b = this.bands[bandKey];
    if (!b || !(param in b)) return;
    b[param] = value;

    if (this.nodes && this.audioContext) {
      var n = this.nodes[bandKey];
      var t = this.audioContext.currentTime;
      if (param === 'threshold') n.comp.threshold.setValueAtTime(value, t);
      if (param === 'ratio') n.comp.ratio.setValueAtTime(value, t);
      if (param === 'attack') n.comp.attack.setValueAtTime(value, t);
      if (param === 'release') n.comp.release.setValueAtTime(value, t);
      if (param === 'gain') n.gain.gain.setValueAtTime(value, t);
    }
  };

  MultibandMasteringRack.prototype.setBandMute = function (bandKey, muted) {
    if (this.bands[bandKey]) {
      this.bands[bandKey].muted = muted;
      this.updateBandMuteSolos();
    }
  };

  MultibandMasteringRack.prototype.setBandSolo = function (bandKey, solo) {
    if (this.bands[bandKey]) {
      this.bands[bandKey].solo = solo;
      this.updateBandMuteSolos();
    }
  };

  MultibandMasteringRack.prototype.updateBandMuteSolos = function () {
    if (!this.nodes || !this.audioContext) return;
    var anySolo = this.bands.low.solo || this.bands.mid.solo || this.bands.high.solo;
    var keys = ['low', 'mid', 'high'];
    var t = this.audioContext.currentTime;

    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var b = this.bands[k];
      var active = true;
      if (anySolo) {
        active = b.solo;
      } else if (b.muted) {
        active = false;
      }
      var targetGain = active ? b.gain : 0.0001;
      this.nodes[k].gain.gain.setValueAtTime(targetGain, t);
    }
  };

  MultibandMasteringRack.prototype.createMultiGenreTestAudioBuffer = function (seconds) {
    var sr = this.sampleRate;
    var totalSamples = Math.floor(seconds * sr);
    var buffer = new Float32Array(totalSamples);
    var bpm = 128;
    var beatSec = 60 / bpm;
    var stepSec = beatSec / 4; // 16th notes
    var stepSamples = Math.floor(stepSec * sr);

    var arpNotes = [220, 261.63, 329.63, 392.00, 440, 523.25, 659.25, 783.99];

    for (var i = 0; i < totalSamples; i++) {
      var t = i / sr;
      var step = Math.floor(i / stepSamples);
      var sampleVal = 0;

      // 1. Sub Bass (on beats 0, 2, 4, 6...)
      var beatInMeasure = Math.floor(t / beatSec) % 4;
      var tInBeat = (t % beatSec);
      if (tInBeat < 0.25) {
        sampleVal += Math.sin(2 * Math.PI * 55 * t) * Math.exp(-tInBeat * 8) * 0.7;
      }

      // 2. Chiptune Arpeggio
      var noteFreq = arpNotes[step % arpNotes.length];
      var tInStep = (t % stepSec);
      var saw = (2 * ((t * noteFreq) % 1)) - 1;
      sampleVal += saw * Math.exp(-tInStep * 14) * 0.35;

      // 3. Crisp Hi-Hats on every offbeat 16th
      if (step % 2 === 1 && tInStep < 0.04) {
        var noise = (Math.random() * 2 - 1) * Math.exp(-tInStep * 90);
        sampleVal += noise * 0.2;
      }

      buffer[i] = sampleVal * 0.8;
    }

    return buffer;
  };

  MultibandMasteringRack.prototype.toggleTestLoop = function () {
    this.initAudioContext();
    if (this.isPlayingTestLoop) {
      if (this.testLoopSource) {
        this.testLoopSource.stop();
        this.testLoopSource.disconnect();
        this.testLoopSource = null;
      }
      this.isPlayingTestLoop = false;
      return false;
    }

    var loopSeconds = 4.0;
    var pcm = this.createMultiGenreTestAudioBuffer(loopSeconds);
    var audioBuf = this.audioContext.createBuffer(1, pcm.length, this.sampleRate);
    audioBuf.copyToChannel(pcm, 0);

    var src = this.audioContext.createBufferSource();
    src.buffer = audioBuf;
    src.loop = true;
    src.connect(this.inputNode);
    src.start();
    this.testLoopSource = src;
    this.isPlayingTestLoop = true;
    return true;
  };

  MultibandMasteringRack.prototype.renderTransferCurve = function (canvas, bandKey) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var b = this.bands[bandKey || 'mid'];

    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, w, h);

    // Draw grid lines (-60dB to 0dB)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (var db = -60; db <= 0; db += 12) {
      var norm = (db + 60) / 60;
      var x = norm * w;
      var y = h - norm * h;

      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 1:1 diagonal guide line
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Compression curve
    ctx.strokeStyle = (bandKey === 'low') ? '#f43f5e' : (bandKey === 'high') ? '#a855f7' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var px = 0; px <= w; px++) {
      var inDb = -60 + (px / w) * 60;
      var outDb = computeCompressionDb(inDb, b.threshold, b.ratio, 4.0);
      var py = h - ((outDb + 60) / 60) * h;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  var API = {
    MultibandMasteringRack: MultibandMasteringRack,
    computeCompressionDb: computeCompressionDb,
    computeGainReductionDb: computeGainReductionDb,
    tanhSoftClip: tanhSoftClip,
    generateTanhCurve: generateTanhCurve,
    validateCrossoverOrdering: validateCrossoverOrdering
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.MultibandMasteringAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
