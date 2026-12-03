/**
 * ArcadeVerse - Dual-Tone DTMF Telephony Keypad Synthesizer & Goertzel Frequency Decoder
 * Architectural Implementation for Issue #1803
 *
 * - Canonical ITU-T Q.23 4x4 DTMF frequency matrix synthesizer with optional AWGN Gaussian
 *   line noise (SNR dB) and 60Hz hum injection.
 * - Pure-JS Goertzel single-bin DFT bank across all 8 DTMF frequencies (697..941 Hz, 1209..1633 Hz)
 *   with 2nd-harmonic speech immunity, twist ratio check, and silence/noise rejection.
 * - Retro telecom test rig UI with tactile 4x4 keypad, Batch Sequence Dialer, Dual-Sine
 *   Oscilloscope, 8-Bar Goertzel Energy Meter, and decoded dial-string readout.
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external DSP libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDtmfGoertzelLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROW_FREQS = [697, 770, 852, 941];
  var COL_FREQS = [1209, 1336, 1477, 1633];

  var KEY_MATRIX = [
    ['1', '2', '3', 'A'],
    ['4', '5', '6', 'B'],
    ['7', '8', '9', 'C'],
    ['*', '0', '#', 'D']
  ];

  var DIGIT_TO_PAIR = {};
  for (var r = 0; r < 4; r++) {
    for (var c = 0; c < 4; c++) {
      DIGIT_TO_PAIR[KEY_MATRIX[r][c]] = {
        digit: KEY_MATRIX[r][c],
        row: r,
        col: c,
        fLow: ROW_FREQS[r],
        fHigh: COL_FREQS[c]
      };
    }
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function createRng(seed) {
    var s = (seed >>> 0) || 1803;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function gaussianSample(rng) {
    var u1 = Math.max(1e-7, rng());
    var u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  /**
   * Synthesizes a single DTMF digit sample block with optional AWGN noise (snrDb) & 60Hz hum.
   */
  function synthesizeDtmfBlock(digit, options) {
    var opts = options || {};
    var sr = opts.sampleRate || 8000;
    var N = opts.blockSize || 400;
    var ampLow = Number.isFinite(opts.ampLow) ? opts.ampLow : 0.5;
    var ampHigh = Number.isFinite(opts.ampHigh) ? opts.ampHigh : 0.5;
    var snrDb = Number.isFinite(opts.snrDb) ? opts.snrDb : Infinity;
    var humAmp = Number.isFinite(opts.humAmp) ? opts.humAmp : 0;
    var rng = createRng(opts.seed || 42);

    var pair = DIGIT_TO_PAIR[String(digit).toUpperCase()];
    var out = new Float32Array(N);
    var sigPower = 0;

    for (var n = 0; n < N; n++) {
      var t = n / sr;
      var val = 0;
      if (pair) {
        val =
          ampLow * Math.sin(2 * Math.PI * pair.fLow * t) +
          ampHigh * Math.sin(2 * Math.PI * pair.fHigh * t);
      }
      if (humAmp > 0) {
        val += humAmp * Math.sin(2 * Math.PI * 60 * t);
      }
      out[n] = val;
      sigPower += val * val;
    }

    if (Number.isFinite(snrDb) && sigPower > 0) {
      var meanSigPower = sigPower / N;
      var noisePower = meanSigPower / Math.pow(10, snrDb / 10);
      var noiseStd = Math.sqrt(noisePower);
      for (var k = 0; k < N; k++) {
        out[k] += gaussianSample(rng) * noiseStd;
      }
    }

    return out;
  }

  /**
   * Computes normalized Goertzel DFT power at `targetFreq` for `samples`.
   */
  function goertzelPower(samples, sampleRate, targetFreq) {
    var N = samples.length;
    if (N === 0) return 0;
    var omega = (2 * Math.PI * targetFreq) / sampleRate;
    var coeff = 2 * Math.cos(omega);
    var q1 = 0;
    var q2 = 0;

    for (var i = 0; i < N; i++) {
      var q0 = coeff * q1 - q2 + samples[i];
      q2 = q1;
      q1 = q0;
    }

    var magSq = q1 * q1 + q2 * q2 - coeff * q1 * q2;
    return Math.max(0, magSq) / (N * N * 0.25);
  }

  /**
   * Decodes a sample block using the 8-bin Goertzel bank + twist, 2nd-harmonic, and SNR checks.
   */
  function decodeDtmfBlock(samples, sampleRate) {
    var sr = sampleRate || 8000;
    var N = samples.length;
    var totalEnergy = 0;
    for (var i = 0; i < N; i++) {
      totalEnergy += samples[i] * samples[i];
    }
    var rms = N > 0 ? Math.sqrt(totalEnergy / N) : 0;

    var rowEnergies = [];
    var colEnergies = [];
    for (var r = 0; r < 4; r++) {
      rowEnergies.push(goertzelPower(samples, sr, ROW_FREQS[r]));
    }
    for (var c = 0; c < 4; c++) {
      colEnergies.push(goertzelPower(samples, sr, COL_FREQS[c]));
    }

    if (rms < 0.03) {
      return {
        valid: false,
        digit: null,
        reason: 'SILENCE',
        rowEnergies: rowEnergies,
        colEnergies: colEnergies,
        twistDb: 0
      };
    }

    function topTwo(arr) {
      var bestIdx = 0;
      var bestVal = arr[0];
      var secondVal = 0;
      for (var idx = 1; idx < arr.length; idx++) {
        if (arr[idx] > bestVal) {
          secondVal = bestVal;
          bestVal = arr[idx];
          bestIdx = idx;
        } else if (arr[idx] > secondVal) {
          secondVal = arr[idx];
        }
      }
      return { idx: bestIdx, best: bestVal, second: secondVal };
    }

    var rowTop = topTwo(rowEnergies);
    var colTop = topTwo(colEnergies);

    // Total signal energy concentration check (rejects broadband white noise)
    var meanPower = totalEnergy / N;
    var pairPower = (rowTop.best + colTop.best) * 0.5;
    if (pairPower < meanPower * 0.32) {
      return {
        valid: false,
        digit: null,
        reason: 'LOW_SNR_NOISE',
        rowEnergies: rowEnergies,
        colEnergies: colEnergies,
        twistDb: 0
      };
    }

    // Peak dominance check
    if (rowTop.best < rowTop.second * 2.2 || colTop.best < colTop.second * 2.2) {
      return {
        valid: false,
        digit: null,
        reason: 'AMBIGUOUS_PEAK',
        rowEnergies: rowEnergies,
        colEnergies: colEnergies,
        twistDb: 0
      };
    }

    // Twist check (dB ratio between high and low tones)
    var twistDb = 10 * Math.log10((colTop.best + 1e-12) / (rowTop.best + 1e-12));
    if (twistDb < -8.0 || twistDb > 10.0) {
      return {
        valid: false,
        digit: null,
        reason: 'TWIST_REJECTED',
        rowEnergies: rowEnergies,
        colEnergies: colEnergies,
        twistDb: twistDb
      };
    }

    // 2nd-harmonic speech immunity check
    var h2Row = goertzelPower(samples, sr, ROW_FREQS[rowTop.idx] * 2);
    var h2Col = goertzelPower(samples, sr, COL_FREQS[colTop.idx] * 2);
    if (h2Row > rowTop.best * 0.45 || h2Col > colTop.best * 0.45) {
      return {
        valid: false,
        digit: null,
        reason: 'HARMONIC_REJECTED',
        rowEnergies: rowEnergies,
        colEnergies: colEnergies,
        twistDb: twistDb
      };
    }

    return {
      valid: true,
      digit: KEY_MATRIX[rowTop.idx][colTop.idx],
      reason: 'OK',
      rowFreq: ROW_FREQS[rowTop.idx],
      colFreq: COL_FREQS[colTop.idx],
      rowIdx: rowTop.idx,
      colIdx: colTop.idx,
      rowEnergies: rowEnergies,
      colEnergies: colEnergies,
      twistDb: twistDb
    };
  }

  // =========================================================================
  // Web Audio DTMF Synthesizer & Telecom Test Rig UI
  // =========================================================================

  var modalEl = null;
  var audioCtx = null;

  var state = {
    snrDb: 40, // >= 38 treated as clean
    humEnabled: false,
    decodedLog: '',
    lastSamples: new Float32Array(400),
    lastDecode: null
  };

  function ensureAudio() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playDigitTone(digit, durationSec) {
    var pair = DIGIT_TO_PAIR[String(digit).toUpperCase()];
    if (!pair) return;

    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      var dur = durationSec || 0.14;
      var gain = ctx.createGain();
      var oscLow = ctx.createOscillator();
      var oscHigh = ctx.createOscillator();

      oscLow.type = 'sine';
      oscHigh.type = 'sine';
      oscLow.frequency.setValueAtTime(pair.fLow, now);
      oscHigh.frequency.setValueAtTime(pair.fHigh, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      gain.gain.setValueAtTime(0.14, now + dur - 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      oscLow.connect(gain);
      oscHigh.connect(gain);
      gain.connect(ctx.destination);

      oscLow.start(now);
      oscHigh.start(now);
      oscLow.stop(now + dur + 0.01);
      oscHigh.stop(now + dur + 0.01);
    }

    var snr = state.snrDb >= 38 ? Infinity : state.snrDb;
    var samples = synthesizeDtmfBlock(pair.digit, {
      sampleRate: 8000,
      blockSize: 400,
      snrDb: snr,
      humAmp: state.humEnabled ? 0.18 : 0,
      seed: Math.floor(Math.random() * 100000)
    });
    var decoded = decodeDtmfBlock(samples, 8000);
    state.lastSamples = samples;
    state.lastDecode = decoded;
    if (decoded.valid && decoded.digit) {
      state.decodedLog += decoded.digit;
    }
    renderDiagnostics();
  }

  function renderDiagnostics() {
    if (!modalEl) return;
    var oscCanvas = modalEl.querySelector('#dtmf-osc-canvas');
    var specCanvas = modalEl.querySelector('#dtmf-spec-canvas');
    var readoutEl = modalEl.querySelector('#dtmf-readout');
    var statusEl = modalEl.querySelector('#dtmf-status-badge');

    if (readoutEl) readoutEl.textContent = state.decodedLog || '(dial digits)';
    if (statusEl && state.lastDecode) {
      statusEl.textContent = state.lastDecode.valid
        ? 'Decoded: ' + state.lastDecode.digit + ' (' + state.lastDecode.rowFreq + ' + ' + state.lastDecode.colFreq + ' Hz)'
        : 'Rejected: ' + state.lastDecode.reason;
    }

    if (oscCanvas) {
      var oCtx = oscCanvas.getContext('2d');
      var w = oscCanvas.width;
      var h = oscCanvas.height;
      oCtx.clearRect(0, 0, w, h);

      oCtx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      oCtx.beginPath();
      oCtx.moveTo(0, h * 0.5);
      oCtx.lineTo(w, h * 0.5);
      oCtx.stroke();

      oCtx.strokeStyle = '#34d399';
      oCtx.lineWidth = 1.6;
      oCtx.beginPath();
      var viewLen = Math.min(200, state.lastSamples.length);
      for (var i = 0; i < viewLen; i++) {
        var x = (i / Math.max(1, viewLen - 1)) * w;
        var y = h * 0.5 - clamp(state.lastSamples[i], -1.8, 1.8) * (h * 0.25);
        if (i === 0) oCtx.moveTo(x, y);
        else oCtx.lineTo(x, y);
      }
      oCtx.stroke();
    }

    if (specCanvas) {
      var sCtx = specCanvas.getContext('2d');
      var sw = specCanvas.width;
      var sh = specCanvas.height;
      sCtx.clearRect(0, 0, sw, sh);

      var allFreqs = ROW_FREQS.concat(COL_FREQS);
      var energies = state.lastDecode
        ? state.lastDecode.rowEnergies.concat(state.lastDecode.colEnergies)
        : [0, 0, 0, 0, 0, 0, 0, 0];
      var slotW = sw / 8;

      for (var b = 0; b < 8; b++) {
        var norm = clamp(energies[b] / 0.35, 0, 1);
        var barH = Math.max(3, norm * (sh - 40));
        var bx = b * slotW + 8;
        var bw = slotW - 16;
        var by = sh - 22 - barH;
        var isHit =
          state.lastDecode &&
          state.lastDecode.valid &&
          (b === state.lastDecode.rowIdx || b === 4 + state.lastDecode.colIdx);
        sCtx.fillStyle = isHit ? '#22d3ee' : b < 4 ? '#f59e0b' : '#818cf8';
        sCtx.fillRect(bx, by, bw, barH);

        sCtx.fillStyle = '#cbd5e1';
        sCtx.font = '10px monospace';
        sCtx.textAlign = 'center';
        sCtx.fillText(String(allFreqs[b]), bx + bw * 0.5, sh - 6);
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'dtmf-modal';
    overlay.className = 'dtmf-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Dual-Tone DTMF Synthesizer and Goertzel Decoder');

    var keypadHtml = '';
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        var key = KEY_MATRIX[r][c];
        keypadHtml +=
          '<button type="button" class="dtmf-key" data-digit="' + key + '">' +
            '<strong>' + key + '</strong>' +
            '<span>' + ROW_FREQS[r] + '+' + COL_FREQS[c] + '</span>' +
          '</button>';
      }
    }

    overlay.innerHTML =
      '<div class="dtmf-dialog">' +
        '<header class="dtmf-header">' +
          '<div>' +
            '<h2>DTMF Telephony Synthesizer & Goertzel DSP Decoder</h2>' +
            '<p class="dtmf-subtitle">ITU-T Q.23 dual-tone matrix with 8-bin Goertzel bank, twist check & AWGN noise test</p>' +
          '</div>' +
          '<button type="button" class="dtmf-close-btn" id="dtmf-close-btn">Close</button>' +
        '</header>' +
        '<div class="dtmf-body">' +
          '<div class="dtmf-left">' +
            '<div class="dtmf-readout-wrap">' +
              '<div class="dtmf-readout" id="dtmf-readout">(dial digits)</div>' +
              '<button type="button" class="dtmf-btn" id="dtmf-clear-btn">Clear</button>' +
            '</div>' +
            '<div class="dtmf-keypad">' + keypadHtml + '</div>' +
            '<div class="dtmf-batch">' +
              '<input id="dtmf-batch-input" type="text" class="dtmf-input" value="18005552368#" maxlength="24" aria-label="Batch sequence">' +
              '<button type="button" class="dtmf-btn dtmf-btn-accent" id="dtmf-dial-btn">Dial Sequence</button>' +
            '</div>' +
            '<div class="dtmf-noise-controls">' +
              '<label class="dtmf-label">Line SNR (<span id="dtmf-snr-val">Clean</span>)</label>' +
              '<input id="dtmf-snr-slider" type="range" min="4" max="40" step="2" value="40">' +
              '<label class="dtmf-check"><input type="checkbox" id="dtmf-hum-toggle"> Inject 60Hz Line Hum</label>' +
            '</div>' +
          '</div>' +
          '<div class="dtmf-right">' +
            '<div class="dtmf-status" id="dtmf-status-badge">Ready</div>' +
            '<div class="dtmf-scope-card"><h3>Dual-Sine Time-Domain Oscilloscope</h3><canvas id="dtmf-osc-canvas" width="440" height="170"></canvas></div>' +
            '<div class="dtmf-scope-card"><h3>8-Bin Goertzel Energy Spectrum (Hz)</h3><canvas id="dtmf-spec-canvas" width="440" height="190"></canvas></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#dtmf-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var keys = overlay.querySelectorAll('[data-digit]');
    for (var i = 0; i < keys.length; i++) {
      keys[i].addEventListener('click', function () {
        playDigitTone(this.getAttribute('data-digit'), 0.14);
      });
    }

    overlay.querySelector('#dtmf-clear-btn').addEventListener('click', function () {
      state.decodedLog = '';
      renderDiagnostics();
    });

    overlay.querySelector('#dtmf-snr-slider').addEventListener('input', function () {
      state.snrDb = parseInt(this.value, 10);
      overlay.querySelector('#dtmf-snr-val').textContent =
        state.snrDb >= 38 ? 'Clean' : state.snrDb + ' dB';
    });

    overlay.querySelector('#dtmf-hum-toggle').addEventListener('change', function () {
      state.humEnabled = this.checked;
    });

    overlay.querySelector('#dtmf-dial-btn').addEventListener('click', function () {
      var seq = overlay.querySelector('#dtmf-batch-input').value.toUpperCase();
      var chars = seq.split('').filter(function (ch) { return Boolean(DIGIT_TO_PAIR[ch]); });
      chars.forEach(function (ch, idx) {
        window.setTimeout(function () {
          playDigitTone(ch, 0.12);
        }, idx * 170);
      });
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
    renderDiagnostics();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('dtmf-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'dtmf-trigger-btn';
    btn.type = 'button';
    btn.className = 'dtmf-nav-btn';
    btn.setAttribute('aria-label', 'Open DTMF Synthesizer and Goertzel Decoder');
    btn.setAttribute('title', 'DTMF Goertzel Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="4" y="3" width="16" height="18" rx="3"></rect>' +
      '<circle cx="9" cy="8" r="1"></circle><circle cx="15" cy="8" r="1"></circle>' +
      '<circle cx="9" cy="13" r="1"></circle><circle cx="15" cy="13" r="1"></circle>' +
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
    ROW_FREQS: ROW_FREQS,
    COL_FREQS: COL_FREQS,
    KEY_MATRIX: KEY_MATRIX,
    DIGIT_TO_PAIR: DIGIT_TO_PAIR,
    synthesizeDtmfBlock: synthesizeDtmfBlock,
    goertzelPower: goertzelPower,
    decodeDtmfBlock: decodeDtmfBlock,
    openModal: openModal,
    closeModal: closeModal
  };
});
