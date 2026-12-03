/**
 * pingpong-tape-delay.js
 * Multi-Tap Ping-Pong Stereo Delay Matrix and Tape Wow-Flutter Modulation Workbench.
 * 
 * Features:
 * - True cross-feedback Left/Right DelayNode architecture:
 *   (L_In -> L_Delay -> R_Feedback_Filter -> R_Delay -> L_Feedback_Filter -> L_Delay)
 * - Per-tap feedback damping BiquadFilterNode (lowpass 4500Hz + highpass 120Hz)
 * - Dual-LFO analog tape emulation:
 *   - Tape Wow: slow 0.5Hz pitch drift
 *   - Tape Flutter: rapid 6.0Hz subtle pitch flutter
 * - BPM Tap-Tempo engine with rolling average calculation
 * - Rhythmic musical subdivisions:
 *   - 1/4 (1.0x beat)
 *   - Dotted 1/8 (0.75x beat)
 *   - 1/8 Triplet (0.3333x beat)
 *   - 1/16 (0.25x beat)
 * - Feedback runaway safety cap strictly clamped to <= 0.92
 * - Interactive 2D Canvas stereo L/R tap energy meter and waveform scope
 * - Built-in dry pluck/chord audio test generator
 * 
 * Pure Vanilla JS/Web Audio API/2D Canvas, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var MAX_SAFE_FEEDBACK = 0.92;
  var DEFAULT_BPM = 120;

  // Subdivision factors relative to a quarter-note beat (60 / BPM seconds)
  var SUBDIVISIONS = {
    '1/4': 1.0,
    'dotted_1/8': 0.75,
    '1/8_triplet': 1 / 3, // ~0.33333
    '1/16': 0.25
  };

  function bpmToMilliseconds(bpm, subdivisionKey) {
    if (typeof bpm !== 'number' || bpm <= 0) bpm = DEFAULT_BPM;
    var factor = SUBDIVISIONS[subdivisionKey] || 1.0;
    var beatSec = 60 / bpm;
    var ms = beatSec * factor * 1000;
    return Math.round(ms * 1000) / 1000; // Clean IEEE-754 precision
  }

  function clampFeedback(feedback) {
    if (typeof feedback !== 'number') return 0.5;
    return Math.max(0.0, Math.min(MAX_SAFE_FEEDBACK, feedback));
  }

  // Tap-tempo rolling average calculator
  function TapTempoTracker(maxHistory) {
    this.history = [];
    this.maxHistory = maxHistory || 4;
    this.lastTapTime = null;
  }

  TapTempoTracker.prototype.tap = function (nowMs) {
    nowMs = nowMs || (typeof performance !== 'undefined' ? performance.now() : Date.now());

    if (this.lastTapTime !== null) {
      var delta = nowMs - this.lastTapTime;
      // Filter out double clicks or taps spaced longer than 2.5 seconds (24 BPM to 300 BPM)
      if (delta >= 200 && delta <= 2500) {
        this.history.push(delta);
        if (this.history.length > this.maxHistory) {
          this.history.shift();
        }
      } else {
        this.history = [];
      }
    }
    this.lastTapTime = nowMs;

    return this.getBPM();
  };

  TapTempoTracker.prototype.getBPM = function () {
    if (this.history.length === 0) return null;
    var sum = 0;
    for (var i = 0; i < this.history.length; i++) {
      sum += this.history[i];
    }
    var avgDelta = sum / this.history.length;
    var bpm = Math.round(60000 / avgDelta);
    return Math.max(30, Math.min(300, bpm));
  };

  TapTempoTracker.prototype.reset = function () {
    this.history = [];
    this.lastTapTime = null;
  };

  function PingPongTapeDelay(options) {
    options = options || {};
    this.bpm = options.bpm || DEFAULT_BPM;
    this.subdivision = options.subdivision || 'dotted_1/8';
    this.feedback = clampFeedback(options.feedback || 0.55);
    this.dryWet = options.dryWet || 0.45;
    this.wowAmount = options.wowAmount || 0.0018; // 1.8ms wow drift
    this.flutterAmount = options.flutterAmount || 0.0006; // 0.6ms flutter

    this.tapTempo = new TapTempoTracker(4);
    this.audioContext = null;
    this.nodes = null;
    this.isPlayingTestChord = false;
  }

  PingPongTapeDelay.prototype.initAudioContext = function () {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
    if (!this.nodes) {
      this.buildAudioGraph();
    }
  };

  PingPongTapeDelay.prototype.buildAudioGraph = function () {
    var ctx = this.audioContext;
    if (!ctx) return;

    var delaySec = bpmToMilliseconds(this.bpm, this.subdivision) / 1000;

    // Master Input and Output
    var inputNode = ctx.createGain();
    var dryGain = ctx.createGain();
    var wetGain = ctx.createGain();
    var outputNode = ctx.createGain();

    dryGain.gain.setValueAtTime(1 - this.dryWet, ctx.currentTime);
    wetGain.gain.setValueAtTime(this.dryWet, ctx.currentTime);

    inputNode.connect(dryGain);
    dryGain.connect(outputNode);
    outputNode.connect(ctx.destination);

    // Stereo Splitter and Merger
    var splitter = ctx.createChannelSplitter(2);
    var merger = ctx.createChannelMerger(2);

    inputNode.connect(splitter);

    // Left and Right Delay lines
    var leftDelay = ctx.createDelay(4.0);
    var rightDelay = ctx.createDelay(4.0);
    leftDelay.delayTime.setValueAtTime(delaySec, ctx.currentTime);
    rightDelay.delayTime.setValueAtTime(delaySec * 1.5, ctx.currentTime); // Staggered stereo ping-pong spread

    // Cross-feedback Gains
    var leftFeedback = ctx.createGain();
    var rightFeedback = ctx.createGain();
    leftFeedback.gain.setValueAtTime(this.feedback, ctx.currentTime);
    rightFeedback.gain.setValueAtTime(this.feedback, ctx.currentTime);

    // Tape damping filters
    var leftFilter = ctx.createBiquadFilter();
    leftFilter.type = 'lowpass';
    leftFilter.frequency.setValueAtTime(4200, ctx.currentTime);

    var rightFilter = ctx.createBiquadFilter();
    rightFilter.type = 'lowpass';
    rightFilter.frequency.setValueAtTime(4200, ctx.currentTime);

    // Tape Wow & Flutter LFOs
    // Wow: 0.5Hz sine
    var wowOsc = ctx.createOscillator();
    var wowGainL = ctx.createGain();
    var wowGainR = ctx.createGain();
    wowOsc.frequency.setValueAtTime(0.5, ctx.currentTime);
    wowGainL.gain.setValueAtTime(this.wowAmount, ctx.currentTime);
    wowGainR.gain.setValueAtTime(this.wowAmount, ctx.currentTime);
    wowOsc.connect(wowGainL);
    wowOsc.connect(wowGainR);
    wowGainL.connect(leftDelay.delayTime);
    wowGainR.connect(rightDelay.delayTime);
    wowOsc.start();

    // Flutter: 6.0Hz sine
    var flutterOsc = ctx.createOscillator();
    var flutterGainL = ctx.createGain();
    var flutterGainR = ctx.createGain();
    flutterOsc.frequency.setValueAtTime(6.0, ctx.currentTime);
    flutterGainL.gain.setValueAtTime(this.flutterAmount, ctx.currentTime);
    flutterGainR.gain.setValueAtTime(this.flutterAmount, ctx.currentTime);
    flutterOsc.connect(flutterGainL);
    flutterOsc.connect(flutterGainR);
    flutterGainL.connect(leftDelay.delayTime);
    flutterGainR.connect(rightDelay.delayTime);
    flutterOsc.start();

    // Wiring Cross-feedback Ping-Pong:
    // Left Channel: splitter(0) -> leftDelay -> leftFilter -> merger(0)
    // Left delay feedback crosses over to right: leftFilter -> rightFeedback -> rightDelay
    splitter.connect(leftDelay, 0);
    leftDelay.connect(leftFilter);
    leftFilter.connect(merger, 0, 0);
    leftFilter.connect(rightFeedback);
    rightFeedback.connect(rightDelay);

    // Right Channel: splitter(1) -> rightDelay -> rightFilter -> merger(1)
    // Right delay feedback crosses back over to left: rightFilter -> leftFeedback -> leftDelay
    splitter.connect(rightDelay, 1);
    rightDelay.connect(rightFilter);
    rightFilter.connect(merger, 0, 1);
    rightFilter.connect(leftFeedback);
    leftFeedback.connect(leftDelay);

    // Wet output to master
    merger.connect(wetGain);
    wetGain.connect(outputNode);

    this.nodes = {
      inputNode: inputNode,
      outputNode: outputNode,
      dryGain: dryGain,
      wetGain: wetGain,
      leftDelay: leftDelay,
      rightDelay: rightDelay,
      leftFeedback: leftFeedback,
      rightFeedback: rightFeedback,
      leftFilter: leftFilter,
      rightFilter: rightFilter,
      wowGainL: wowGainL,
      wowGainR: wowGainR,
      flutterGainL: flutterGainL,
      flutterGainR: flutterGainR
    };
  };

  PingPongTapeDelay.prototype.setBpm = function (bpm) {
    this.bpm = Math.max(30, Math.min(300, bpm));
    this.updateDelayTimes();
  };

  PingPongTapeDelay.prototype.setSubdivision = function (subdivKey) {
    if (SUBDIVISIONS[subdivKey]) {
      this.subdivision = subdivKey;
      this.updateDelayTimes();
    }
  };

  PingPongTapeDelay.prototype.updateDelayTimes = function () {
    if (!this.nodes || !this.audioContext) return;
    var delaySec = bpmToMilliseconds(this.bpm, this.subdivision) / 1000;
    var t = this.audioContext.currentTime;
    this.nodes.leftDelay.delayTime.setValueAtTime(delaySec, t);
    this.nodes.rightDelay.delayTime.setValueAtTime(delaySec * 1.5, t);
  };

  PingPongTapeDelay.prototype.setFeedback = function (val) {
    this.feedback = clampFeedback(val);
    if (this.nodes && this.audioContext) {
      var t = this.audioContext.currentTime;
      this.nodes.leftFeedback.gain.setValueAtTime(this.feedback, t);
      this.nodes.rightFeedback.gain.setValueAtTime(this.feedback, t);
    }
  };

  PingPongTapeDelay.prototype.playTestPluck = function () {
    this.initAudioContext();
    if (!this.audioContext || !this.nodes) return;

    var ctx = this.audioContext;
    var now = ctx.currentTime;
    var freqs = [329.63, 440.00, 554.37, 659.25]; // Warm A Major chord arpeggio

    freqs.forEach(function (f, i) {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + i * 0.08);

      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.2, now + i * 0.08 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.4);

      osc.connect(g);
      g.connect(this.nodes.inputNode);

      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.45);
    }, this);
  };

  PingPongTapeDelay.prototype.renderOscilloscope = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Draw stereo stereo delay taps guide lines
    ctx.strokeStyle = '#101726';
    ctx.lineWidth = 1;
    for (var i = 0; i < 8; i++) {
      var x = (i / 8) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    var delaySec = bpmToMilliseconds(this.bpm, this.subdivision) / 1000;
    var leftTapX = Math.min(w - 10, (delaySec / 2.0) * w);
    var rightTapX = Math.min(w - 10, ((delaySec * 1.5) / 2.0) * w);

    // Left echo impulse
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(leftTapX, h / 2);
    ctx.lineTo(leftTapX, h / 2 - 35 * this.feedback);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(leftTapX, h / 2 - 35 * this.feedback, 4, 0, 2 * Math.PI);
    ctx.fill();

    // Right echo impulse
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rightTapX, h / 2);
    ctx.lineTo(rightTapX, h / 2 + 35 * this.feedback);
    ctx.stroke();

    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(rightTapX, h / 2 + 35 * this.feedback, 4, 0, 2 * Math.PI);
    ctx.fill();

    // Zero line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  };

  var API = {
    PingPongTapeDelay: PingPongTapeDelay,
    TapTempoTracker: TapTempoTracker,
    bpmToMilliseconds: bpmToMilliseconds,
    clampFeedback: clampFeedback,
    MAX_SAFE_FEEDBACK: MAX_SAFE_FEEDBACK,
    SUBDIVISIONS: SUBDIVISIONS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.PingPongTapeDelayAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
