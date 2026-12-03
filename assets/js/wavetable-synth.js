/**
 * Wavetable Morphing Waterfall Spectrum Instrument
 * Multi-frame Fourier tables, coefficient linear interpolation, LFO morphing, and Web Audio synthesis.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WavetableSynth = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NUM_HARMONICS = 32;

  // Harmonic real/imag Fourier banks for 3 banks x 4 keyframes each
  var TABLE_BANKS = {
    analog: [
      // Frame 0: Pure Sine
      { real: new Float32Array(NUM_HARMONICS), imag: (function () { var a = new Float32Array(NUM_HARMONICS); a[1] = 1.0; return a; })() },
      // Frame 1: Triangle (odd harmonics falling as 1/n^2)
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        for (var n = 1; n < NUM_HARMONICS; n += 2) {
          a[n] = (Math.pow(-1, (n - 1) / 2)) / (n * n);
        }
        return a;
      })() },
      // Frame 2: Sawtooth (all harmonics 1/n)
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        for (var n = 1; n < NUM_HARMONICS; n++) {
          a[n] = (2 / (n * Math.PI)) * Math.pow(-1, n + 1);
        }
        return a;
      })() },
      // Frame 3: Square / Pulse (odd harmonics 1/n)
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        for (var n = 1; n < NUM_HARMONICS; n += 2) {
          a[n] = (4 / (n * Math.PI));
        }
        return a;
      })() }
    ],
    metallic: [
      // Frame 0: Inharmonic bell
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[1] = 1.0; a[3] = 0.6; a[7] = 0.4; a[11] = 0.3; return a;
      })() },
      // Frame 1: Glassy chime
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[2] = 0.8; a[5] = 0.5; a[9] = 0.35; a[13] = 0.25; return a;
      })() },
      // Frame 2: Metallic ring
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        for (var n = 1; n < NUM_HARMONICS; n += 3) a[n] = 0.7 / Math.sqrt(n);
        return a;
      })() },
      // Frame 3: Harsh buzz
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        for (var n = 1; n < NUM_HARMONICS; n++) a[n] = (n % 2 === 0 ? 0.6 : 0.9) / Math.sqrt(n);
        return a;
      })() }
    ],
    vocal: [
      // Frame 0: Formant 'Ah'
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[1] = 1.0; a[2] = 0.8; a[3] = 0.3; a[6] = 0.4; a[7] = 0.5; return a;
      })() },
      // Frame 1: Formant 'Ee'
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[1] = 1.0; a[2] = 0.2; a[8] = 0.5; a[9] = 0.6; a[10] = 0.4; return a;
      })() },
      // Frame 2: Formant 'Oh'
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[1] = 1.0; a[2] = 0.7; a[3] = 0.5; a[4] = 0.2; return a;
      })() },
      // Frame 3: Formant 'Oo'
      { real: new Float32Array(NUM_HARMONICS), imag: (function () {
        var a = new Float32Array(NUM_HARMONICS);
        a[1] = 1.0; a[2] = 0.3; a[4] = 0.1; return a;
      })() }
    ]
  };

  function interpolateWavetable(bankFrames, position) {
    // position in [0, 1]
    var numFrames = bankFrames.length;
    var scaledPos = Math.max(0, Math.min(1, position)) * (numFrames - 1);
    var idx1 = Math.floor(scaledPos);
    var idx2 = Math.min(numFrames - 1, idx1 + 1);
    var frac = scaledPos - idx1;

    var frame1 = bankFrames[idx1];
    var frame2 = bankFrames[idx2];

    var realOut = new Float32Array(NUM_HARMONICS);
    var imagOut = new Float32Array(NUM_HARMONICS);

    var maxMag = 0;
    for (var i = 0; i < NUM_HARMONICS; i++) {
      realOut[i] = frame1.real[i] * (1 - frac) + frame2.real[i] * frac;
      imagOut[i] = frame1.imag[i] * (1 - frac) + frame2.imag[i] * frac;
      var mag = Math.sqrt(realOut[i] * realOut[i] + imagOut[i] * imagOut[i]);
      if (mag > maxMag) maxMag = mag;
    }

    // Normalization safety against clipping
    if (maxMag > 0) {
      for (var j = 0; j < NUM_HARMONICS; j++) {
        realOut[j] /= maxMag;
        imagOut[j] /= maxMag;
      }
    }

    return { real: realOut, imag: imagOut };
  }

  function evaluateSingleCycle(coeffs, numSamples) {
    numSamples = numSamples || 256;
    var samples = new Float32Array(numSamples);

    for (var s = 0; s < numSamples; s++) {
      var phase = (s / numSamples) * Math.PI * 2;
      var val = 0;
      for (var n = 1; n < NUM_HARMONICS; n++) {
        val += coeffs.real[n] * Math.cos(n * phase) + coeffs.imag[n] * Math.sin(n * phase);
      }
      samples[s] = val;
    }

    return samples;
  }

  function WavetableSynth(options) {
    this.options = Object.assign({
      bank: 'analog',
      position: 0.0,
      lfoRate: 1.5,
      lfoDepth: 0.0,
      container: null
    }, options);

    this.audioCtx = null;
    this.activeVoices = {};
    this.waterfallHistory = [];
    this.lfoPhase = 0;
    this.animationId = null;

    if (this.options.container && typeof document !== 'undefined') {
      this.initDom();
    }
  }

  WavetableSynth.prototype.getAudioContext = function () {
    if (!this.audioCtx && typeof window !== 'undefined') {
      var AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    return this.audioCtx;
  };

  WavetableSynth.prototype.getEffectivePosition = function () {
    var lfoOffset = Math.sin(this.lfoPhase) * (this.options.lfoDepth * 0.5);
    return Math.max(0, Math.min(1, this.options.position + lfoOffset));
  };

  WavetableSynth.prototype.createPeriodicWave = function () {
    var ctx = this.getAudioContext();
    if (!ctx) return null;

    var bank = TABLE_BANKS[this.options.bank] || TABLE_BANKS.analog;
    var coeffs = interpolateWavetable(bank, this.getEffectivePosition());
    return ctx.createPeriodicWave(coeffs.real, coeffs.imag, { disableNormalization: false });
  };

  WavetableSynth.prototype.playNote = function (noteNumber, freq) {
    var ctx = this.getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    // Release existing note if held
    this.stopNote(noteNumber);

    var pWave = this.createPeriodicWave();
    if (!pWave) return;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();

    osc.setPeriodicWave(pWave);
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    // ADSR Attack (15ms)
    var now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.02);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);

    this.activeVoices[noteNumber] = { osc: osc, gain: gain };
  };

  WavetableSynth.prototype.stopNote = function (noteNumber) {
    var voice = this.activeVoices[noteNumber];
    if (voice && this.audioCtx) {
      var now = this.audioCtx.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      voice.osc.stop(now + 0.09);
      delete this.activeVoices[noteNumber];
    }
  };

  WavetableSynth.prototype.drawVisualizers = function () {
    if (!this.waveCtx || !this.waterfallCtx) return;

    var bank = TABLE_BANKS[this.options.bank] || TABLE_BANKS.analog;
    var pos = this.getEffectivePosition();
    var coeffs = interpolateWavetable(bank, pos);
    var samples = evaluateSingleCycle(coeffs, 256);

    // 1. Single-cycle waveform canvas
    var wCtx = this.waveCtx;
    var ww = this.waveCanvas.width;
    var wh = this.waveCanvas.height;

    wCtx.fillStyle = '#05080e';
    wCtx.fillRect(0, 0, ww, wh);

    wCtx.strokeStyle = '#1e293b';
    wCtx.lineWidth = 1;
    wCtx.beginPath();
    wCtx.moveTo(0, wh / 2);
    wCtx.lineTo(ww, wh / 2);
    wCtx.stroke();

    wCtx.strokeStyle = '#38bdf8';
    wCtx.lineWidth = 2;
    wCtx.beginPath();
    for (var i = 0; i < samples.length; i++) {
      var x = (i / (samples.length - 1)) * ww;
      var y = wh / 2 - samples[i] * (wh * 0.4);
      if (i === 0) wCtx.moveTo(x, y);
      else wCtx.lineTo(x, y);
    }
    wCtx.stroke();

    // 2. Waterfall spectrum canvas
    var wfCtx = this.waterfallCtx;
    var wfw = this.waterfallCanvas.width;
    var wfh = this.waterfallCanvas.height;

    // Shift previous image down
    var imgData = wfCtx.getImageData(0, 0, wfw, wfh - 2);
    wfCtx.putImageData(imgData, 0, 2);

    // Render new spectrum slice at top
    for (var h = 1; h < NUM_HARMONICS; h++) {
      var mag = Math.sqrt(coeffs.real[h] * coeffs.real[h] + coeffs.imag[h] * coeffs.imag[h]);
      var barX = (h / NUM_HARMONICS) * wfw;
      var barW = wfw / NUM_HARMONICS;

      var alpha = Math.min(1.0, mag * 1.5);
      wfCtx.fillStyle = 'rgba(56, 189, 248, ' + alpha + ')';
      wfCtx.fillRect(barX, 0, barW, 2);
    }
  };

  WavetableSynth.prototype.startAnimation = function () {
    var self = this;
    function loop() {
      self.lfoPhase += self.options.lfoRate * 0.05;
      self.drawVisualizers();
      self.animationId = requestAnimationFrame(loop);
    }
    this.animationId = requestAnimationFrame(loop);
  };

  WavetableSynth.prototype.initDom = function () {
    var c = this.options.container;
    c.innerHTML = [
      '<div class="wavetable-synth-container">',
      '  <div class="synth-header">',
      '    <h2>Wavetable Morphing Spectrum Instrument</h2>',
      '    <span class="synth-badge">Fourier Synthesis</span>',
      '  </div>',
      '  <div class="synth-main-grid">',
      '    <div class="synth-display-col">',
      '      <div class="waveform-canvas-wrap">',
      '        <div class="canvas-title">Interpolated Waveform</div>',
      '        <canvas id="synth-wave-canvas" width="600" height="160"></canvas>',
      '      </div>',
      '      <div class="waveform-canvas-wrap">',
      '        <div class="canvas-title">Waterfall Harmonic Spectrum</div>',
      '        <canvas id="synth-waterfall-canvas" width="600" height="140"></canvas>',
      '      </div>',
      '      <div class="keyboard-wrap">',
      '        <div class="synth-keyboard" id="synth-keys-bar"></div>',
      '      </div>',
      '    </div>',
      '    <div class="synth-controls-panel">',
      '      <div class="synth-control-group">',
      '        <label>Wavetable Bank</label>',
      '        <div class="bank-select-grid">',
      '          <button class="bank-btn active" data-bank="analog">Classic Analog</button>',
      '          <button class="bank-btn" data-bank="metallic">Metallic FM-Like</button>',
      '          <button class="bank-btn" data-bank="vocal">Hollow Vocal</button>',
      '        </div>',
      '      </div>',
      '      <div class="synth-control-group">',
      '        <label>Wave Position: <span class="val" id="synth-val-pos">0%</span></label>',
      '        <input type="range" class="synth-range" id="synth-input-pos" min="0" max="1" step="0.01" value="0">',
      '      </div>',
      '      <div class="synth-control-group">',
      '        <label>LFO Rate: <span class="val" id="synth-val-lfo-rate">1.5 Hz</span></label>',
      '        <input type="range" class="synth-range" id="synth-input-lfo-rate" min="0.1" max="8.0" step="0.1" value="1.5">',
      '      </div>',
      '      <div class="synth-control-group">',
      '        <label>LFO Depth: <span class="val" id="synth-val-lfo-depth">0%</span></label>',
      '        <input type="range" class="synth-range" id="synth-input-lfo-depth" min="0" max="1" step="0.01" value="0">',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    this.waveCanvas = c.querySelector('#synth-wave-canvas');
    this.waveCtx = this.waveCanvas.getContext('2d');
    this.waterfallCanvas = c.querySelector('#synth-waterfall-canvas');
    this.waterfallCtx = this.waterfallCanvas.getContext('2d');

    var self = this;
    var inputPos = c.querySelector('#synth-input-pos');
    var valPos = c.querySelector('#synth-val-pos');
    var inputLfoRate = c.querySelector('#synth-input-lfo-rate');
    var valLfoRate = c.querySelector('#synth-val-lfo-rate');
    var inputLfoDepth = c.querySelector('#synth-input-lfo-depth');
    var valLfoDepth = c.querySelector('#synth-val-lfo-depth');
    var bankBtns = c.querySelectorAll('.bank-btn');

    inputPos.addEventListener('input', function () {
      self.options.position = parseFloat(inputPos.value);
      valPos.textContent = Math.round(self.options.position * 100) + '%';
    });

    inputLfoRate.addEventListener('input', function () {
      self.options.lfoRate = parseFloat(inputLfoRate.value);
      valLfoRate.textContent = self.options.lfoRate.toFixed(1) + ' Hz';
    });

    inputLfoDepth.addEventListener('input', function () {
      self.options.lfoDepth = parseFloat(inputLfoDepth.value);
      valLfoDepth.textContent = Math.round(self.options.lfoDepth * 100) + '%';
    });

    bankBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        bankBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        self.options.bank = btn.dataset.bank;
      });
    });

    // 1-Octave playable piano keys (C4 to C5)
    var keysBar = c.querySelector('#synth-keys-bar');
    var NOTES = [
      { note: 60, name: 'C', freq: 261.63, isBlack: false },
      { note: 61, name: 'C#', freq: 277.18, isBlack: true, left: 30 },
      { note: 62, name: 'D', freq: 293.66, isBlack: false },
      { note: 63, name: 'D#', freq: 311.13, isBlack: true, left: 74 },
      { note: 64, name: 'E', freq: 329.63, isBlack: false },
      { note: 65, name: 'F', freq: 349.23, isBlack: false },
      { note: 66, name: 'F#', freq: 369.99, isBlack: true, left: 162 },
      { note: 67, name: 'G', freq: 392.00, isBlack: false },
      { note: 68, name: 'G#', freq: 415.30, isBlack: true, left: 206 },
      { note: 69, name: 'A', freq: 440.00, isBlack: false },
      { note: 70, name: 'A#', freq: 466.16, isBlack: true, left: 250 },
      { note: 71, name: 'B', freq: 493.88, isBlack: false },
      { note: 72, name: 'C', freq: 523.25, isBlack: false }
    ];

    NOTES.forEach(function (n) {
      var keyEl = document.createElement('div');
      if (n.isBlack) {
        keyEl.className = 'key-black';
        keyEl.style.left = n.left + 'px';
      } else {
        keyEl.className = 'key-white';
        keyEl.textContent = n.name;
      }

      keyEl.addEventListener('mousedown', function () {
        keyEl.classList.add('active');
        self.playNote(n.note, n.freq);
      });

      keyEl.addEventListener('mouseup', function () {
        keyEl.classList.remove('active');
        self.stopNote(n.note);
      });

      keyEl.addEventListener('mouseleave', function () {
        keyEl.classList.remove('active');
        self.stopNote(n.note);
      });

      keysBar.appendChild(keyEl);
    });

    this.startAnimation();
  };

  return {
    NUM_HARMONICS: NUM_HARMONICS,
    TABLE_BANKS: TABLE_BANKS,
    interpolateWavetable: interpolateWavetable,
    evaluateSingleCycle: evaluateSingleCycle,
    WavetableSynth: WavetableSynth
  };
});
