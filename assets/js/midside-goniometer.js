/**
 * ArcadeVerse - Mid-Side Stereo Width Processor with Vectorscope Goniometer & Phase Meter
 * Architectural Implementation for Issue #1798
 *
 * - Mid-Side Sum-Difference Matrix: M = 0.5*(L+R), S = 0.5*(L-R), adjustable Mid Gain,
 *   Side Width (0%..200%), Bass Mono Crossover (< 120Hz), Solo Mid/Side, and Polarity Invert.
 * - Built-in Web Audio stereo test generators: Dual-Detuned Chorused Pad, Ping-Pong Delay Synth,
 *   Haas-Effect Stereo Pluck, and 180-degree Anti-Phase Fault Test.
 * - Real-time 45-degree rotated Phosphor Lissajous Goniometer, Pearson Phase Correlation Bar (-1..+1),
 *   and Mid/Side RMS gauges.
 * - 100% Pure Vanilla JS / Web Audio API / 2D Canvas; zero external DSP plugins, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMidSideGoniometer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function encodeMidSide(l, r) {
    return {
      m: 0.5 * (l + r),
      s: 0.5 * (l - r)
    };
  }

  function decodeMidSide(m, s) {
    return {
      l: m + s,
      r: m - s
    };
  }

  /**
   * Computes Pearson Phase Correlation (-1.0 out-of-phase .. +1.0 mono-compatible).
   */
  function computePearsonCorrelation(leftArr, rightArr) {
    var len = Math.min(leftArr.length, rightArr.length);
    if (len === 0) return 0;

    var sumLR = 0;
    var sumLL = 0;
    var sumRR = 0;
    for (var i = 0; i < len; i++) {
      var l = leftArr[i];
      var r = rightArr[i];
      sumLR += l * r;
      sumLL += l * l;
      sumRR += r * r;
    }

    var denom = Math.sqrt(sumLL) * Math.sqrt(sumRR);
    if (denom < 1e-12) return 0;
    return clamp(sumLR / denom, -1, 1);
  }

  /**
   * Processes stereo Float32Array buffers through the M/S width & solo matrix.
   */
  function processMidSideBuffer(leftArr, rightArr, options) {
    var opts = options || {};
    var midGain = Number.isFinite(opts.midGain) ? opts.midGain : 1.0;
    var sideGain = Number.isFinite(opts.sideGain) ? opts.sideGain : 1.0;
    var soloMid = Boolean(opts.soloMid);
    var soloSide = Boolean(opts.soloSide);
    var invertR = Boolean(opts.invertR);

    var len = Math.min(leftArr.length, rightArr.length);
    var outL = new Float32Array(len);
    var outR = new Float32Array(len);
    var midSq = 0;
    var sideSq = 0;

    for (var i = 0; i < len; i++) {
      var l = leftArr[i];
      var r = invertR ? -rightArr[i] : rightArr[i];
      var ms = encodeMidSide(l, r);

      var mOut = soloSide ? 0 : ms.m * midGain;
      var sOut = soloMid ? 0 : ms.s * sideGain;
      midSq += mOut * mOut;
      sideSq += sOut * sOut;

      var lr = decodeMidSide(mOut, sOut);
      outL[i] = lr.l;
      outR[i] = lr.r;
    }

    return {
      outL: outL,
      outR: outR,
      midRms: len > 0 ? Math.sqrt(midSq / len) : 0,
      sideRms: len > 0 ? Math.sqrt(sideSq / len) : 0,
      correlation: computePearsonCorrelation(outL, outR)
    };
  }

  // =========================================================================
  // Web Audio M/S Matrix & Stereo Test Synth Engine
  // =========================================================================

  var modalEl = null;
  var audioCtx = null;
  var animFrameId = null;
  var synthTimerId = null;

  var state = {
    playing: false,
    sourceKind: 'chorus',
    midGain: 1.0,
    width: 1.0, // 0..2.0 (0%..200%)
    bassMonoHz: 120,
    bassMonoEnabled: true,
    soloMid: false,
    soloSide: false,
    invertPolarity: false,
    nodes: null,
    bufL: new Float32Array(512),
    bufR: new Float32Array(512)
  };

  function ensureAudioMatrix() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (!state.nodes) {
      var inputBus = audioCtx.createGain();
      var splitter = audioCtx.createChannelSplitter(2);
      var invertNode = audioCtx.createGain();
      invertNode.gain.value = 1;

      // M = 0.5*(L+R), S = 0.5*(L-R)
      var midFromL = audioCtx.createGain();
      var midFromR = audioCtx.createGain();
      midFromL.gain.value = 0.5;
      midFromR.gain.value = 0.5;

      var sideFromL = audioCtx.createGain();
      var sideFromR = audioCtx.createGain();
      sideFromL.gain.value = 0.5;
      sideFromR.gain.value = -0.5;

      var bassMonoFilter = audioCtx.createBiquadFilter();
      bassMonoFilter.type = 'highpass';
      bassMonoFilter.frequency.value = state.bassMonoHz;

      var midGainNode = audioCtx.createGain();
      var sideGainNode = audioCtx.createGain();

      // Recombination L' = M+S, R' = M-S
      var outNegS = audioCtx.createGain();
      outNegS.gain.value = -1;

      var merger = audioCtx.createChannelMerger(2);
      var outSplitter = audioCtx.createChannelSplitter(2);
      var analyserL = audioCtx.createAnalyser();
      var analyserR = audioCtx.createAnalyser();
      analyserL.fftSize = 512;
      analyserR.fftSize = 512;

      var master = audioCtx.createGain();
      master.gain.value = 0.55;

      inputBus.connect(splitter);
      splitter.connect(midFromL, 0);
      splitter.connect(sideFromL, 0);
      splitter.connect(invertNode, 1);
      invertNode.connect(midFromR);
      invertNode.connect(sideFromR);

      midFromL.connect(midGainNode);
      midFromR.connect(midGainNode);

      sideFromL.connect(bassMonoFilter);
      sideFromR.connect(bassMonoFilter);
      bassMonoFilter.connect(sideGainNode);

      midGainNode.connect(merger, 0, 0);
      sideGainNode.connect(merger, 0, 0);
      midGainNode.connect(merger, 0, 1);
      sideGainNode.connect(outNegS);
      outNegS.connect(merger, 0, 1);

      merger.connect(outSplitter);
      outSplitter.connect(analyserL, 0);
      outSplitter.connect(analyserR, 1);

      merger.connect(master);
      master.connect(audioCtx.destination);

      state.nodes = {
        inputBus: inputBus,
        invertNode: invertNode,
        bassMonoFilter: bassMonoFilter,
        midGainNode: midGainNode,
        sideGainNode: sideGainNode,
        analyserL: analyserL,
        analyserR: analyserR
      };
    }

    syncMatrixParams();
    return state.nodes;
  }

  function syncMatrixParams() {
    if (!state.nodes || !audioCtx) return;
    var now = audioCtx.currentTime;
    state.nodes.invertNode.gain.setValueAtTime(state.invertPolarity ? -1 : 1, now);
    state.nodes.bassMonoFilter.frequency.setValueAtTime(
      state.bassMonoEnabled ? state.bassMonoHz : 10,
      now
    );
    var mVal = state.soloSide ? 0 : state.midGain;
    var sVal = state.soloMid ? 0 : state.width;
    state.nodes.midGainNode.gain.setTargetAtTime(mVal, now, 0.015);
    state.nodes.sideGainNode.gain.setTargetAtTime(sVal, now, 0.015);
  }

  function fireTestBurst() {
    if (!audioCtx || !state.nodes || !state.playing) return;
    var now = audioCtx.currentTime;
    var bus = state.nodes.inputBus;

    if (state.sourceKind === 'antiphase') {
      var oL = audioCtx.createOscillator();
      var gL = audioCtx.createGain();
      var gR = audioCtx.createGain();
      var merger = audioCtx.createChannelMerger(2);
      oL.type = 'sawtooth';
      oL.frequency.setValueAtTime(196, now);
      gL.gain.setValueAtTime(0.22, now);
      gL.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      gR.gain.setValueAtTime(-0.22, now);
      gR.gain.exponentialRampToValueAtTime(-0.001, now + 0.45);
      oL.connect(gL);
      oL.connect(gR);
      gL.connect(merger, 0, 0);
      gR.connect(merger, 0, 1);
      merger.connect(bus);
      oL.start(now);
      oL.stop(now + 0.48);
      return;
    }

    if (state.sourceKind === 'haas') {
      var hMerger = audioCtx.createChannelMerger(2);
      var osc1 = audioCtx.createOscillator();
      var osc2 = audioCtx.createOscillator();
      var g1 = audioCtx.createGain();
      var g2 = audioCtx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(330, now);
      osc2.frequency.setValueAtTime(330, now + 0.012);
      g1.gain.setValueAtTime(0.3, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      g2.gain.setValueAtTime(0.3, now + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(hMerger, 0, 0);
      g2.connect(hMerger, 0, 1);
      hMerger.connect(bus);
      osc1.start(now);
      osc2.start(now + 0.012);
      osc1.stop(now + 0.18);
      osc2.stop(now + 0.2);
      return;
    }

    if (state.sourceKind === 'pingpong') {
      var notes = [261.63, 329.63, 392.0, 523.25];
      notes.forEach(function (f, idx) {
        var t = now + idx * 0.11;
        var osc = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        var pan = audioCtx.createStereoPanner();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        pan.pan.setValueAtTime(idx % 2 === 0 ? -0.8 : 0.8, t);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g);
        g.connect(pan);
        pan.connect(bus);
        osc.start(t);
        osc.stop(t + 0.18);
      });
      return;
    }

    // Default: dual-detuned chorused pad
    var freqs = [146.83, 220.0, 261.63];
    freqs.forEach(function (f) {
      [-1, 1].forEach(function (side) {
        var osc = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        var pan = audioCtx.createStereoPanner();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.detune.setValueAtTime(side * 12, now);
        pan.pan.setValueAtTime(side * 0.72, now);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(g);
        g.connect(pan);
        pan.connect(bus);
        osc.start(now);
        osc.stop(now + 0.58);
      });
    });
  }

  function renderGoniometerFrame() {
    if (!modalEl || !state.nodes) return;
    state.nodes.analyserL.getFloatTimeDomainData(state.bufL);
    state.nodes.analyserR.getFloatTimeDomainData(state.bufR);

    var corr = computePearsonCorrelation(state.bufL, state.bufR);
    var midSq = 0;
    var sideSq = 0;
    for (var i = 0; i < state.bufL.length; i++) {
      var ms = encodeMidSide(state.bufL[i], state.bufR[i]);
      midSq += ms.m * ms.m;
      sideSq += ms.s * ms.s;
    }
    var midRms = Math.sqrt(midSq / state.bufL.length);
    var sideRms = Math.sqrt(sideSq / state.bufL.length);

    var corrEl = modalEl.querySelector('#ms-corr-val');
    var corrDot = modalEl.querySelector('#ms-corr-dot');
    var midBar = modalEl.querySelector('#ms-mid-bar');
    var sideBar = modalEl.querySelector('#ms-side-bar');
    if (corrEl) corrEl.textContent = corr.toFixed(2);
    if (corrDot) {
      corrDot.style.left = clamp(((corr + 1) * 0.5) * 100, 2, 98) + '%';
      corrDot.style.background = corr < -0.1 ? '#f43f5e' : corr > 0.2 ? '#22c55e' : '#f59e0b';
    }
    if (midBar) midBar.style.width = clamp(midRms * 260, 0, 100) + '%';
    if (sideBar) sideBar.style.width = clamp(sideRms * 260, 0, 100) + '%';

    var canvas = modalEl.querySelector('#ms-gonio-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var cx = w * 0.5;
    var cy = h * 0.5;
    var radius = Math.min(w, h) * 0.43;

    // Phosphor persistence trail
    ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
    ctx.fillRect(0, 0, w, h);

    // Polar radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText('+M', cx + 4, cy - radius + 12);
    ctx.fillText('+S', cx + radius - 18, cy - 4);
    ctx.fillText('-S', cx - radius + 4, cy - 4);

    // 45-degree rotated Lissajous points
    ctx.fillStyle = '#34d399';
    var invSqrt2 = 1 / Math.SQRT2;
    for (var p = 0; p < state.bufL.length; p += 2) {
      var l = state.bufL[p];
      var r = state.bufR[p];
      var x = (l - r) * invSqrt2 * radius * 1.4;
      var y = -(l + r) * invSqrt2 * radius * 1.4;
      ctx.fillRect(cx + x - 1, cy + y - 1, 2, 2);
    }
  }

  function startAudio() {
    ensureAudioMatrix();
    state.playing = true;
    fireTestBurst();
    if (synthTimerId) window.clearInterval(synthTimerId);
    synthTimerId = window.setInterval(fireTestBurst, 550);

    function loop() {
      if (!state.playing || !modalEl || !modalEl.classList.contains('is-open')) return;
      renderGoniometerFrame();
      animFrameId = window.requestAnimationFrame(loop);
    }
    if (animFrameId) window.cancelAnimationFrame(animFrameId);
    animFrameId = window.requestAnimationFrame(loop);
  }

  function stopAudio() {
    state.playing = false;
    if (synthTimerId && typeof window !== 'undefined') {
      window.clearInterval(synthTimerId);
      synthTimerId = null;
    }
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'ms-modal';
    overlay.className = 'ms-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Mid-Side Stereo Width Processor and Vectorscope Goniometer');

    overlay.innerHTML =
      '<div class="ms-dialog">' +
        '<header class="ms-header">' +
          '<div>' +
            '<h2>Mid-Side Stereo Width Processor & Vectorscope Goniometer</h2>' +
            '<p class="ms-subtitle">M/S Sum-Difference Matrix, Bass Mono Crossover & Pearson Phase Correlation</p>' +
          '</div>' +
          '<button type="button" class="ms-close-btn" id="ms-close-btn">Close</button>' +
        '</header>' +
        '<div class="ms-body">' +
          '<aside class="ms-controls">' +
            '<div class="ms-group"><label class="ms-label">Stereo Test Synth</label><select id="ms-source" class="ms-select"><option value="chorus">Detuned Chorused Pad</option><option value="pingpong">Ping-Pong Delay Synth</option><option value="haas">Haas-Effect Stereo Pluck</option><option value="antiphase">180-deg Anti-Phase Fault</option></select></div>' +
            '<div class="ms-group"><label class="ms-label">Mid Gain (<span id="ms-mid-val">1.00</span>)</label><input id="ms-mid" type="range" min="0" max="1.5" step="0.05" value="1.0"></div>' +
            '<div class="ms-group"><label class="ms-label">Side Width (<span id="ms-width-val">100%</span>)</label><input id="ms-width" type="range" min="0" max="2.0" step="0.05" value="1.0"></div>' +
            '<div class="ms-group"><label class="ms-label">Bass Mono Cutoff (<span id="ms-bass-val">120 Hz</span>)</label><input id="ms-bass" type="range" min="40" max="250" step="10" value="120"></div>' +
            '<label class="ms-check"><input type="checkbox" id="ms-bass-chk" checked> Bass Mono Crossover</label>' +
            '<label class="ms-check"><input type="checkbox" id="ms-solom-chk"> Solo Mid</label>' +
            '<label class="ms-check"><input type="checkbox" id="ms-solos-chk"> Solo Side</label>' +
            '<label class="ms-check"><input type="checkbox" id="ms-inv-chk"> Invert R Polarity</label>' +
            '<button type="button" class="ms-btn" id="ms-play-btn">Start Test Synth</button>' +
            '<div class="ms-meters">' +
              '<div class="ms-m-row"><span>Correlation</span><strong id="ms-corr-val">1.00</strong></div>' +
              '<div class="ms-corr-track"><div class="ms-corr-dot" id="ms-corr-dot"></div></div>' +
              '<div class="ms-m-row"><span>Mid RMS</span><div class="ms-rms-track"><div class="ms-rms-fill" id="ms-mid-bar"></div></div></div>' +
              '<div class="ms-m-row"><span>Side RMS</span><div class="ms-rms-track"><div class="ms-rms-fill ms-rms-side" id="ms-side-bar"></div></div></div>' +
            '</div>' +
          '</aside>' +
          '<div class="ms-stage-wrap"><canvas id="ms-gonio-canvas" width="420" height="420"></canvas></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    overlay.querySelector('#ms-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var playBtn = overlay.querySelector('#ms-play-btn');
    playBtn.addEventListener('click', function () {
      if (state.playing) {
        stopAudio();
        playBtn.textContent = 'Start Test Synth';
      } else {
        startAudio();
        playBtn.textContent = 'Stop Test Synth';
      }
    });

    overlay.querySelector('#ms-source').addEventListener('change', function () {
      state.sourceKind = this.value;
    });
    overlay.querySelector('#ms-mid').addEventListener('input', function () {
      state.midGain = parseFloat(this.value);
      overlay.querySelector('#ms-mid-val').textContent = state.midGain.toFixed(2);
      syncMatrixParams();
    });
    overlay.querySelector('#ms-width').addEventListener('input', function () {
      state.width = parseFloat(this.value);
      overlay.querySelector('#ms-width-val').textContent = Math.round(state.width * 100) + '%';
      syncMatrixParams();
    });
    overlay.querySelector('#ms-bass').addEventListener('input', function () {
      state.bassMonoHz = parseInt(this.value, 10);
      overlay.querySelector('#ms-bass-val').textContent = state.bassMonoHz + ' Hz';
      syncMatrixParams();
    });

    overlay.querySelector('#ms-bass-chk').addEventListener('change', function () {
      state.bassMonoEnabled = this.checked;
      syncMatrixParams();
    });
    overlay.querySelector('#ms-solom-chk').addEventListener('change', function () {
      state.soloMid = this.checked;
      syncMatrixParams();
    });
    overlay.querySelector('#ms-solos-chk').addEventListener('change', function () {
      state.soloSide = this.checked;
      syncMatrixParams();
    });
    overlay.querySelector('#ms-inv-chk').addEventListener('change', function () {
      state.invertPolarity = this.checked;
      syncMatrixParams();
    });
  }

  function openModal() {
    var overlay = buildModalDOM();
    overlay.classList.add('is-open');
  }

  function closeModal() {
    stopAudio();
    if (modalEl) {
      var btn = modalEl.querySelector('#ms-play-btn');
      if (btn) btn.textContent = 'Start Test Synth';
      modalEl.classList.remove('is-open');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('ms-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'ms-trigger-btn';
    btn.type = 'button';
    btn.className = 'ms-nav-btn';
    btn.setAttribute('aria-label', 'Open Mid-Side Stereo Width Processor');
    btn.setAttribute('title', 'Mid-Side Goniometer');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"></circle>' +
      '<ellipse cx="12" cy="12" rx="4" ry="8" transform="rotate(45 12 12)"></ellipse>' +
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
    encodeMidSide: encodeMidSide,
    decodeMidSide: decodeMidSide,
    computePearsonCorrelation: computePearsonCorrelation,
    processMidSideBuffer: processMidSideBuffer,
    openModal: openModal,
    closeModal: closeModal
  };
});
