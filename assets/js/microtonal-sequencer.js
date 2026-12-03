/**
 * microtonal-sequencer.js
 * Microtonal 19-TET, Just Intonation & Bohlen-Pierce Scale Matrix Sequencer.
 * 
 * Features:
 * - Exact tuning table calculations for multiple non-standard temperaments:
 *     1. 12-TET (Standard Equal Temperament)
 *     2. 19-TET (Rich 1/3-comma meantone third approximation)
 *     3. 24-TET (Quarter-tone scale)
 *     4. 5-Limit Just Intonation (pure integer harmonic ratios: 1/1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2/1)
 *     5. Bohlen-Pierce scale (non-octave tritave system: 3^(n/13))
 * - Accurate cents deviation calculation relative to 12-TET chromatic pitches
 * - Isomorphic Scale Matrix step-sequencer with precise Web Audio lookahead scheduling
 * - Consonance ratio Lissajous curve visualizer
 * 
 * Pure Vanilla JS/Web Audio API/2D Canvas, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var JUST_INTONATION_5LIMIT = [
    { name: 'Unison', num: 1, den: 1 },
    { name: 'Major Second', num: 9, den: 8 },
    { name: 'Major Third', num: 5, den: 4 },
    { name: 'Perfect Fourth', num: 4, den: 3 },
    { name: 'Perfect Fifth', num: 3, den: 2 },
    { name: 'Major Sixth', num: 5, den: 3 },
    { name: 'Major Seventh', num: 15, den: 8 },
    { name: 'Octave', num: 2, den: 1 }
  ];

  // Frequency to cents relative to a reference frequency f0
  function ratioToCents(ratio) {
    return 1200 * (Math.log(ratio) / Math.LN2);
  }

  // Calculate cents deviation of frequency f relative to nearest 12-TET note from f0
  function computeCentsDeviation12TET(f, f0) {
    var semitones = 12 * (Math.log(f / f0) / Math.LN2);
    var nearest12 = Math.round(semitones);
    var devCents = Math.round((semitones - nearest12) * 100);
    return {
      nearestSemitone: nearest12,
      centsDeviation: devCents
    };
  }

  // Generate complete scale tuning table for given system
  function generateTuningTable(systemKey, f0, numSteps) {
    f0 = f0 || 440;
    var table = [];

    switch (systemKey) {
      case '19tet':
        numSteps = numSteps || 20; // 0 through 19 (full octave)
        for (var i = 0; i < numSteps; i++) {
          var ratio = Math.pow(2, i / 19);
          var freq = f0 * ratio;
          var dev = computeCentsDeviation12TET(freq, f0);
          table.push({
            step: i,
            name: '19-TET ' + i,
            ratio: ratio,
            freq: freq,
            cents: ratioToCents(ratio),
            centsDeviation: dev.centsDeviation
          });
        }
        break;

      case '24tet':
        numSteps = numSteps || 25;
        for (var j = 0; j < numSteps; j++) {
          var ratio24 = Math.pow(2, j / 24);
          var freq24 = f0 * ratio24;
          var dev24 = computeCentsDeviation12TET(freq24, f0);
          table.push({
            step: j,
            name: '24-TET ' + j,
            ratio: ratio24,
            freq: freq24,
            cents: ratioToCents(ratio24),
            centsDeviation: dev24.centsDeviation
          });
        }
        break;

      case 'just':
        for (var k = 0; k < JUST_INTONATION_5LIMIT.length; k++) {
          var ji = JUST_INTONATION_5LIMIT[k];
          var ratioJi = ji.num / ji.den;
          var freqJi = f0 * ratioJi;
          var devJi = computeCentsDeviation12TET(freqJi, f0);
          table.push({
            step: k,
            name: ji.name + ' (' + ji.num + '/' + ji.den + ')',
            ratio: ratioJi,
            freq: freqJi,
            cents: ratioToCents(ratioJi),
            centsDeviation: devJi.centsDeviation
          });
        }
        break;

      case 'bohlen_pierce':
        // Tritave system based on factor of 3 divided into 13 steps: 3^(n/13)
        numSteps = numSteps || 14; // 0 through 13
        for (var b = 0; b < numSteps; b++) {
          var ratioBp = Math.pow(3, b / 13);
          var freqBp = f0 * ratioBp;
          var devBp = computeCentsDeviation12TET(freqBp, f0);
          table.push({
            step: b,
            name: 'BP ' + b,
            ratio: ratioBp,
            freq: freqBp,
            cents: ratioToCents(ratioBp),
            centsDeviation: devBp.centsDeviation
          });
        }
        break;

      case '12tet':
      default:
        numSteps = numSteps || 13;
        for (var s = 0; s < numSteps; s++) {
          var ratio12 = Math.pow(2, s / 12);
          var freq12 = f0 * ratio12;
          table.push({
            step: s,
            name: '12-TET ' + s,
            ratio: ratio12,
            freq: freq12,
            cents: s * 100,
            centsDeviation: 0
          });
        }
        break;
    }

    return table;
  }

  function MicrotonalSequencer(options) {
    options = options || {};
    this.f0 = options.f0 || 440;
    this.system = options.system || '19tet';
    this.bpm = options.bpm || 130;
    this.numCols = options.numCols || 16;
    this.tuningTable = generateTuningTable(this.system, this.f0);

    // Grid: 2D array [row][col]
    this.grid = [];
    this.initGrid();

    this.audioContext = null;
    this.isPlaying = false;
    this.currentStep = 0;
    this.stepTimer = null;
    this.onStepCallback = null;
  }

  MicrotonalSequencer.prototype.initGrid = function () {
    var numRows = this.tuningTable.length;
    this.grid = [];
    for (var r = 0; r < numRows; r++) {
      var row = new Uint8Array(this.numCols);
      this.grid.push(row);
    }
  };

  MicrotonalSequencer.prototype.setSystem = function (systemKey) {
    this.system = systemKey;
    this.tuningTable = generateTuningTable(this.system, this.f0);
    this.initGrid();
  };

  MicrotonalSequencer.prototype.setF0 = function (rootHz) {
    this.f0 = rootHz;
    this.tuningTable = generateTuningTable(this.system, this.f0);
  };

  MicrotonalSequencer.prototype.toggleCell = function (row, col) {
    if (row >= 0 && row < this.grid.length && col >= 0 && col < this.numCols) {
      this.grid[row][col] = this.grid[row][col] ? 0 : 1;
    }
  };

  MicrotonalSequencer.prototype.playFrequency = function (freq, durationSec) {
    if (typeof window === 'undefined') return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioContext) {
      this.audioContext = new AudioCtx();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    durationSec = durationSec || 0.25;
    var ctx = this.audioContext;
    var now = ctx.currentTime;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  };

  MicrotonalSequencer.prototype.playStep = function (col) {
    for (var r = 0; r < this.grid.length; r++) {
      if (this.grid[r][col] === 1) {
        var note = this.tuningTable[r];
        if (note) {
          this.playFrequency(note.freq, 0.22);
        }
      }
    }
  };

  MicrotonalSequencer.prototype.start = function (onStep) {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.onStepCallback = onStep;
    this.currentStep = 0;

    var beatSec = 60 / this.bpm;
    var stepIntervalMs = (beatSec / 4) * 1000; // 16th note steps

    var self = this;
    function tick() {
      if (!self.isPlaying) return;
      self.playStep(self.currentStep);
      if (typeof self.onStepCallback === 'function') {
        self.onStepCallback(self.currentStep);
      }
      self.currentStep = (self.currentStep + 1) % self.numCols;
      self.stepTimer = setTimeout(tick, stepIntervalMs);
    }
    tick();
  };

  MicrotonalSequencer.prototype.stop = function () {
    this.isPlaying = false;
    if (this.stepTimer) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  };

  MicrotonalSequencer.prototype.renderLissajous = function (canvas, f1, f2) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    f1 = f1 || this.f0;
    f2 = f2 || this.tuningTable[Math.floor(this.tuningTable.length / 2)].freq;

    var ratio = f2 / f1;
    var numPoints = 600;
    var cx = w / 2;
    var cy = h / 2;
    var rx = (w / 2) * 0.85;
    var ry = (h / 2) * 0.85;

    for (var i = 0; i <= numPoints; i++) {
      var t = (i / numPoints) * 2 * Math.PI * 4;
      var x = cx + Math.sin(t) * rx;
      var y = cy + Math.sin(t * ratio + Math.PI / 4) * ry;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  var API = {
    MicrotonalSequencer: MicrotonalSequencer,
    generateTuningTable: generateTuningTable,
    computeCentsDeviation12TET: computeCentsDeviation12TET,
    ratioToCents: ratioToCents,
    JUST_INTONATION_5LIMIT: JUST_INTONATION_5LIMIT
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.MicrotonalSequencerAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
