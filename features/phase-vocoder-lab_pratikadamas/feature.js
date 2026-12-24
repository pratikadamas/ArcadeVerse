/**
 * ArcadeVerse - Polyphonic Web Audio Phase Vocoder Time-Stretcher & Granular Pitch-Shifter Lab
 * Architectural Implementation for Issue #1800
 *
 * - Pure-JS Radix-2 Cooley-Tukey Complex FFT + Inverse FFT, Hann / sqrt-Hann windows,
 *   STFT Phase Vocoder with phase unwrapping, instantaneous frequency accumulation, and
 *   optional Laroche-Dolson peak phase-locking.
 * - Crossfaded Dual-Grain OLA time/pitch mode for instant A/B comparison.
 * - 3 procedural Web Audio source buffers (Polyphonic Arpeggio, Percussive Loop, Harmonic Chirp)
 *   supporting independent Tempo Stretch (0.4x..2.0x) and Pitch Shift (-12..+12 semitones).
 * - Twin Canvas diagnostics: STFT Spectrogram + Overlapping Hann Grain Envelope Inspector.
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external FFT libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePhaseVocoderLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /**
   * Wraps phase angle into [-PI, PI].
   */
  function wrapPhase(angle) {
    var twoPi = Math.PI * 2;
    var wrapped = angle - twoPi * Math.floor((angle + Math.PI) / twoPi);
    if (wrapped < -Math.PI) wrapped += twoPi;
    if (wrapped > Math.PI) wrapped -= twoPi;
    return wrapped;
  }

  /**
   * Periodic Hann window of length N.
   */
  function createHannWindow(N) {
    var w = new Float64Array(N);
    for (var n = 0; n < N; n++) {
      w[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / N));
    }
    return w;
  }

  /**
   * Pure-JS Radix-2 Cooley-Tukey Complex FFT.
   * Returns { real: Float64Array, imag: Float64Array }.
   */
  function fft(realIn, imagIn) {
    var N = realIn.length;
    if ((N & (N - 1)) !== 0 || N === 0) {
      throw new Error('FFT length must be a power of 2');
    }

    var real = new Float64Array(N);
    var imag = new Float64Array(N);
    for (var i = 0; i < N; i++) {
      real[i] = realIn[i];
      imag[i] = imagIn ? imagIn[i] : 0;
    }

    // Bit-reversal permutation
    var j = 0;
    for (var idx = 1; idx < N; idx++) {
      var bit = N >> 1;
      while (j & bit) {
        j ^= bit;
        bit >>= 1;
      }
      j ^= bit;
      if (idx < j) {
        var tr = real[idx];
        var ti = imag[idx];
        real[idx] = real[j];
        imag[idx] = imag[j];
        real[j] = tr;
        imag[j] = ti;
      }
    }

    // Butterfly stages
    for (var len = 2; len <= N; len <<= 1) {
      var half = len >> 1;
      var stepAng = (-2 * Math.PI) / len;
      var wStepR = Math.cos(stepAng);
      var wStepI = Math.sin(stepAng);

      for (var start = 0; start < N; start += len) {
        var wr = 1.0;
        var wi = 0.0;
        for (var k = 0; k < half; k++) {
          var evenIdx = start + k;
          var oddIdx = evenIdx + half;
          var tRe = wr * real[oddIdx] - wi * imag[oddIdx];
          var tIm = wr * imag[oddIdx] + wi * real[oddIdx];

          real[oddIdx] = real[evenIdx] - tRe;
          imag[oddIdx] = imag[evenIdx] - tIm;
          real[evenIdx] += tRe;
          imag[evenIdx] += tIm;

          var nextWr = wr * wStepR - wi * wStepI;
          wi = wr * wStepI + wi * wStepR;
          wr = nextWr;
        }
      }
    }

    return { real: real, imag: imag };
  }

  /**
   * Inverse Complex FFT via conjugate-FFT-conjugate/N.
   */
  function ifft(realIn, imagIn) {
    var N = realIn.length;
    var conjImag = new Float64Array(N);
    for (var i = 0; i < N; i++) conjImag[i] = -(imagIn ? imagIn[i] : 0);

    var res = fft(realIn, conjImag);
    var outReal = new Float64Array(N);
    var outImag = new Float64Array(N);
    for (var k = 0; k < N; k++) {
      outReal[k] = res.real[k] / N;
      outImag[k] = -res.imag[k] / N;
    }
    return { real: outReal, imag: outImag };
  }

  // =========================================================================
  // STFT Phase Vocoder Time-Stretcher & Dual-Grain OLA
  // =========================================================================

  function phaseVocoderStretch(input, options) {
    var opts = options || {};
    var fftSize = opts.fftSize || 1024;
    var hopA = opts.hopA || (fftSize >> 2);
    var stretch = clamp(opts.stretch || 1.0, 0.25, 4.0);
    var hopS = Math.max(1, Math.round(hopA * stretch));
    var phaseLock = opts.phaseLock !== false;

    var hann = createHannWindow(fftSize);
    var sqrtHann = new Float64Array(fftSize);
    for (var w = 0; w < fftSize; w++) sqrtHann[w] = Math.sqrt(hann[w]);

    var numFrames = Math.max(1, Math.floor((input.length - fftSize) / hopA) + 1);
    var outLen = (numFrames - 1) * hopS + fftSize;
    var out = new Float32Array(outLen);
    var norm = new Float64Array(outLen);

    var prevPhase = new Float64Array(fftSize);
    var synthPhase = new Float64Array(fftSize);
    var frameRe = new Float64Array(fftSize);
    var frameIm = new Float64Array(fftSize);
    var mag = new Float64Array(fftSize);
    var phase = new Float64Array(fftSize);
    var spectrogram = [];

    for (var f = 0; f < numFrames; f++) {
      var inStart = f * hopA;
      var outStart = f * hopS;

      for (var n = 0; n < fftSize; n++) {
        frameRe[n] = (input[inStart + n] || 0) * sqrtHann[n];
        frameIm[n] = 0;
      }

      var spec = fft(frameRe, frameIm);
      var halfBins = (fftSize >> 1) + 1;
      var specSnap = new Float32Array(Math.min(64, halfBins));

      for (var k = 0; k < fftSize; k++) {
        var re = spec.real[k];
        var im = spec.imag[k];
        mag[k] = Math.sqrt(re * re + im * im);
        phase[k] = Math.atan2(im, re);

        if (k < specSnap.length) {
          specSnap[k] = mag[k] / (fftSize * 0.25);
        }

        if (f === 0) {
          synthPhase[k] = phase[k];
        } else {
          var omega = (2 * Math.PI * k) / fftSize;
          var delta = phase[k] - prevPhase[k] - hopA * omega;
          var trueFreq = omega + wrapPhase(delta) / hopA;
          synthPhase[k] = wrapPhase(synthPhase[k] + hopS * trueFreq);
        }
        prevPhase[k] = phase[k];
      }

      // Optional simple peak phase-locking for sharper transients
      if (phaseLock && f > 0) {
        for (var pk = 2; pk < halfBins - 2; pk++) {
          if (mag[pk] > mag[pk - 1] && mag[pk] > mag[pk + 1]) {
            var lockShift = wrapPhase(synthPhase[pk] - phase[pk]);
            for (var nb = -1; nb <= 1; nb++) {
              if (nb !== 0) {
                var idx = pk + nb;
                var lockPh = wrapPhase(phase[idx] + lockShift);
                synthPhase[idx] = lockPh;
                if (idx > 0 && idx < fftSize >> 1) {
                  synthPhase[fftSize - idx] = -lockPh;
                }
              }
            }
          }
        }
      }

      spectrogram.push(specSnap);

      var synRe = new Float64Array(fftSize);
      var synIm = new Float64Array(fftSize);
      for (var s = 0; s < fftSize; s++) {
        synRe[s] = mag[s] * Math.cos(synthPhase[s]);
        synIm[s] = mag[s] * Math.sin(synthPhase[s]);
      }

      var timeFrame = ifft(synRe, synIm);
      for (var j = 0; j < fftSize; j++) {
        var wVal = sqrtHann[j];
        out[outStart + j] += timeFrame.real[j] * wVal;
        norm[outStart + j] += wVal * wVal;
      }
    }

    for (var o = 0; o < outLen; o++) {
      if (norm[o] > 1e-6) out[o] /= norm[o];
    }

    return {
      samples: out,
      spectrogram: spectrogram,
      hopA: hopA,
      hopS: hopS
    };
  }

  /**
   * Dual-Grain OLA (Overlap-Add) time-stretcher for instant A/B comparison.
   */
  function olaTimeStretch(input, options) {
    var opts = options || {};
    var grainSize = opts.fftSize || 1024;
    var hopS = grainSize >> 1;
    var stretch = clamp(opts.stretch || 1.0, 0.25, 4.0);
    var hopA = Math.max(1, Math.round(hopS / stretch));

    var hann = createHannWindow(grainSize);
    var numFrames = Math.max(1, Math.floor((input.length - grainSize) / hopA) + 1);
    var outLen = (numFrames - 1) * hopS + grainSize;
    var out = new Float32Array(outLen);
    var norm = new Float64Array(outLen);

    for (var f = 0; f < numFrames; f++) {
      var inStart = f * hopA;
      var outStart = f * hopS;
      for (var n = 0; n < grainSize; n++) {
        out[outStart + n] += (input[inStart + n] || 0) * hann[n];
        norm[outStart + n] += hann[n];
      }
    }
    for (var i = 0; i < outLen; i++) {
      if (norm[i] > 1e-6) out[i] /= norm[i];
    }
    return { samples: out, spectrogram: [], hopA: hopA, hopS: hopS };
  }

  function resampleLinear(input, ratio) {
    if (Math.abs(ratio - 1.0) < 1e-5) return input;
    var outLen = Math.max(1, Math.floor(input.length / ratio));
    var out = new Float32Array(outLen);
    for (var i = 0; i < outLen; i++) {
      var pos = i * ratio;
      var idx = Math.floor(pos);
      var frac = pos - idx;
      var a = input[idx] || 0;
      var b = input[Math.min(input.length - 1, idx + 1)] || 0;
      out[i] = a + (b - a) * frac;
    }
    return out;
  }

  /**
   * Independent Tempo Stretch (0.4x..2.0x) and Pitch Shift (-12..+12 semitones).
   */
  function processAudioBuffer(input, options) {
    var opts = options || {};
    var tempo = clamp(opts.tempo || 1.0, 0.4, 2.0);
    var semitones = clamp(opts.semitones || 0, -12, 12);
    var pitchRatio = Math.pow(2, semitones / 12);
    var stretch = (1 / tempo) * pitchRatio;

    var res =
      opts.mode === 'ola'
        ? olaTimeStretch(input, { fftSize: opts.fftSize || 1024, stretch: stretch })
        : phaseVocoderStretch(input, {
            fftSize: opts.fftSize || 1024,
            stretch: stretch,
            phaseLock: opts.phaseLock !== false
          });

    var finalSamples = resampleLinear(res.samples, pitchRatio);
    return {
      samples: finalSamples,
      spectrogram: res.spectrogram,
      hopA: res.hopA,
      hopS: res.hopS
    };
  }

  // =========================================================================
  // Procedural Source Generators & DSP Lab UI
  // =========================================================================

  function generateSourceWaveform(kind, sampleRate, durationSec) {
    var sr = sampleRate || 22050;
    var len = Math.floor(sr * (durationSec || 2.0));
    var out = new Float32Array(len);

    if (kind === 'percussive') {
      var stepLen = Math.floor(sr * 0.25);
      for (var n = 0; n < len; n++) {
        var local = n % stepLen;
        var t = local / sr;
        var beat = Math.floor(n / stepLen) % 4;
        var env = Math.exp(-t * (beat === 0 ? 14 : 26));
        var freq = beat === 0 ? 110 * Math.exp(-t * 18) + 45 : beat === 2 ? 220 : 880;
        var tone = Math.sin(2 * Math.PI * freq * t);
        var noise = beat !== 0 ? (Math.sin(n * 12.9898) * 43758.5453) % 1 : 0;
        out[n] = clamp((tone * 0.65 + noise * 0.35) * env * 0.75, -1, 1);
      }
      return out;
    }

    if (kind === 'chirp') {
      var phase = 0;
      for (var c = 0; c < len; c++) {
        var prog = c / len;
        var f = 140 + prog * 760;
        phase += (2 * Math.PI * f) / sr;
        out[c] = 0.5 * Math.sin(phase) + 0.25 * Math.sin(phase * 2) + 0.12 * Math.sin(phase * 3);
      }
      return out;
    }

    // Default: polyphonic synth arpeggio (Cmaj9)
    var notes = [261.63, 329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 329.63];
    var noteLen = Math.floor(len / notes.length);
    for (var i = 0; i < len; i++) {
      var idx = Math.min(notes.length - 1, Math.floor(i / noteLen));
      var nt = (i % noteLen) / sr;
      var env2 = Math.min(1, nt * 40) * Math.exp(-nt * 3.5);
      var f0 = notes[idx];
      out[i] =
        (0.55 * Math.sin(2 * Math.PI * f0 * nt) +
          0.25 * Math.sin(2 * Math.PI * f0 * 1.5 * nt) +
          0.18 * Math.sin(2 * Math.PI * f0 * 2.0 * nt)) *
        env2;
    }
    return out;
  }

  var modalEl = null;
  var audioCtx = null;

  var state = {
    sourceKind: 'arpeggio',
    mode: 'vocoder',
    fftSize: 1024,
    tempo: 1.0,
    semitones: 0,
    phaseLock: true,
    lastResult: null
  };

  function runAndRender() {
    var sr = 22050;
    var src = generateSourceWaveform(state.sourceKind, sr, 2.0);
    state.lastResult = processAudioBuffer(src, {
      mode: state.mode,
      fftSize: state.fftSize,
      tempo: state.tempo,
      semitones: state.semitones,
      phaseLock: state.phaseLock
    });
    renderCanvases();
  }

  function playProcessedAudio() {
    if (typeof window === 'undefined') return;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!state.lastResult) runAndRender();
    var sr = 22050;
    var samples = state.lastResult.samples;
    var buf = audioCtx.createBuffer(1, samples.length, sr);
    buf.getChannelData(0).set(samples);

    var src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);
    src.start();
  }

  function renderCanvases() {
    if (!modalEl || !state.lastResult) return;
    var specCanvas = modalEl.querySelector('#pv-spec-canvas');
    var grainCanvas = modalEl.querySelector('#pv-grain-canvas');

    if (specCanvas) {
      var ctx = specCanvas.getContext('2d');
      var w = specCanvas.width;
      var h = specCanvas.height;
      ctx.clearRect(0, 0, w, h);

      var frames = state.lastResult.spectrogram;
      if (frames.length > 0) {
        var colW = w / frames.length;
        var bins = frames[0].length;
        var rowH = h / bins;
        for (var x = 0; x < frames.length; x++) {
          for (var y = 0; y < bins; y++) {
            var mag = clamp(frames[x][y] * 2.2, 0, 1);
            var r = Math.round(mag * 255);
            var g = Math.round(Math.pow(mag, 1.5) * 200);
            var b = Math.round(40 + (1 - mag) * 140 * mag);
            ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
            ctx.fillRect(x * colW, h - (y + 1) * rowH, Math.ceil(colW), Math.ceil(rowH));
          }
        }
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '12px monospace';
        ctx.fillText('Dual-Grain OLA Time-Domain Mode Active', 20, h * 0.5);
      }
    }

    if (grainCanvas) {
      var gCtx = grainCanvas.getContext('2d');
      var gw = grainCanvas.width;
      var gh = grainCanvas.height;
      gCtx.clearRect(0, 0, gw, gh);

      var grainW = 110;
      var hopRatio = clamp(state.lastResult.hopS / Math.max(1, state.lastResult.hopA), 0.3, 2.5);
      var spacing = clamp(28 * hopRatio, 12, 65);
      for (var gx = 10; gx < gw - grainW; gx += spacing) {
        gCtx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        gCtx.lineWidth = 1.6;
        gCtx.beginPath();
        for (var i = 0; i <= grainW; i += 2) {
          var hannVal = 0.5 * (1 - Math.cos((2 * Math.PI * i) / grainW));
          var py = gh - 16 - hannVal * (gh - 34);
          if (i === 0) gCtx.moveTo(gx + i, py);
          else gCtx.lineTo(gx + i, py);
        }
        gCtx.stroke();
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'pv-modal';
    overlay.className = 'pv-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Web Audio Phase Vocoder and Granular Pitch-Shifter Lab');

    overlay.innerHTML =
      '<div class="pv-dialog">' +
        '<header class="pv-header">' +
          '<div>' +
            '<h2>STFT Phase Vocoder & Granular Pitch-Shifter Lab</h2>' +
            '<p class="pv-subtitle">Decoupled Tempo Stretch (0.4x-2.0x) and Pitch Shift (-12..+12 semitones)</p>' +
          '</div>' +
          '<button type="button" class="pv-close-btn" id="pv-close-btn">Close</button>' +
        '</header>' +
        '<div class="pv-body">' +
          '<aside class="pv-controls">' +
            '<div class="pv-group"><label class="pv-label">Source Buffer</label><select id="pv-source" class="pv-select"><option value="arpeggio">Polyphonic Synth Arpeggio</option><option value="percussive">Percussive Transient Loop</option><option value="chirp">Harmonic Chirp Sweep</option></select></div>' +
            '<div class="pv-group"><label class="pv-label">DSP Engine</label><select id="pv-mode" class="pv-select"><option value="vocoder">STFT Phase Vocoder</option><option value="ola">Dual-Grain OLA</option></select></div>' +
            '<div class="pv-group"><label class="pv-label">FFT Frame Size</label><select id="pv-fft" class="pv-select"><option value="512">512</option><option value="1024" selected>1024</option><option value="2048">2048</option></select></div>' +
            '<div class="pv-group"><label class="pv-label">Tempo Stretch (<span id="pv-tempo-val">1.00x</span>)</label><input id="pv-tempo" type="range" min="0.4" max="2.0" step="0.05" value="1.0"></div>' +
            '<div class="pv-group"><label class="pv-label">Pitch Shift (<span id="pv-pitch-val">0 st</span>)</label><input id="pv-pitch" type="range" min="-12" max="12" step="1" value="0"></div>' +
            '<label class="pv-check"><input type="checkbox" id="pv-phaselock" checked> Peak Phase-Locking</label>' +
            '<button type="button" class="pv-btn pv-btn-accent" id="pv-play-btn">Process & Play</button>' +
          '</aside>' +
          '<div class="pv-scopes">' +
            '<div class="pv-scope-card"><h3>STFT Magnitude Spectrogram</h3><canvas id="pv-spec-canvas" width="480" height="200"></canvas></div>' +
            '<div class="pv-scope-card"><h3>Overlapping Hann Grain Envelopes</h3><canvas id="pv-grain-canvas" width="480" height="140"></canvas></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#pv-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#pv-source').addEventListener('change', function () {
      state.sourceKind = this.value;
      runAndRender();
    });
    overlay.querySelector('#pv-mode').addEventListener('change', function () {
      state.mode = this.value;
      runAndRender();
    });
    overlay.querySelector('#pv-fft').addEventListener('change', function () {
      state.fftSize = parseInt(this.value, 10);
      runAndRender();
    });
    overlay.querySelector('#pv-tempo').addEventListener('input', function () {
      state.tempo = parseFloat(this.value);
      overlay.querySelector('#pv-tempo-val').textContent = state.tempo.toFixed(2) + 'x';
      runAndRender();
    });
    overlay.querySelector('#pv-pitch').addEventListener('input', function () {
      state.semitones = parseInt(this.value, 10);
      overlay.querySelector('#pv-pitch-val').textContent = (state.semitones >= 0 ? '+' : '') + state.semitones + ' st';
      runAndRender();
    });
    overlay.querySelector('#pv-phaselock').addEventListener('change', function () {
      state.phaseLock = this.checked;
      runAndRender();
    });
    overlay.querySelector('#pv-play-btn').addEventListener('click', function () {
      runAndRender();
      playProcessedAudio();
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    runAndRender();
    overlay.classList.add('is-open');
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('pv-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'pv-trigger-btn';
    btn.type = 'button';
    btn.className = 'pv-nav-btn';
    btn.setAttribute('aria-label', 'Open Phase Vocoder and Pitch-Shifter Lab');
    btn.setAttribute('title', 'Phase Vocoder DSP Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M2 12h3l2-6 4 12 3-8 2 4h6"></path>' +
      '</svg>';
    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    wrapPhase: wrapPhase,
    createHannWindow: createHannWindow,
    fft: fft,
    ifft: ifft,
    phaseVocoderStretch: phaseVocoderStretch,
    olaTimeStretch: olaTimeStretch,
    processAudioBuffer: processAudioBuffer,
    generateSourceWaveform: generateSourceWaveform,
    openModal: openModal,
    closeModal: closeModal
  };
});
