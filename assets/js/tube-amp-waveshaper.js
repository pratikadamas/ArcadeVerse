/**
 * ArcadeVerse - Nonlinear Vacuum-Tube Amp Waveshaper, Passive Tone Stack & Cabinet Simulator
 * Architectural Implementation for Issue #1804
 *
 * - Switchable WaveShaper transfer curves: Triode (asymmetric tanh + DC bias),
 *   Symmetric Soft Diode Clip, Hard Pentode Fuzz, and Class-A Warmth, with 1x/2x/4x oversampling.
 * - Full signal chain: Preamp Drive -> WaveShaper -> DC Blocker -> FMV Bass/Mid/Treble Tone Stack
 *   -> Master Presence -> Speaker Cabinet Resonance Low-Pass, fed by a Karplus-Strong string synth.
 * - Twin Canvas diagnostics: (1) V_in -> V_out Transfer Curve + Sine Distortion Viewer,
 *   and (2) DFT Harmonic Distortion Analyzer (THD %, Even H2/H4 vs Odd H3/H5).
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external DSP libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTubeAmpWaveshaper = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function evalTransferSample(x, curveType, drive) {
    var d = clamp(drive || 4.0, 0.5, 25.0);
    if (curveType === 'diode') {
      var normD = Math.tanh(d) || 1;
      return Math.tanh(d * x) / normD;
    }
    if (curveType === 'pentode') {
      var biased = x + 0.14;
      var y = biased >= 0 ? Math.tanh(d * 1.45 * biased) : Math.tanh(d * 0.9 * biased);
      var zero = Math.tanh(d * 1.45 * 0.14);
      return clamp(y - zero, -1, 1);
    }
    if (curveType === 'classA') {
      var warm = x + 0.28 * x * x;
      return clamp(Math.tanh(d * 0.65 * warm) / (Math.tanh(d * 0.65) || 1), -1, 1);
    }
    // Default: 'triode' — asymmetric tube saturation with grid bias
    var bias = 0.22;
    var pos = Math.tanh(d * (x + bias)) - Math.tanh(d * bias);
    var neg = Math.tanh(d * 0.68 * (x + bias)) - Math.tanh(d * 0.68 * bias);
    var raw = x >= 0 ? pos : neg;
    return clamp(raw * 1.1, -1, 1);
  }

  function buildTransferCurve(curveType, drive, sampleCount) {
    var n = sampleCount || 2048;
    var curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      curve[i] = evalTransferSample(x, curveType, drive);
    }
    return curve;
  }

  function applyCurveToSample(x, curve) {
    var n = curve.length;
    var norm = clamp((x + 1) * 0.5, 0, 1) * (n - 1);
    var idx = Math.floor(norm);
    var frac = norm - idx;
    var a = curve[idx];
    var b = curve[Math.min(n - 1, idx + 1)];
    return a + (b - a) * frac;
  }

  function removeDCOffset(samples) {
    var n = samples.length;
    if (n === 0) return new Float32Array(0);
    var out = new Float32Array(n);
    var sum = 0;
    for (var i = 0; i < n; i++) sum += samples[i];
    var mean = sum / n;
    for (var j = 0; j < n; j++) out[j] = samples[j] - mean;
    return out;
  }

  /**
   * Probes harmonic spectrum H1..H5 and THD % via exact DFT on a pure unit sine input.
   */
  function analyzeHarmonicsDFT(curveType, drive, fftSize) {
    var N = fftSize || 256;
    var curve = buildTransferCurve(curveType, drive, 2048);
    var rawOut = new Float32Array(N);
    for (var n = 0; n < N; n++) {
      var x = Math.sin((2 * Math.PI * n) / N);
      rawOut[n] = applyCurveToSample(x, curve);
    }
    var signal = removeDCOffset(rawOut);

    var harmonics = [];
    for (var k = 1; k <= 5; k++) {
      var re = 0;
      var im = 0;
      for (var i = 0; i < N; i++) {
        var ang = (2 * Math.PI * k * i) / N;
        re += signal[i] * Math.cos(ang);
        im -= signal[i] * Math.sin(ang);
      }
      var mag = (2 / N) * Math.sqrt(re * re + im * im);
      harmonics.push(mag);
    }

    var h1 = Math.max(harmonics[0], 1e-6);
    var distSq =
      harmonics[1] * harmonics[1] +
      harmonics[2] * harmonics[2] +
      harmonics[3] * harmonics[3] +
      harmonics[4] * harmonics[4];
    var thdPct = (Math.sqrt(distSq) / h1) * 100;

    return {
      h1: harmonics[0],
      h2: harmonics[1],
      h3: harmonics[2],
      h4: harmonics[3],
      h5: harmonics[4],
      h2Ratio: harmonics[1] / h1,
      h3Ratio: harmonics[2] / h1,
      thdPct: thdPct,
      signal: signal
    };
  }

  function computeToneStackGains(bass, mid, treble, presence) {
    return {
      bassDb: (clamp(bass, 0, 10) - 5) * 2.4,
      midDb: (clamp(mid, 0, 10) - 5) * 2.2,
      trebleDb: (clamp(treble, 0, 10) - 5) * 2.4,
      presenceDb: (clamp(presence, 0, 10) - 5) * 1.6
    };
  }

  /**
   * Generates a Karplus-Strong plucked string waveform buffer.
   */
  function generateKarplusStrongBuffer(freqHz, durationSec, sampleRate) {
    var sr = sampleRate || 44100;
    var len = Math.floor(sr * (durationSec || 1.6));
    var out = new Float32Array(len);
    var delayLen = Math.max(8, Math.round(sr / freqHz));
    var ring = new Float32Array(delayLen);

    var seed = Math.round(freqHz * 100);
    for (var i = 0; i < delayLen; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      ring[i] = (seed / 4294967296) * 2 - 1;
    }

    var ptr = 0;
    for (var n = 0; n < len; n++) {
      var cur = ring[ptr];
      var next = ring[(ptr + 1) % delayLen];
      var avg = 0.996 * 0.5 * (cur + next);
      ring[ptr] = avg;
      out[n] = cur * 0.75;
      ptr = (ptr + 1) % delayLen;
    }
    return out;
  }

  // =========================================================================
  // Web Audio Chain & Vintage Faceplate Studio UI
  // =========================================================================

  var modalEl = null;
  var audioCtx = null;
  var chain = null;

  var state = {
    curveType: 'triode',
    drive: 6.5,
    oversample: '4x',
    bass: 6.0,
    mid: 5.0,
    treble: 6.5,
    presence: 5.5,
    master: 0.65
  };

  function ensureAudioChain() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!chain) {
      var preamp = audioCtx.createGain();
      var shaper = audioCtx.createWaveShaper();
      var dcBlocker = audioCtx.createBiquadFilter();
      dcBlocker.type = 'highpass';
      dcBlocker.frequency.value = 22;

      var bassF = audioCtx.createBiquadFilter();
      bassF.type = 'lowshelf';
      bassF.frequency.value = 110;

      var midF = audioCtx.createBiquadFilter();
      midF.type = 'peaking';
      midF.frequency.value = 650;
      midF.Q.value = 1.1;

      var trebleF = audioCtx.createBiquadFilter();
      trebleF.type = 'highshelf';
      trebleF.frequency.value = 3200;

      var presenceF = audioCtx.createBiquadFilter();
      presenceF.type = 'peaking';
      presenceF.frequency.value = 4800;
      presenceF.Q.value = 0.8;

      var cabLp = audioCtx.createBiquadFilter();
      cabLp.type = 'lowpass';
      cabLp.frequency.value = 4200;
      cabLp.Q.value = 1.6;

      var masterGain = audioCtx.createGain();

      preamp.connect(shaper);
      shaper.connect(dcBlocker);
      dcBlocker.connect(bassF);
      bassF.connect(midF);
      midF.connect(trebleF);
      trebleF.connect(presenceF);
      presenceF.connect(cabLp);
      cabLp.connect(masterGain);
      masterGain.connect(audioCtx.destination);

      chain = {
        preamp: preamp,
        shaper: shaper,
        bass: bassF,
        mid: midF,
        treble: trebleF,
        presence: presenceF,
        cabLp: cabLp,
        master: masterGain
      };
    }

    syncAudioChain();
    return chain;
  }

  function syncAudioChain() {
    if (!chain || !audioCtx) return;
    chain.preamp.gain.setValueAtTime(0.4 + state.drive * 0.12, audioCtx.currentTime);
    chain.shaper.curve = buildTransferCurve(state.curveType, state.drive, 2048);
    chain.shaper.oversample = state.oversample;

    var gains = computeToneStackGains(state.bass, state.mid, state.treble, state.presence);
    chain.bass.gain.setValueAtTime(gains.bassDb, audioCtx.currentTime);
    chain.mid.gain.setValueAtTime(gains.midDb, audioCtx.currentTime);
    chain.treble.gain.setValueAtTime(gains.trebleDb, audioCtx.currentTime);
    chain.presence.gain.setValueAtTime(gains.presenceDb, audioCtx.currentTime);
    chain.master.gain.setValueAtTime(state.master * 0.5, audioCtx.currentTime);
  }

  function triggerStringPluck(freqHz, delaySec) {
    var c = ensureAudioChain();
    if (!c || !audioCtx) return;
    var sr = audioCtx.sampleRate;
    var samples = generateKarplusStrongBuffer(freqHz, 1.5, sr);
    var buf = audioCtx.createBuffer(1, samples.length, sr);
    buf.getChannelData(0).set(samples);
    var src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(c.preamp);
    src.start(audioCtx.currentTime + (delaySec || 0));
  }

  function renderDiagnostics() {
    if (!modalEl) return;
    var waveCanvas = modalEl.querySelector('#ta-wave-canvas');
    var harmCanvas = modalEl.querySelector('#ta-harm-canvas');
    var thdEl = modalEl.querySelector('#ta-thd-val');
    var curve = buildTransferCurve(state.curveType, state.drive, 2048);
    var analysis = analyzeHarmonicsDFT(state.curveType, state.drive, 256);

    if (thdEl) thdEl.textContent = analysis.thdPct.toFixed(1) + '%';

    if (waveCanvas) {
      var ctx = waveCanvas.getContext('2d');
      var w = waveCanvas.width;
      var h = waveCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Axes
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();

      // Input sine (dashed slate)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (var ix = 0; ix < w; ix++) {
        var ang = (ix / w) * Math.PI * 2;
        var sy = h * 0.5 - Math.sin(ang) * (h * 0.36);
        if (ix === 0) ctx.moveTo(ix, sy);
        else ctx.lineTo(ix, sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Transfer characteristic V_in -> V_out (amber)
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var tx = 0; tx < w; tx++) {
        var vx = (tx / (w - 1)) * 2 - 1;
        var vy = applyCurveToSample(vx, curve);
        var py = h * 0.5 - vy * (h * 0.42);
        if (tx === 0) ctx.moveTo(tx, py);
        else ctx.lineTo(tx, py);
      }
      ctx.stroke();

      // Output distorted sine (cyan)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (var ox = 0; ox < analysis.signal.length; ox++) {
        var px = (ox / (analysis.signal.length - 1)) * w;
        var oy = h * 0.5 - analysis.signal[ox] * (h * 0.36);
        if (ox === 0) ctx.moveTo(px, oy);
        else ctx.lineTo(px, oy);
      }
      ctx.stroke();
    }

    if (harmCanvas) {
      var hCtx = harmCanvas.getContext('2d');
      var hw = harmCanvas.width;
      var hh = harmCanvas.height;
      hCtx.clearRect(0, 0, hw, hh);

      var bars = [
        { label: 'H1', val: analysis.h1, color: '#94a3b8' },
        { label: 'H2 (Even)', val: analysis.h2, color: '#f59e0b' },
        { label: 'H3 (Odd)', val: analysis.h3, color: '#38bdf8' },
        { label: 'H4 (Even)', val: analysis.h4, color: '#f59e0b' },
        { label: 'H5 (Odd)', val: analysis.h5, color: '#38bdf8' }
      ];
      var maxBar = Math.max(analysis.h1, 0.25);
      var slotW = hw / bars.length;

      for (var b = 0; b < bars.length; b++) {
        var barH = clamp((bars[b].val / maxBar) * (hh - 42), 2, hh - 42);
        var bx = b * slotW + 14;
        var bw = slotW - 28;
        var by = hh - 24 - barH;
        hCtx.fillStyle = bars[b].color;
        hCtx.fillRect(bx, by, bw, barH);
        hCtx.fillStyle = '#cbd5e1';
        hCtx.font = '10px monospace';
        hCtx.textAlign = 'center';
        hCtx.fillText(bars[b].label, bx + bw * 0.5, hh - 8);
      }
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'ta-modal';
    overlay.className = 'ta-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Vacuum-Tube Amp Waveshaper and Cabinet Simulator');

    overlay.innerHTML =
      '<div class="ta-dialog">' +
        '<header class="ta-header">' +
          '<div class="ta-title-wrap">' +
            '<span class="ta-tube-glow" id="ta-tube-glow" aria-hidden="true"></span>' +
            '<div>' +
              '<h2>Vacuum-Tube Amp Waveshaper & FMV Tone Stack</h2>' +
              '<p class="ta-subtitle">Asymmetric triode saturation, oversampling, cabinet resonance & Karplus-Strong pluck synth</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="ta-close-btn" id="ta-close-btn">Close</button>' +
        '</header>' +
        '<div class="ta-faceplate">' +
          '<div class="ta-knobs">' +
            '<div class="ta-group">' +
              '<label class="ta-label" for="ta-curve-select">Tube Topology</label>' +
              '<select id="ta-curve-select" class="ta-select">' +
                '<option value="triode">Triode (Asymmetric Even+Odd)</option>' +
                '<option value="diode">Soft Diode (Symmetric Odd)</option>' +
                '<option value="pentode">Hard Pentode Fuzz</option>' +
                '<option value="classA">Class-A Warmth</option>' +
              '</select>' +
            '</div>' +
            '<div class="ta-group">' +
              '<label class="ta-label" for="ta-oversample-select">Oversampling</label>' +
              '<select id="ta-oversample-select" class="ta-select">' +
                '<option value="none">1x (Raw Aliasing)</option>' +
                '<option value="2x">2x Oversample</option>' +
                '<option value="4x" selected>4x Oversample</option>' +
              '</select>' +
            '</div>' +
            '<div class="ta-group"><label class="ta-label">Drive (<span id="ta-drive-val">6.5</span>)</label><input id="ta-drive" type="range" min="1" max="20" step="0.5" value="6.5"></div>' +
            '<div class="ta-group"><label class="ta-label">Bass (<span id="ta-bass-val">6.0</span>)</label><input id="ta-bass" type="range" min="0" max="10" step="0.5" value="6.0"></div>' +
            '<div class="ta-group"><label class="ta-label">Mid (<span id="ta-mid-val">5.0</span>)</label><input id="ta-mid" type="range" min="0" max="10" step="0.5" value="5.0"></div>' +
            '<div class="ta-group"><label class="ta-label">Treble (<span id="ta-treble-val">6.5</span>)</label><input id="ta-treble" type="range" min="0" max="10" step="0.5" value="6.5"></div>' +
            '<div class="ta-group"><label class="ta-label">Presence (<span id="ta-pres-val">5.5</span>)</label><input id="ta-pres" type="range" min="0" max="10" step="0.5" value="5.5"></div>' +
          '</div>' +
          '<div class="ta-strings">' +
            '<span class="ta-label">Karplus-Strong Pluck & Strum:</span>' +
            '<button type="button" class="ta-btn" data-note="82.41">E2</button>' +
            '<button type="button" class="ta-btn" data-note="110.0">A2</button>' +
            '<button type="button" class="ta-btn" data-note="146.83">D3</button>' +
            '<button type="button" class="ta-btn" data-note="196.0">G3</button>' +
            '<button type="button" class="ta-btn" data-note="246.94">B3</button>' +
            '<button type="button" class="ta-btn ta-btn-accent" id="ta-strum-btn">Strum Chord</button>' +
            '<span class="ta-thd-badge">THD: <strong id="ta-thd-val">0.0%</strong></span>' +
          '</div>' +
          '<div class="ta-scopes">' +
            '<div class="ta-scope-card"><h3>Transfer Curve & Output Waveform</h3><canvas id="ta-wave-canvas" width="380" height="210"></canvas></div>' +
            '<div class="ta-scope-card"><h3>Harmonic Spectrum (Even H2/H4 vs Odd H3/H5)</h3><canvas id="ta-harm-canvas" width="380" height="210"></canvas></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#ta-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#ta-curve-select').addEventListener('change', function () {
      state.curveType = this.value;
      syncAudioChain();
      renderDiagnostics();
    });

    overlay.querySelector('#ta-oversample-select').addEventListener('change', function () {
      state.oversample = this.value;
      syncAudioChain();
    });

    function bindSlider(id, valId, key) {
      var el = overlay.querySelector(id);
      var lbl = overlay.querySelector(valId);
      el.addEventListener('input', function () {
        state[key] = parseFloat(this.value);
        lbl.textContent = state[key].toFixed(1);
        syncAudioChain();
        renderDiagnostics();
      });
    }

    bindSlider('#ta-drive', '#ta-drive-val', 'drive');
    bindSlider('#ta-bass', '#ta-bass-val', 'bass');
    bindSlider('#ta-mid', '#ta-mid-val', 'mid');
    bindSlider('#ta-treble', '#ta-treble-val', 'treble');
    bindSlider('#ta-pres', '#ta-pres-val', 'presence');

    var noteBtns = overlay.querySelectorAll('[data-note]');
    for (var i = 0; i < noteBtns.length; i++) {
      noteBtns[i].addEventListener('click', function () {
        triggerStringPluck(parseFloat(this.getAttribute('data-note')), 0);
      });
    }

    overlay.querySelector('#ta-strum-btn').addEventListener('click', function () {
      var chord = [110.0, 164.81, 220.0, 277.18, 329.63];
      for (var k = 0; k < chord.length; k++) {
        triggerStringPluck(chord[k], k * 0.045);
      }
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
    if (document.getElementById('ta-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'ta-trigger-btn';
    btn.type = 'button';
    btn.className = 'ta-nav-btn';
    btn.setAttribute('aria-label', 'Open Vacuum-Tube Amp Waveshaper');
    btn.setAttribute('title', 'Tube Amp Waveshaper & Tone Stack');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<rect x="5" y="4" width="14" height="16" rx="4"></rect>' +
      '<path d="M9 14c1.5-4 4.5-4 6 0"></path>' +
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
    buildTransferCurve: buildTransferCurve,
    applyCurveToSample: applyCurveToSample,
    removeDCOffset: removeDCOffset,
    analyzeHarmonicsDFT: analyzeHarmonicsDFT,
    computeToneStackGains: computeToneStackGains,
    generateKarplusStrongBuffer: generateKarplusStrongBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});
