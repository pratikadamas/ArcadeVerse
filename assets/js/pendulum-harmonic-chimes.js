/**
 * ArcadeVerse - Coupled Multi-Pendulum Zone-Trigger Ambient Harmonic Chime Generator
 * Architectural Implementation for Issue #1805
 *
 * - 8..20 nonlinear pendulums integrated via 4th-order Runge-Kutta (RK4) with optional
 *   inter-pendulum spring coupling, damping, and gentle sustain escapement.
 * - Supports 60s Pendulum Wave harmonic ratios and Golden Ratio polyrhythms.
 * - Spatial Trigger Sensors (Nadir, Left-Peak, Dual-Gate) with debounce/edge detection
 *   emitting velocity-mapped, stereo-panned Web Audio harmonic bell/marimba chimes.
 * - Interactive Canvas with suspended trails, glowing shockwaves, and direct bob grab/release.
 * - 100% Pure Vanilla JS / 2D Canvas / Web Audio API; zero external libs, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePendulumHarmonicChimes = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PHI = (1 + Math.sqrt(5)) / 2;

  var SCALES = {
    major9: {
      label: 'Major 9th',
      semitones: [0, 2, 4, 7, 9, 11, 14, 16, 19, 21, 23, 26, 28, 31, 33, 35, 38, 40, 43, 45]
    },
    lydian: {
      label: 'Lydian',
      semitones: [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26, 28, 30, 31, 33]
    },
    insen: {
      label: 'Japanese In-Sen',
      semitones: [0, 1, 5, 7, 10, 12, 13, 17, 19, 22, 24, 25, 29, 31, 34, 36, 37, 41, 43, 46]
    },
    harmonic: {
      label: 'Harmonic Series',
      ratios: [1, 1.125, 1.25, 1.333, 1.5, 1.667, 1.75, 2, 2.25, 2.5, 2.667, 3, 3.25, 3.5, 3.75, 4, 4.5, 5, 5.5, 6]
    }
  };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function getNoteFrequency(scaleKey, index, baseHz) {
    var rootHz = baseHz || 196.0; // G3
    var scale = SCALES[scaleKey] || SCALES.major9;
    if (scale.ratios) {
      return rootHz * scale.ratios[index % scale.ratios.length];
    }
    var semi = scale.semitones[index % scale.semitones.length];
    return rootHz * Math.pow(2, semi / 12);
  }

  /**
   * Computes pendulum lengths for either a 60s Harmonic Wave or Golden Ratio polyrhythm.
   */
  function computeHarmonicWaveLengths(count, options) {
    var opts = options || {};
    var cycleSec = opts.cycleSec || 60;
    var baseOscillations = opts.baseOscillations || 24;
    var gravity = opts.gravity || 9.81;
    var mode = opts.mode || 'wave';

    var lengths = [];
    for (var i = 0; i < count; i++) {
      var period;
      if (mode === 'golden') {
        var t0 = cycleSec / baseOscillations;
        period = t0 * Math.pow(PHI, -i / 6);
      } else {
        period = cycleSec / (baseOscillations + i);
      }
      var len = gravity * Math.pow(period / (2 * Math.PI), 2);
      lengths.push({ index: i, period: period, length: len });
    }
    return lengths;
  }

  function createPendulumArray(options) {
    var opts = options || {};
    var count = clamp(Math.round(opts.count || 14), 8, 20);
    var gravity = opts.gravity || 9.81;
    var initialAngle = Number.isFinite(opts.initialAngle) ? opts.initialAngle : 0.55;
    var scaleKey = opts.scale || 'major9';

    var specs = computeHarmonicWaveLengths(count, {
      cycleSec: opts.cycleSec || 60,
      baseOscillations: opts.baseOscillations || 24,
      gravity: gravity,
      mode: opts.mode || 'wave'
    });

    var pendulums = [];
    for (var i = 0; i < count; i++) {
      var hue = Math.round(185 + (i / count) * 145);
      pendulums.push({
        index: i,
        length: specs[i].length,
        period: specs[i].period,
        theta: initialAngle,
        omega: 0,
        prevTheta: initialAngle,
        prevOmega: 0,
        freq: getNoteFrequency(scaleKey, i, 196.0),
        color: 'hsl(' + hue + ', 82%, 64%)',
        lastTriggerTime: -10,
        trail: []
      });
    }
    return pendulums;
  }

  /**
   * Computes total mechanical energy per unit mass: E = 0.5*L^2*omega^2 + g*L*(1 - cos(theta)).
   */
  function computePendulumEnergy(p, gravity) {
    var g = gravity || 9.81;
    return 0.5 * p.length * p.length * p.omega * p.omega + g * p.length * (1 - Math.cos(p.theta));
  }

  function computeTotalEnergy(pendulums, gravity) {
    var sum = 0;
    for (var i = 0; i < pendulums.length; i++) {
      sum += computePendulumEnergy(pendulums[i], gravity);
    }
    return sum;
  }

  /**
   * 4th-Order Runge-Kutta (RK4) coupled nonlinear pendulum integrator.
   */
  function stepPendulumsRK4(pendulums, dt, params) {
    var opts = params || {};
    var g = Number.isFinite(opts.gravity) ? opts.gravity : 9.81;
    var coupling = Number.isFinite(opts.coupling) ? opts.coupling : 0;
    var damping = Number.isFinite(opts.damping) ? opts.damping : 0;
    var sustain = Boolean(opts.sustain);
    var targetAngle = Number.isFinite(opts.targetAngle) ? opts.targetAngle : 0.55;
    var n = pendulums.length;

    var th = new Float64Array(n);
    var om = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      pendulums[i].prevTheta = pendulums[i].theta;
      pendulums[i].prevOmega = pendulums[i].omega;
      th[i] = pendulums[i].theta;
      om[i] = pendulums[i].omega;
    }

    function computeAccel(angles, vels, outA) {
      for (var idx = 0; idx < n; idx++) {
        var L = pendulums[idx].length;
        var a = -(g / L) * Math.sin(angles[idx]) - damping * vels[idx];
        if (coupling > 0) {
          var left = idx > 0 ? angles[idx - 1] - angles[idx] : 0;
          var right = idx < n - 1 ? angles[idx + 1] - angles[idx] : 0;
          a += coupling * (left + right);
        }
        if (sustain) {
          // Gentle escapement restoring amplitude toward targetAngle
          var ampErr = targetAngle * targetAngle - (angles[idx] * angles[idx] + (vels[idx] * vels[idx] * L) / g);
          a += 0.22 * ampErr * vels[idx];
        }
        outA[idx] = a;
      }
    }

    var k1t = new Float64Array(n), k1o = new Float64Array(n);
    var k2t = new Float64Array(n), k2o = new Float64Array(n);
    var k3t = new Float64Array(n), k3o = new Float64Array(n);
    var k4t = new Float64Array(n), k4o = new Float64Array(n);
    var tmpT = new Float64Array(n), tmpO = new Float64Array(n);

    // Stage 1
    for (var i1 = 0; i1 < n; i1++) k1t[i1] = om[i1];
    computeAccel(th, om, k1o);

    // Stage 2
    for (var i2 = 0; i2 < n; i2++) {
      tmpT[i2] = th[i2] + 0.5 * dt * k1t[i2];
      tmpO[i2] = om[i2] + 0.5 * dt * k1o[i2];
      k2t[i2] = tmpO[i2];
    }
    computeAccel(tmpT, tmpO, k2o);

    // Stage 3
    for (var i3 = 0; i3 < n; i3++) {
      tmpT[i3] = th[i3] + 0.5 * dt * k2t[i3];
      tmpO[i3] = om[i3] + 0.5 * dt * k2o[i3];
      k3t[i3] = tmpO[i3];
    }
    computeAccel(tmpT, tmpO, k3o);

    // Stage 4
    for (var i4 = 0; i4 < n; i4++) {
      tmpT[i4] = th[i4] + dt * k3t[i4];
      tmpO[i4] = om[i4] + dt * k3o[i4];
      k4t[i4] = tmpO[i4];
    }
    computeAccel(tmpT, tmpO, k4o);

    for (var f = 0; f < n; f++) {
      if (pendulums[f].grabbed) continue;
      pendulums[f].theta += (dt / 6) * (k1t[f] + 2 * k2t[f] + 2 * k3t[f] + k4t[f]);
      pendulums[f].omega += (dt / 6) * (k1o[f] + 2 * k2o[f] + 2 * k3o[f] + k4o[f]);
    }
  }

  /**
   * Edge-detected spatial trigger evaluation (prevents double-trigger chatter).
   */
  function detectTriggerEvents(pendulums, sensorMode, simTime, minCooldown) {
    var mode = sensorMode || 'nadir';
    var cooldown = Number.isFinite(minCooldown) ? minCooldown : 0.08;
    var events = [];
    var n = pendulums.length;

    for (var i = 0; i < n; i++) {
      var p = pendulums[i];
      if (p.grabbed) continue;
      if (simTime - p.lastTriggerTime < cooldown) continue;

      var fired = false;
      var vel = Math.abs(p.omega);

      if (mode === 'nadir' || mode === 'dual') {
        var crossedZero =
          (p.prevTheta < 0 && p.theta >= 0) ||
          (p.prevTheta > 0 && p.theta <= 0);
        if (crossedZero && vel > 0.05) {
          fired = true;
        }
      }

      if (!fired && (mode === 'left-peak' || mode === 'dual')) {
        var leftPeak = p.prevOmega < 0 && p.omega >= 0 && p.theta < -0.08;
        var rightPeak = mode === 'dual' && p.prevOmega > 0 && p.omega <= 0 && p.theta > 0.08;
        if (leftPeak || rightPeak) {
          fired = true;
          vel = Math.max(0.35, Math.abs(p.theta) * 1.2);
        }
      }

      if (fired) {
        p.lastTriggerTime = simTime;
        events.push({
          index: i,
          freq: p.freq,
          velocity: clamp(vel / 2.2, 0.12, 1.0),
          pan: n > 1 ? (i / (n - 1)) * 1.6 - 0.8 : 0
        });
      }
    }

    return events;
  }

  // =========================================================================
  // Web Audio Harmonic Chime Synthesizer & Nocturnal Studio UI
  // =========================================================================

  var audioCtx = null;
  var modalEl = null;
  var animFrameId = null;

  var state = {
    width: 780,
    height: 480,
    count: 14,
    mode: 'wave',
    scale: 'major9',
    sensor: 'nadir',
    coupling: 0.0,
    gravity: 9.81,
    sustain: true,
    muted: false,
    simTime: 0,
    cycleSec: 60,
    pendulums: [],
    shockwaves: [],
    grabIndex: -1
  };

  function ensureAudio() {
    if (typeof window === 'undefined') return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playChime(freq, velocity, pan) {
    if (state.muted) return;
    var ctx = ensureAudio();
    if (!ctx) return;

    var now = ctx.currentTime;
    var gain = ctx.createGain();
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    var partialGain = ctx.createGain();
    partialGain.gain.setValueAtTime(0.18, now);

    var peak = 0.14 * velocity;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc1.connect(gain);
    osc2.connect(partialGain);
    partialGain.connect(gain);

    if (typeof ctx.createStereoPanner === 'function') {
      var panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -0.9, 0.9), now);
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.5);
    osc2.stop(now + 1.5);
  }

  function resetPendulums() {
    state.simTime = 0;
    state.shockwaves = [];
    state.pendulums = createPendulumArray({
      count: state.count,
      mode: state.mode,
      scale: state.scale,
      gravity: state.gravity,
      cycleSec: state.cycleSec,
      initialAngle: 0.55
    });
  }

  function bobScreenPosition(p, total) {
    var pivotY = 44;
    var spacing = (state.width - 140) / Math.max(1, total - 1);
    var pivotX = 70 + p.index * spacing;
    var maxLen = state.pendulums[0] ? state.pendulums[0].length : p.length;
    var minLen = state.pendulums[total - 1] ? state.pendulums[total - 1].length : p.length * 0.4;
    var norm = maxLen > minLen ? (p.length - minLen) / (maxLen - minLen) : 0.5;
    var armPx = 155 + norm * 210;
    return {
      px: pivotX,
      py: pivotY,
      x: pivotX + Math.sin(p.theta) * armPx,
      y: pivotY + Math.cos(p.theta) * armPx,
      armPx: armPx
    };
  }

  function stepAndRender(ctx) {
    var dt = 1 / 120;
    for (var s = 0; s < 2; s++) {
      stepPendulumsRK4(state.pendulums, dt, {
        gravity: state.gravity,
        coupling: state.coupling,
        damping: state.sustain ? 0.015 : 0.0,
        sustain: state.sustain,
        targetAngle: 0.55
      });
      state.simTime += dt;
      var events = detectTriggerEvents(state.pendulums, state.sensor, state.simTime, 0.08);
      for (var e = 0; e < events.length; e++) {
        var ev = events[e];
        playChime(ev.freq, ev.velocity, ev.pan);
        var pos = bobScreenPosition(state.pendulums[ev.index], state.pendulums.length);
        state.shockwaves.push({
          x: pos.x,
          y: pos.y,
          r: 8,
          alpha: 0.85,
          color: state.pendulums[ev.index].color
        });
      }
    }

    ctx.clearRect(0, 0, state.width, state.height);

    // Pivot bar
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(50, 44);
    ctx.lineTo(state.width - 50, 44);
    ctx.stroke();

    // Shockwaves
    for (var w = state.shockwaves.length - 1; w >= 0; w--) {
      var sw = state.shockwaves[w];
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.alpha;
      ctx.lineWidth = 2;
      ctx.stroke();
      sw.r += 1.9;
      sw.alpha -= 0.025;
      if (sw.alpha <= 0) state.shockwaves.splice(w, 1);
    }
    ctx.globalAlpha = 1;

    // Pendulum rods, trails, and bobs
    var n = state.pendulums.length;
    for (var i = 0; i < n; i++) {
      var p = state.pendulums[i];
      var pos2 = bobScreenPosition(p, n);

      p.trail.push({ x: pos2.x, y: pos2.y });
      if (p.trail.length > 18) p.trail.shift();

      // Nadir trigger tick
      if (state.sensor === 'nadir' || state.sensor === 'dual') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(pos2.px - 1, pos2.py + pos2.armPx - 6, 2, 12);
      }

      // Trail
      if (p.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (var t = 1; t < p.trail.length; t++) {
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Rod
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pos2.px, pos2.py);
      ctx.lineTo(pos2.x, pos2.y);
      ctx.stroke();

      // Bob
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos2.x, pos2.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    if (modalEl) {
      var cycleProgress = (state.simTime % state.cycleSec).toFixed(1);
      var timerEl = modalEl.querySelector('#phc-cycle-timer');
      if (timerEl) timerEl.textContent = cycleProgress + 's / ' + state.cycleSec + 's';
    }
  }

  function buildModalDOM() {
    if (modalEl) return modalEl;

    var overlay = document.createElement('div');
    overlay.id = 'phc-modal';
    overlay.className = 'phc-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Coupled Multi-Pendulum Harmonic Chime Generator');

    overlay.innerHTML =
      '<div class="phc-dialog">' +
        '<header class="phc-header">' +
          '<div>' +
            '<h2>Coupled Multi-Pendulum Harmonic Chime Studio</h2>' +
            '<p class="phc-subtitle">RK4 nonlinear pendulums with spatial zero-crossing chimes (Grab bobs to pluck)</p>' +
          '</div>' +
          '<button type="button" class="phc-close-btn" id="phc-close-btn">Close</button>' +
        '</header>' +
        '<div class="phc-body">' +
          '<aside class="phc-controls">' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-mode-select">Period Ratio Mode</label>' +
              '<select id="phc-mode-select" class="phc-select">' +
                '<option value="wave">Pendulum Wave (60s Sync)</option>' +
                '<option value="golden">Golden Ratio Polyrhythm</option>' +
              '</select>' +
            '</div>' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-scale-select">Harmonic Scale</label>' +
              '<select id="phc-scale-select" class="phc-select">' +
                '<option value="major9">Major 9th</option>' +
                '<option value="lydian">Lydian</option>' +
                '<option value="insen">Japanese In-Sen</option>' +
                '<option value="harmonic">Harmonic Series</option>' +
              '</select>' +
            '</div>' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-sensor-select">Trigger Sensor</label>' +
              '<select id="phc-sensor-select" class="phc-select">' +
                '<option value="nadir">Nadir (Zero-Crossing)</option>' +
                '<option value="left-peak">Left-Peak Turning Point</option>' +
                '<option value="dual">Dual Gate (Nadir + Peaks)</option>' +
              '</select>' +
            '</div>' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-count-slider">Pendulums (<span id="phc-count-val">14</span>)</label>' +
              '<input id="phc-count-slider" type="range" min="8" max="20" step="1" value="14">' +
            '</div>' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-coupling-slider">Coupling k (<span id="phc-coupling-val">0.00</span>)</label>' +
              '<input id="phc-coupling-slider" type="range" min="0" max="4" step="0.1" value="0">' +
            '</div>' +
            '<div class="phc-group">' +
              '<label class="phc-label" for="phc-gravity-slider">Gravity g (<span id="phc-gravity-val">9.81</span>)</label>' +
              '<input id="phc-gravity-slider" type="range" min="3" max="18" step="0.2" value="9.81">' +
            '</div>' +
            '<label class="phc-check"><input type="checkbox" id="phc-sustain-toggle" checked> Gentle Sustain Drive</label>' +
            '<div class="phc-btn-row">' +
              '<button type="button" class="phc-btn phc-btn-accent" id="phc-sync-btn">Resync Wave</button>' +
              '<button type="button" class="phc-btn" id="phc-mute-btn">Mute</button>' +
            '</div>' +
            '<div class="phc-telemetry">' +
              '<span>Cycle Timer</span>' +
              '<strong id="phc-cycle-timer">0.0s / 60s</strong>' +
            '</div>' +
          '</aside>' +
          '<div class="phc-stage-wrap">' +
            '<canvas id="phc-canvas" width="780" height="480"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    modalEl = overlay;
    bindModalEvents(overlay);
    return overlay;
  }

  function bindModalEvents(overlay) {
    var canvas = overlay.querySelector('#phc-canvas');
    var ctx = canvas.getContext('2d');

    overlay.querySelector('#phc-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#phc-mode-select').addEventListener('change', function () {
      state.mode = this.value;
      resetPendulums();
    });

    overlay.querySelector('#phc-scale-select').addEventListener('change', function () {
      state.scale = this.value;
      for (var i = 0; i < state.pendulums.length; i++) {
        state.pendulums[i].freq = getNoteFrequency(state.scale, i, 196.0);
      }
    });

    overlay.querySelector('#phc-sensor-select').addEventListener('change', function () {
      state.sensor = this.value;
    });

    overlay.querySelector('#phc-count-slider').addEventListener('input', function () {
      state.count = parseInt(this.value, 10);
      overlay.querySelector('#phc-count-val').textContent = String(state.count);
      resetPendulums();
    });

    overlay.querySelector('#phc-coupling-slider').addEventListener('input', function () {
      state.coupling = parseFloat(this.value);
      overlay.querySelector('#phc-coupling-val').textContent = state.coupling.toFixed(2);
    });

    overlay.querySelector('#phc-gravity-slider').addEventListener('input', function () {
      state.gravity = parseFloat(this.value);
      overlay.querySelector('#phc-gravity-val').textContent = state.gravity.toFixed(2);
    });

    overlay.querySelector('#phc-sustain-toggle').addEventListener('change', function () {
      state.sustain = this.checked;
    });

    overlay.querySelector('#phc-sync-btn').addEventListener('click', resetPendulums);

    var muteBtn = overlay.querySelector('#phc-mute-btn');
    muteBtn.addEventListener('click', function () {
      state.muted = !state.muted;
      muteBtn.textContent = state.muted ? 'Unmute' : 'Mute';
    });

    function getCoords(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
        y: ((ev.clientY - rect.top) / rect.height) * canvas.height
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      ensureAudio();
      var pt = getCoords(ev);
      for (var i = 0; i < state.pendulums.length; i++) {
        var pos = bobScreenPosition(state.pendulums[i], state.pendulums.length);
        if (Math.hypot(pos.x - pt.x, pos.y - pt.y) < 18) {
          state.grabIndex = i;
          state.pendulums[i].grabbed = true;
          state.pendulums[i].omega = 0;
          canvas.setPointerCapture(ev.pointerId);
          break;
        }
      }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (state.grabIndex < 0) return;
      var pt = getCoords(ev);
      var p = state.pendulums[state.grabIndex];
      var pos = bobScreenPosition(p, state.pendulums.length);
      p.theta = clamp(Math.atan2(pt.x - pos.px, Math.max(20, pt.y - pos.py)), -1.35, 1.35);
      p.omega = 0;
    });

    canvas.addEventListener('pointerup', function () {
      if (state.grabIndex >= 0 && state.pendulums[state.grabIndex]) {
        state.pendulums[state.grabIndex].grabbed = false;
      }
      state.grabIndex = -1;
    });

    function loop() {
      if (!modalEl || !modalEl.classList.contains('is-open')) return;
      stepAndRender(ctx);
      animFrameId = window.requestAnimationFrame(loop);
    }

    overlay._startLoop = function () {
      if (animFrameId) window.cancelAnimationFrame(animFrameId);
      animFrameId = window.requestAnimationFrame(loop);
    };
  }

  function openModal() {
    var overlay = buildModalDOM();
    if (state.pendulums.length === 0) resetPendulums();
    overlay.classList.add('is-open');
    if (overlay._startLoop) overlay._startLoop();
  }

  function closeModal() {
    if (animFrameId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (modalEl) modalEl.classList.remove('is-open');
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('phc-trigger-btn')) return;
    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'phc-trigger-btn';
    btn.type = 'button';
    btn.className = 'phc-nav-btn';
    btn.setAttribute('aria-label', 'Open Coupled Pendulum Harmonic Chimes');
    btn.setAttribute('title', 'Pendulum Harmonic Chimes');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<line x1="4" y1="4" x2="20" y2="4"></line>' +
      '<line x1="8" y1="4" x2="6" y2="17"></line><circle cx="6" cy="18" r="2"></circle>' +
      '<line x1="16" y1="4" x2="18" y2="14"></line><circle cx="18" cy="15" r="2"></circle>' +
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
    SCALES: SCALES,
    getNoteFrequency: getNoteFrequency,
    computeHarmonicWaveLengths: computeHarmonicWaveLengths,
    createPendulumArray: createPendulumArray,
    computePendulumEnergy: computePendulumEnergy,
    computeTotalEnergy: computeTotalEnergy,
    stepPendulumsRK4: stepPendulumsRK4,
    detectTriggerEvents: detectTriggerEvents,
    openModal: openModal,
    closeModal: closeModal
  };
});
