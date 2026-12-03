/**
 * breakbeat-slicer.js
 * Procedural Transient Breakbeat Slicer and Re-Sequencing Engine.
 * 
 * Provides:
 * - 2-bar procedural synthetic breakbeat generator (Kick, Snare, Hi-Hat patterns at 165 BPM)
 * - Transient detection and 16-slice audio buffer decomposition
 * - 3ms micro-fade de-click envelopes on slice boundaries
 * - 16-step re-sequencer grid supporting slice modifiers: Normal, Reverse, 2x Roll, Half-Pitch, Mute
 * - Real-time Web Audio API playback and waveform rendering
 * Zero external libraries, zero emojis.
 */

(function (global) {
  'use strict';

  var SAMPLE_RATE = 44100;
  var DEFAULT_BPM = 165;
  var NUM_SLICES = 16;
  var MICRO_FADE_SEC = 0.003; // 3ms de-click fade

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  // Pure DSP helpers
  function createSyntheticBreakbeat(sampleRate, bpm) {
    sampleRate = sampleRate || SAMPLE_RATE;
    bpm = bpm || DEFAULT_BPM;

    // 2 bars of 4/4 time = 8 beats
    var secondsPerBeat = 60 / bpm;
    var totalSeconds = secondsPerBeat * 8;
    var totalSamples = Math.floor(totalSeconds * sampleRate);
    var buffer = new Float32Array(totalSamples);

    var stepSeconds = secondsPerBeat / 2; // 8th notes (16 steps total across 2 bars)
    var stepSamples = Math.floor(stepSeconds * sampleRate);

    // Classic amen-style rhythm pattern across 16 sixteenth/eighth notes
    // Step events: 0: Kick, 2: Snare, 4: Snare ghost, 6: Kick, 8: Kick, 10: Snare, 12: Snare ghost, 14: Kick
    var kickSteps = [0, 6, 8, 14];
    var snareSteps = [2, 10];
    var ghostSnareSteps = [4, 7, 12, 15];
    var hatSteps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

    function synthesizeKick(startSample, velocity) {
      var duration = Math.floor(sampleRate * 0.18);
      for (var i = 0; i < duration; i++) {
        var idx = startSample + i;
        if (idx >= totalSamples) break;
        var t = i / sampleRate;
        var f = 150 * Math.exp(-t * 28) + 45;
        var env = Math.exp(-t * 16);
        var phase = 2 * Math.PI * f * t;
        buffer[idx] += Math.sin(phase) * env * velocity * 0.85;
      }
    }

    function synthesizeSnare(startSample, velocity, snap) {
      var duration = Math.floor(sampleRate * 0.22);
      for (var i = 0; i < duration; i++) {
        var idx = startSample + i;
        if (idx >= totalSamples) break;
        var t = i / sampleRate;
        var tone = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 22);
        var noise = (Math.random() * 2 - 1) * Math.exp(-t * (snap ? 18 : 26));
        buffer[idx] += (tone * 0.4 + noise * 0.6) * velocity * 0.75;
      }
    }

    function synthesizeHat(startSample, velocity) {
      var duration = Math.floor(sampleRate * 0.05);
      for (var i = 0; i < duration; i++) {
        var idx = startSample + i;
        if (idx >= totalSamples) break;
        var t = i / sampleRate;
        var noise = (Math.random() * 2 - 1) * Math.exp(-t * 70);
        buffer[idx] += noise * velocity * 0.25;
      }
    }

    // Populate events
    for (var s = 0; s < 16; s++) {
      var sSample = s * stepSamples;
      if (kickSteps.indexOf(s) !== -1) {
        synthesizeKick(sSample, 0.95);
      }
      if (snareSteps.indexOf(s) !== -1) {
        synthesizeSnare(sSample, 0.9, true);
      }
      if (ghostSnareSteps.indexOf(s) !== -1) {
        synthesizeSnare(sSample, 0.45, false);
      }
      if (hatSteps.indexOf(s) !== -1) {
        var vel = (s % 2 === 0) ? 0.6 : 0.35;
        synthesizeHat(sSample, vel);
      }
    }

    // Normalize signal to avoid clipping
    var peak = 0.0001;
    for (var j = 0; j < totalSamples; j++) {
      var abs = Math.abs(buffer[j]);
      if (abs > peak) peak = abs;
    }
    var gain = 0.95 / peak;
    for (var k = 0; k < totalSamples; k++) {
      buffer[k] *= gain;
    }

    return {
      buffer: buffer,
      sampleRate: sampleRate,
      bpm: bpm,
      totalSeconds: totalSeconds,
      totalSamples: totalSamples
    };
  }

  function detectSlices(audioBuffer, numSlices) {
    numSlices = numSlices || NUM_SLICES;
    var totalSamples = audioBuffer.length;
    var sliceSize = Math.floor(totalSamples / numSlices);
    var slices = [];

    for (var i = 0; i < numSlices; i++) {
      var start = i * sliceSize;
      var end = (i === numSlices - 1) ? totalSamples : (i + 1) * sliceSize;
      slices.push({
        index: i,
        startSample: start,
        endSample: end,
        length: end - start
      });
    }

    return slices;
  }

  function applyDeclickFade(targetBuffer, sampleRate) {
    var fadeLen = Math.min(Math.floor(sampleRate * MICRO_FADE_SEC), Math.floor(targetBuffer.length / 2));
    if (fadeLen <= 0) return;

    // Fade in
    for (var i = 0; i < fadeLen; i++) {
      var factorIn = 0.5 * (1 - Math.cos(Math.PI * i / fadeLen));
      targetBuffer[i] *= factorIn;
    }

    // Fade out
    var len = targetBuffer.length;
    for (var j = 0; j < fadeLen; j++) {
      var idx = len - 1 - j;
      var factorOut = 0.5 * (1 - Math.cos(Math.PI * j / fadeLen));
      targetBuffer[idx] *= factorOut;
    }
  }

  function renderSliceBuffer(sourceAudio, slice, modifier, sampleRate) {
    sampleRate = sampleRate || SAMPLE_RATE;
    var rawLen = slice.length;
    var rawSlice = sourceAudio.subarray(slice.startSample, slice.endSample);

    var outBuffer;

    switch (modifier) {
      case 'mute':
        outBuffer = new Float32Array(rawLen);
        break;

      case 'reverse':
        outBuffer = new Float32Array(rawLen);
        for (var r = 0; r < rawLen; r++) {
          outBuffer[r] = rawSlice[rawLen - 1 - r];
        }
        applyDeclickFade(outBuffer, sampleRate);
        break;

      case 'roll2x':
        outBuffer = new Float32Array(rawLen);
        var half = Math.floor(rawLen / 2);
        // Subdivide into 2 mini rolls
        for (var r1 = 0; r1 < half; r1++) {
          outBuffer[r1] = rawSlice[r1 * 2 % rawLen];
          outBuffer[r1 + half] = rawSlice[r1 * 2 % rawLen];
        }
        applyDeclickFade(outBuffer, sampleRate);
        break;

      case 'halfpitch':
        outBuffer = new Float32Array(rawLen);
        // Resample 2x stretched (lower pitch)
        for (var hp = 0; hp < rawLen; hp++) {
          var srcIdx = Math.floor(hp * 0.5);
          outBuffer[hp] = (srcIdx < rawLen) ? rawSlice[srcIdx] : 0;
        }
        applyDeclickFade(outBuffer, sampleRate);
        break;

      case 'normal':
      default:
        outBuffer = new Float32Array(rawLen);
        outBuffer.set(rawSlice);
        applyDeclickFade(outBuffer, sampleRate);
        break;
    }

    return outBuffer;
  }

  function BreakbeatSlicer(options) {
    options = options || {};
    this.bpm = options.bpm || DEFAULT_BPM;
    this.sampleRate = options.sampleRate || SAMPLE_RATE;
    this.numSlices = options.numSlices || NUM_SLICES;

    this.audioData = createSyntheticBreakbeat(this.sampleRate, this.bpm);
    this.slices = detectSlices(this.audioData.buffer, this.numSlices);

    // Default 16-step sequence: maps step 0..15 to slice 0..15 with 'normal' modifier
    this.sequence = [];
    for (var i = 0; i < this.numSlices; i++) {
      this.sequence.push({
        sliceIndex: i,
        modifier: 'normal'
      });
    }

    this.audioContext = null;
    this.isPlaying = false;
    this.currentStep = 0;
    this.stepTimer = null;
    this.onStepCallback = null;
  }

  BreakbeatSlicer.prototype.initAudioContext = function () {
    if (typeof window !== 'undefined') {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !this.audioContext) {
        this.audioContext = new AudioCtx();
        this.sampleRate = this.audioContext.sampleRate;
      }
    }
  };

  BreakbeatSlicer.prototype.setStep = function (stepIndex, sliceIndex, modifier) {
    if (stepIndex >= 0 && stepIndex < this.sequence.length) {
      if (sliceIndex !== undefined && sliceIndex >= 0 && sliceIndex < this.numSlices) {
        this.sequence[stepIndex].sliceIndex = sliceIndex;
      }
      if (modifier !== undefined) {
        this.sequence[stepIndex].modifier = modifier;
      }
    }
  };

  BreakbeatSlicer.prototype.randomizeRemix = function () {
    var modifiers = ['normal', 'normal', 'normal', 'reverse', 'roll2x', 'halfpitch', 'mute'];
    for (var i = 0; i < this.sequence.length; i++) {
      this.sequence[i].sliceIndex = Math.floor(Math.random() * this.numSlices);
      this.sequence[i].modifier = modifiers[Math.floor(Math.random() * modifiers.length)];
    }
  };

  BreakbeatSlicer.prototype.resetDefaultSequence = function () {
    for (var i = 0; i < this.sequence.length; i++) {
      this.sequence[i].sliceIndex = i;
      this.sequence[i].modifier = 'normal';
    }
  };

  BreakbeatSlicer.prototype.renderStepAudio = function (stepIndex) {
    if (stepIndex < 0 || stepIndex >= this.sequence.length) return null;
    var step = this.sequence[stepIndex];
    var slice = this.slices[step.sliceIndex];
    return renderSliceBuffer(this.audioData.buffer, slice, step.modifier, this.sampleRate);
  };

  BreakbeatSlicer.prototype.renderFullRemixBuffer = function () {
    var totalSamples = this.audioData.totalSamples;
    var out = new Float32Array(totalSamples);
    var offset = 0;

    for (var i = 0; i < this.sequence.length; i++) {
      var stepAudio = this.renderStepAudio(i);
      if (stepAudio && offset + stepAudio.length <= totalSamples) {
        out.set(stepAudio, offset);
      }
      offset += (stepAudio ? stepAudio.length : Math.floor(totalSamples / this.numSlices));
    }

    return out;
  };

  BreakbeatSlicer.prototype.playStep = function (stepIndex) {
    if (!this.audioContext) return;
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    var stepAudio = this.renderStepAudio(stepIndex);
    if (!stepAudio || stepAudio.length === 0) return;

    var audioBuf = this.audioContext.createBuffer(1, stepAudio.length, this.sampleRate);
    audioBuf.copyToChannel(stepAudio, 0);

    var source = this.audioContext.createBufferSource();
    source.buffer = audioBuf;
    source.connect(this.audioContext.destination);
    source.start();
  };

  BreakbeatSlicer.prototype.startPlayback = function (onStep) {
    if (this.isPlaying) return;
    this.initAudioContext();
    this.isPlaying = true;
    this.onStepCallback = onStep;
    this.currentStep = 0;

    var secondsPerBeat = 60 / this.bpm;
    var stepIntervalMs = (secondsPerBeat / 2) * 1000; // 8th note intervals

    var self = this;
    function tick() {
      if (!self.isPlaying) return;
      self.playStep(self.currentStep);
      if (typeof self.onStepCallback === 'function') {
        self.onStepCallback(self.currentStep);
      }
      self.currentStep = (self.currentStep + 1) % self.sequence.length;
      self.stepTimer = setTimeout(tick, stepIntervalMs);
    }

    tick();
  };

  BreakbeatSlicer.prototype.stopPlayback = function () {
    this.isPlaying = false;
    if (this.stepTimer) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  };

  // UI Controller helper for mounting into DOM
  BreakbeatSlicer.prototype.mountUI = function (container) {
    if (!container || typeof document === 'undefined') return;

    var self = this;
    container.innerHTML = [
      '<div class="slicer-container">',
      '  <div class="slicer-header">',
      '    <div class="slicer-title">BREAKBEAT SLICER & REMIX ENGINE</div>',
      '    <div class="slicer-controls">',
      '      <button class="slicer-btn slicer-btn-primary" id="slicer-play-btn">Play Remix</button>',
      '      <button class="slicer-btn" id="slicer-rnd-btn">Randomize</button>',
      '      <button class="slicer-btn" id="slicer-reset-btn">Reset</button>',
      '    </div>',
      '  </div>',
      '  <div class="slicer-waveform-wrap">',
      '    <canvas class="slicer-waveform" id="slicer-canvas" width="700" height="120"></canvas>',
      '  </div>',
      '  <div class="slicer-grid" id="slicer-grid"></div>',
      '</div>'
    ].join('\n');

    var canvas = container.querySelector('#slicer-canvas');
    var gridContainer = container.querySelector('#slicer-grid');
    var playBtn = container.querySelector('#slicer-play-btn');
    var rndBtn = container.querySelector('#slicer-rnd-btn');
    var resetBtn = container.querySelector('#slicer-reset-btn');

    function drawWaveform(highlightSlice) {
      if (!canvas) return;
      var ctx = canvas.getContext('2d');
      var w = canvas.width;
      var h = canvas.height;
      var buf = self.audioData.buffer;

      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);

      // Draw grid slice divisions
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
      ctx.lineWidth = 1;
      for (var s = 0; s <= self.numSlices; s++) {
        var x = (s / self.numSlices) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Highlight active slice
      if (highlightSlice !== undefined && highlightSlice >= 0) {
        var sx = (highlightSlice / self.numSlices) * w;
        var sw = w / self.numSlices;
        ctx.fillStyle = 'rgba(0, 240, 255, 0.15)';
        ctx.fillRect(sx, 0, sw, h);
      }

      // Draw audio waveform
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      var step = Math.ceil(buf.length / w);
      var mid = h / 2;
      for (var px = 0; px < w; px++) {
        var idx = px * step;
        var amp = buf[idx] || 0;
        var y = mid - amp * (mid * 0.85);
        if (px === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }

    function renderGrid() {
      if (!gridContainer) return;
      gridContainer.innerHTML = '';
      var modifiers = ['normal', 'reverse', 'roll2x', 'halfpitch', 'mute'];

      self.sequence.forEach(function (step, idx) {
        var card = document.createElement('div');
        card.className = 'slicer-step-card' + (step.modifier !== 'normal' ? ' slicer-mod-' + step.modifier : '');
        card.setAttribute('data-step', idx);

        var title = document.createElement('div');
        title.className = 'slicer-step-num';
        title.textContent = 'Step ' + (idx + 1);
        card.appendChild(title);

        var sliceSelect = document.createElement('select');
        sliceSelect.className = 'slicer-select';
        for (var s = 0; s < self.numSlices; s++) {
          var opt = document.createElement('option');
          opt.value = s;
          opt.textContent = 'Slice ' + (s + 1);
          if (s === step.sliceIndex) opt.selected = true;
          sliceSelect.appendChild(opt);
        }
        sliceSelect.addEventListener('change', function (e) {
          self.sequence[idx].sliceIndex = parseInt(e.target.value, 10);
        });
        card.appendChild(sliceSelect);

        var modSelect = document.createElement('select');
        modSelect.className = 'slicer-select';
        modifiers.forEach(function (m) {
          var mOpt = document.createElement('option');
          mOpt.value = m;
          mOpt.textContent = m.toUpperCase();
          if (m === step.modifier) mOpt.selected = true;
          modSelect.appendChild(mOpt);
        });
        modSelect.addEventListener('change', function (e) {
          self.sequence[idx].modifier = e.target.value;
          renderGrid();
        });
        card.appendChild(modSelect);

        gridContainer.appendChild(card);
      });
    }

    playBtn.addEventListener('click', function () {
      if (self.isPlaying) {
        self.stopPlayback();
        playBtn.textContent = 'Play Remix';
        drawWaveform(-1);
      } else {
        playBtn.textContent = 'Stop';
        self.startPlayback(function (stepIdx) {
          var cards = gridContainer.querySelectorAll('.slicer-step-card');
          cards.forEach(function (c, i) {
            c.classList.toggle('active', i === stepIdx);
          });
          drawWaveform(self.sequence[stepIdx].sliceIndex);
        });
      }
    });

    rndBtn.addEventListener('click', function () {
      self.randomizeRemix();
      renderGrid();
    });

    resetBtn.addEventListener('click', function () {
      self.resetDefaultSequence();
      renderGrid();
    });

    drawWaveform(-1);
    renderGrid();
  };

  var BreakbeatAPI = {
    BreakbeatSlicer: BreakbeatSlicer,
    createSyntheticBreakbeat: createSyntheticBreakbeat,
    detectSlices: detectSlices,
    applyDeclickFade: applyDeclickFade,
    renderSliceBuffer: renderSliceBuffer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BreakbeatAPI;
  }
  if (typeof global !== 'undefined') {
    global.BreakbeatSlicerAPI = BreakbeatAPI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
