/**
 * ArcadeVerse - Sidechain Ducking Compressor with Envelope Follower & Gain Reduction History
 * Architectural Implementation for Issue #1799
 *
 * - Pure-JS sample-level Envelope Follower & Soft-Knee Gain Computer (Threshold dB, Ratio,
 *   Knee Width dB, exponential Attack/Release coefficients, Auto Makeup, Dry/Wet NY blend).
 * - Dual procedural Web Audio groove (4-on-the-floor Kick Key + detuned Supersaw Pad + Ghost Snare)
 *   with Self-Compress vs External Kick Sidechain, Key Listen, and click-free GainNode ducking.
 * - Twin Canvas scopes: (1) Input dB vs Output dB Transfer Curve with live operating dot,
 *   and (2) Scrolling Waveform + Gain Reduction (dB) Curtain History + GR LED ladder.
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external audio libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSidechainCompressorLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function linearToDb(lin) {
    return 20 * Math.log10(Math.max(Math.abs(lin), 1e-6));
  }

  function dbToLinear(db) {
    return Math.pow(10, db / 20);
  }

  /**
   * Computes static compressor gain reduction in dB (<= 0) with optional quadratic soft knee.
   */
  function computeGainReductionDb(inputDb, thresholdDb, ratio, kneeDb) {
    var r = Math.max(1.0, ratio || 1.0);
    var t = Number.isFinite(thresholdDb) ? thresholdDb : -18;
    var w = Math.max(0, kneeDb || 0);
    var yG;

    if (w <= 1e-6) {
      yG = inputDb <= t ? inputDb : t + (inputDb - t) / r;
    } else if (2 * (inputDb - t) < -w) {
      yG = inputDb;
    } else if (2 * Math.abs(inputDb - t) <= w) {
      var delta = inputDb - t + w * 0.5;
      yG = inputDb + ((1 / r - 1) * delta * delta) / (2 * w);
    } else {
      yG = t + (inputDb - t) / r;
    }

    return Math.min(0, yG - inputDb);
  }

  function computeEnvelopeCoeff(timeMs, sampleRate) {
    var sec = Math.max(0.0001, (timeMs || 1) / 1000);
    return Math.exp(-1 / (sec * (sampleRate || 44100)));
  }

  /**
   * Processes an offline sample buffer with sample-level envelope follower & sidechain key.
   */
  function processCompressorBuffer(programSamples, keySamples, options) {
    var opts = options || {};
    var sr = opts.sampleRate || 44100;
    var thresholdDb = Number.isFinite(opts.thresholdDb) ? opts.thresholdDb : -18;
    var ratio = Number.isFinite(opts.ratio) ? opts.ratio : 4;
    var kneeDb = Number.isFinite(opts.kneeDb) ? opts.kneeDb : 6;
    var attackMs = Number.isFinite(opts.attackMs) ? opts.attackMs : 8;
    var releaseMs = Number.isFinite(opts.releaseMs) ? opts.releaseMs : 140;
    var wetMix = clamp(Number.isFinite(opts.wetMix) ? opts.wetMix : 1.0, 0, 1);
    var autoMakeup = Boolean(opts.autoMakeup);

    var aA = computeEnvelopeCoeff(attackMs, sr);
    var aR = computeEnvelopeCoeff(releaseMs, sr);
    var key = keySamples || programSamples;

    var len = programSamples.length;
    var output = new Float32Array(len);
    var grHistoryDb = new Float32Array(len);
    var envHistoryDb = new Float32Array(len);

    var makeupDb = autoMakeup
      ? -computeGainReductionDb(0, thresholdDb, ratio, kneeDb) * 0.45
      : 0;
    var makeupLin = dbToLinear(makeupDb);

    var env = 0;
    for (var i = 0; i < len; i++) {
      var absKey = Math.abs(key[i] || 0);
      if (absKey > env) {
        env = aA * env + (1 - aA) * absKey;
      } else {
        env = aR * env + (1 - aR) * absKey;
      }
      var envDb = linearToDb(env);
      var grDb = computeGainReductionDb(envDb, thresholdDb, ratio, kneeDb);
      var gainLin = dbToLinear(grDb) * makeupLin;

      var dry = programSamples[i];
      var wet = dry * gainLin;
      output[i] = wetMix * wet + (1 - wetMix) * dry;
      grHistoryDb[i] = grDb;
      envHistoryDb[i] = envDb;
    }

    return {
      output: output,
      grHistoryDb: grHistoryDb,
      envHistoryDb: envHistoryDb
    };
  }

  // =========================================================================
  // Real-Time Web Audio Groove & Rack-Mount Studio UI
  // =========================================================================

  var modalEl = null;
  var audioCtx = null;
  var animFrameId = null;
  var beatTimerId = null;

  var state = {
    running: false,
    sidechainExternal: true,
    keyListen: false,
    autoMakeup: true,
    thresholdDb: -22,
    ratio: 6.0,
    kneeDb: 6.0,
    attackMs: 8,
    releaseMs: 160,
    wetMix: 1.0,
    envLin: 0.01,
    kickPulse: 0,
    beatIndex: 0,
    curInputDb: -30,
    curGrDb: 0,
    grHistory: new Array(160).fill(0),
    waveHistory: new Array(160).fill(0),
    nodes: null
  };

  function ensureAudioNodes() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!state.nodes) {
      var padBus = audioCtx.createGain();
      var padFilter = audioCtx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 1800;

      var padDuckGain = audioCtx.createGain();
      padDuckGain.gain.value = 1.0;

      var master = audioCtx.createGain();
      master.gain.value = 0.55;

      // Lush detuned supersaw pad
      var padFreqs = [130.81, 196.0, 233.08, 293.66];
      var padOscs = [];
      for (var i = 0; i < padFreqs.length; i++) {
        for (var d = -1; d <= 1; d += 2) {
          var osc = audioCtx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = padFreqs[i];
          osc.detune.value = d * 9;
          var g = audioCtx.createGain();
          g.gain.value = 0.045;
          osc.connect(g);
          g.connect(padFilter);
          osc.start();
          padOscs.push(osc);
        }
      }

      padFilter.connect(padBus);
      padBus.connect(padDuckGain);
      padDuckGain.connect(master);
      master.connect(audioCtx.destination);

      state.nodes = {
        padBus: padBus,
        padDuckGain: padDuckGain,
        master: master,
        padOscs: padOscs
      };
    }

    return state.nodes;
  }

  function triggerKickAndSnare() {
    if (!audioCtx || !state.running) return;
    var now = audioCtx.currentTime;
    var nodes = state.nodes;
    if (!nodes) return;

    // 4-on-the-floor Kick
    var osc = audioCtx.createOscillator();
    var kGain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);

    kGain.gain.setValueAtTime(0.65, now);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(kGain);
    kGain.connect(nodes.master);
    osc.start(now);
    osc.stop(now + 0.26);

    state.kickPulse = 1.0;

    // Ghost snare on beats 1 and 3 (2 & 4 in 1-indexed bar)
    if (state.beatIndex % 2 === 1) {
      var sOsc = audioCtx.createOscillator();
      var sGain = audioCtx.createGain();
      sOsc.type = 'triangle';
      sOsc.frequency.setValueAtTime(210, now);
      sGain.gain.setValueAtTime(0.16, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      sOsc.connect(sGain);
      sGain.connect(nodes.master);
      sOsc.start(now);
      sOsc.stop(now + 0.12);
    }

    state.beatIndex = (state.beatIndex + 1) % 4;
  }

  function updateDynamicsFrame() {
    var dtMs = 16.67;
    state.kickPulse *= Math.exp(-dtMs / 95);
    var keyLin = state.sidechainExternal
      ? 0.05 + state.kickPulse * 0.92
      : 0.28 + Math.sin(performance.now() * 0.004) * 0.05;

    var coeff =
      keyLin > state.envLin
        ? Math.exp(-dtMs / Math.max(1, state.attackMs))
        : Math.exp(-dtMs / Math.max(5, state.releaseMs));
    state.envLin = coeff * state.envLin + (1 - coeff) * keyLin;

    var inDb = linearToDb(state.envLin);
    var grDb = computeGainReductionDb(inDb, state.thresholdDb, state.ratio, state.kneeDb);
    state.curInputDb = inDb;
    state.curGrDb = grDb;

    state.grHistory.push(grDb);
    if (state.grHistory.length > 160) state.grHistory.shift();
    state.waveHistory.push(state.envLin);
    if (state.waveHistory.length > 160) state.waveHistory.shift();

    if (audioCtx && state.nodes && state.running) {
      var makeup = state.autoMakeup
        ? dbToLinear(-computeGainReductionDb(0, state.thresholdDb, state.ratio, state.kneeDb) * 0.3)
        : 1.0;
      var targetPadGain = state.keyListen
        ? 0.001
        : clamp(
            state.wetMix * dbToLinear(grDb) * makeup + (1 - state.wetMix),
            0.03,
            1.4
          );
      state.nodes.padDuckGain.gain.setTargetAtTime(targetPadGain, audioCtx.currentTime, 0.012);
    }

    renderScopesAndMeter();
  }

  function renderScopesAndMeter() {
    if (!modalEl) return;
    var xferCanvas = modalEl.querySelector('#scmp-xfer-canvas');
    var histCanvas = modalEl.querySelector('#scmp-hist-canvas');
    var grText = modalEl.querySelector('#scmp-gr-val');
    var ledBar = modalEl.querySelector('#scmp-led-fill');

    if (grText) grText.textContent = state.curGrDb.toFixed(1) + ' dB';
    if (ledBar) {
      ledBar.style.width = clamp((-state.curGrDb / 24) * 100, 0, 100) + '%';
    }

    if (xferCanvas) {
      var ctx = xferCanvas.getContext('2d');
      var w = xferCanvas.width;
      var h = xferCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Unity 1:1 diagonal
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      // Static transfer curve (-48..0 dB)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (var px = 0; px < w; px++) {
        var inDb = -48 + (px / (w - 1)) * 48;
        var outDb = inDb + computeGainReductionDb(inDb, state.thresholdDb, state.ratio, state.kneeDb);
        var py = h - ((outDb + 48) / 48) * h;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Live operating dot
      var dotX = clamp(((state.curInputDb + 48) / 48) * w, 4, w - 4);
      var dotOutDb = state.curInputDb + state.curGrDb;
      var dotY = clamp(h - ((dotOutDb + 48) / 48) * h, 4, h - 4);
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (histCanvas) {
      var hCtx = histCanvas.getContext('2d');
      var hw = histCanvas.width;
      var hh = histCanvas.height;
      hCtx.clearRect(0, 0, hw, hh);

      // Gain reduction curtain from top
      hCtx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      hCtx.beginPath();
      hCtx.moveTo(0, 0);
      for (var i = 0; i < state.grHistory.length; i++) {
        var x = (i / (state.grHistory.length - 1)) * hw;
        var curtainY = clamp((-state.grHistory[i] / 24) * (hh * 0.7), 0, hh);
        hCtx.lineTo(x, curtainY);
      }
      hCtx.lineTo(hw, 0);
      hCtx.closePath();
      hCtx.fill();

      // Envelope trace
      hCtx.strokeStyle = '#34d399';
      hCtx.lineWidth = 1.8;
      hCtx.beginPath();
      for (var j = 0; j < state.waveHistory.length; j++) {
        var wx = (j / (state.waveHistory.length - 1)) * hw;
        var wy = hh - clamp(state.waveHistory[j], 0, 1) * (hh * 0.75) - 10;
        if (j === 0) hCtx.moveTo(wx, wy);
        else hCtx.lineTo(wx, wy);
      }
      hCtx.stroke();
    }
  }

  function startGroove() {
    ensureAudioNodes();
    state.running = true;
    if (beatTimerId) window.clearInterval(beatTimerId);
    triggerKickAndSnare();
    beatTimerId = window.setInterval(triggerKickAndSnare, 484);

    function loop() {
      if (!state.running || !modalEl || !modalEl.classList.contains('is-open')) return;
      updateDynamicsFrame();
      animFrameId = window.requestAnimationFrame(loop);
    }
    if (animFrameId) window.cancelAnimationFrame(animFrameId);
    animFrameId = window.requestAnimationFrame(loop);
  }

  function stopGroove() {
    state.running = false;
    if (beatTimerId && typeof window !== 'undefined') {
      window.clearInterval(beatTimerId);
      beatTimerId = null;
    }
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (audioCtx && state.nodes) {
      state.nodes.padDuckGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.03);
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'scmp-modal';
    overlay.className = 'scmp-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Sidechain Ducking Compressor Lab');

    overlay.innerHTML =
      '<div class="scmp-dialog">' +
        '<header class="scmp-header">' +
          '<div>' +
            '<h2>Sidechain Ducking Compressor & Envelope Follower</h2>' +
            '<p class="scmp-subtitle">4-on-the-floor Kick Key ducking a detuned Supersaw Pad with soft-knee DSP</p>' +
          '</div>' +
          '<button type="button" class="scmp-close-btn" id="scmp-close-btn">Close</button>' +
        '</header>' +
        '<div class="scmp-body">' +
          '<div class="scmp-rack">' +
            '<div class="scmp-group"><label class="scmp-label">Threshold (<span id="scmp-thresh-val">-22 dB</span>)</label><input id="scmp-thresh" type="range" min="-42" max="0" step="1" value="-22"></div>' +
            '<div class="scmp-group"><label class="scmp-label">Ratio (<span id="scmp-ratio-val">6.0:1</span>)</label><input id="scmp-ratio" type="range" min="1" max="20" step="0.5" value="6"></div>' +
            '<div class="scmp-group"><label class="scmp-label">Soft Knee (<span id="scmp-knee-val">6 dB</span>)</label><input id="scmp-knee" type="range" min="0" max="18" step="1" value="6"></div>' +
            '<div class="scmp-group"><label class="scmp-label">Attack (<span id="scmp-att-val">8 ms</span>)</label><input id="scmp-att" type="range" min="1" max="80" step="1" value="8"></div>' +
            '<div class="scmp-group"><label class="scmp-label">Release (<span id="scmp-rel-val">160 ms</span>)</label><input id="scmp-rel" type="range" min="30" max="600" step="10" value="160"></div>' +
            '<div class="scmp-group"><label class="scmp-label">NY Dry/Wet (<span id="scmp-wet-val">100%</span>)</label><input id="scmp-wet" type="range" min="0" max="1" step="0.05" value="1"></div>' +
          '</div>' +
          '<div class="scmp-bar">' +
            '<button type="button" class="scmp-btn scmp-btn-accent" id="scmp-play-btn">Start Groove</button>' +
            '<label class="scmp-check"><input type="checkbox" id="scmp-ext-chk" checked> External Kick Sidechain</label>' +
            '<label class="scmp-check"><input type="checkbox" id="scmp-key-chk"> Key Listen</label>' +
            '<label class="scmp-check"><input type="checkbox" id="scmp-makeup-chk" checked> Auto Makeup</label>' +
            '<div class="scmp-meter"><span>GR</span><div class="scmp-led-track"><div class="scmp-led-fill" id="scmp-led-fill"></div></div><strong id="scmp-gr-val">0.0 dB</strong></div>' +
          '</div>' +
          '<div class="scmp-scopes">' +
            '<div class="scmp-scope-card"><h3>Input vs Output Transfer Curve (dB)</h3><canvas id="scmp-xfer-canvas" width="340" height="210"></canvas></div>' +
            '<div class="scmp-scope-card"><h3>Scrolling Gain Reduction Curtain</h3><canvas id="scmp-hist-canvas" width="460" height="210"></canvas></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#scmp-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var playBtn = overlay.querySelector('#scmp-play-btn');
    playBtn.addEventListener('click', function () {
      if (state.running) {
        stopGroove();
        playBtn.textContent = 'Start Groove';
      } else {
        startGroove();
        playBtn.textContent = 'Stop Groove';
      }
    });

    function bind(id, valId, key, fmt) {
      var el = overlay.querySelector(id);
      var lbl = overlay.querySelector(valId);
      el.addEventListener('input', function () {
        state[key] = parseFloat(this.value);
        lbl.textContent = fmt(state[key]);
        renderScopesAndMeter();
      });
    }

    bind('#scmp-thresh', '#scmp-thresh-val', 'thresholdDb', function (v) { return v + ' dB'; });
    bind('#scmp-ratio', '#scmp-ratio-val', 'ratio', function (v) { return v.toFixed(1) + ':1'; });
    bind('#scmp-knee', '#scmp-knee-val', 'kneeDb', function (v) { return v + ' dB'; });
    bind('#scmp-att', '#scmp-att-val', 'attackMs', function (v) { return v + ' ms'; });
    bind('#scmp-rel', '#scmp-rel-val', 'releaseMs', function (v) { return v + ' ms'; });
    bind('#scmp-wet', '#scmp-wet-val', 'wetMix', function (v) { return Math.round(v * 100) + '%'; });

    overlay.querySelector('#scmp-ext-chk').addEventListener('change', function () {
      state.sidechainExternal = this.checked;
    });
    overlay.querySelector('#scmp-key-chk').addEventListener('change', function () {
      state.keyListen = this.checked;
    });
    overlay.querySelector('#scmp-makeup-chk').addEventListener('change', function () {
      state.autoMakeup = this.checked;
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
    renderScopesAndMeter();
  }

  function closeModal() {
    stopGroove();
    if (modalEl) {
      var btn = modalEl.querySelector('#scmp-play-btn');
      if (btn) btn.textContent = 'Start Groove';
      modalEl.classList.remove('is-open');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('scmp-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'scmp-trigger-btn';
    btn.type = 'button';
    btn.className = 'scmp-nav-btn';
    btn.setAttribute('aria-label', 'Open Sidechain Ducking Compressor Lab');
    btn.setAttribute('title', 'Sidechain Compressor Lab');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M3 18L10 11L15 8L21 5"></path>' +
      '<line x1="3" y1="18" x2="21" y2="3" stroke-dasharray="3 3"></line>' +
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
    linearToDb: linearToDb,
    dbToLinear: dbToLinear,
    computeGainReductionDb: computeGainReductionDb,
    computeEnvelopeCoeff: computeEnvelopeCoeff,
    processCompressorBuffer: processCompressorBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});
