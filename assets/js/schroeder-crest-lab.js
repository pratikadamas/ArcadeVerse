/**
 * schroeder-crest-lab.js
 * Schroeder-phase multisine lab: the same harmonic magnitudes with Zero, Random and Schroeder phases,
 * a live crest factor (dB) meter, waveform and harmonic bar spectrum, driving an additive
 * Web Audio synth (PeriodicWave). Pure vanilla JS, no libraries, no emojis.
 *
 * Engine (no DOM, runs in node and browsers):
 *   harmonicAmps(N, shape)               amplitude per harmonic (flat, 1/sqrt(k), 1/k), normalised
 *   phasesFor(mode, N, opts)             zero | random | schroeder phase list, k = 1..N
 *                                        schroeder: phi_k = -c * pi * k * (k - 1) / N  (c = 1 default)
 *   periodWaveform(P, amps, phases)      one exact period of sum a_k cos(2 pi k n / P + phi_k)
 *   crestFactor(x) / crestDb(x)          peak / rms and 20 log10 of it
 *   harmonicMagnitudes(x, N)             DFT magnitude at harmonics 1..N of one exact period
 *   minimizeCrest(N, amps, opts)         scan the Schroeder chirp scale c and return the best value
 *   periodicWaveCoeffs(amps, phases)     real / imag arrays for Web Audio createPeriodicWave
 *
 * Phase only moves energy in time: magnitudes are identical for every mode, while the crest factor
 * of a flat multisine drops from sqrt(2N) (all harmonics peak together) towards about 1.7 (Schroeder).
 *
 * UI: window.SchroederCrestLab.mount(container) builds the lab.
 */
(function () {
  'use strict';

  var TWO_PI = 2 * Math.PI;

  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var SHAPES = ['flat', 'sqrt', 'inverse'];
  var MODES = ['zero', 'random', 'schroeder'];

  /** Amplitudes for harmonics 1..N, scaled so that the sum of squares is N / 2 per unit (RMS = 1/sqrt 2 * ...). */
  function harmonicAmps(N, shape) {
    var a = new Float64Array(N), k, sum = 0;
    for (k = 1; k <= N; k++) {
      a[k - 1] = shape === 'inverse' ? 1 / k : shape === 'sqrt' ? 1 / Math.sqrt(k) : 1;
      sum += a[k - 1] * a[k - 1];
    }
    var scale = Math.sqrt(N / sum);
    for (k = 0; k < N; k++) a[k] *= scale;
    return a;
  }

  function phasesFor(mode, N, opts) {
    var o = opts || {};
    var ph = new Float64Array(N), k;
    if (mode === 'random') {
      var rng = makeRng(o.seed || 1);
      for (k = 0; k < N; k++) ph[k] = rng() * TWO_PI;
    } else if (mode === 'schroeder') {
      var c = o.c === undefined ? 1 : o.c;
      for (k = 1; k <= N; k++) ph[k - 1] = (-c * Math.PI * k * (k - 1)) / N;
    }
    return ph;
  }

  function periodWaveform(P, amps, phases) {
    var x = new Float64Array(P), N = amps.length;
    for (var k = 1; k <= N; k++) {
      var a = amps[k - 1], ph = phases[k - 1];
      for (var n = 0; n < P; n++) x[n] += a * Math.cos((TWO_PI * ((k * n) % P)) / P + ph);
    }
    return x;
  }

  function peakAbs(x) {
    var p = 0;
    for (var i = 0; i < x.length; i++) { var v = Math.abs(x[i]); if (v > p) p = v; }
    return p;
  }

  function rms(x) {
    var s = 0;
    for (var i = 0; i < x.length; i++) s += x[i] * x[i];
    return Math.sqrt(s / x.length);
  }

  function crestFactor(x) {
    var r = rms(x);
    return r > 0 ? peakAbs(x) / r : 0;
  }

  function crestDb(x) { return 20 * Math.log10(Math.max(crestFactor(x), 1e-12)); }

  /** Magnitude of harmonics 1..N from one exact period (amplitude of each cosine component). */
  function harmonicMagnitudes(x, N) {
    var P = x.length, out = new Float64Array(N);
    for (var k = 1; k <= N; k++) {
      var re = 0, im = 0;
      for (var n = 0; n < P; n++) {
        var ang = (TWO_PI * ((k * n) % P)) / P;
        re += x[n] * Math.cos(ang);
        im -= x[n] * Math.sin(ang);
      }
      out[k - 1] = (2 / P) * Math.hypot(re, im);
    }
    return out;
  }

  /** Scan the chirp scale c over [lo, hi]; returns the best c and its crest factor. */
  function minimizeCrest(N, amps, opts) {
    var o = Object.assign({ lo: 0, hi: 2, steps: 40, period: Math.max(8 * N, 256) }, opts || {});
    var best = { c: 0, cf: Infinity }, curve = [];
    for (var i = 0; i <= o.steps; i++) {
      var c = o.lo + ((o.hi - o.lo) * i) / o.steps;
      var cf = crestFactor(periodWaveform(o.period, amps, phasesFor('schroeder', N, { c: c })));
      curve.push({ c: c, cf: cf });
      if (cf < best.cf) best = { c: c, cf: cf };
    }
    best.curve = curve;
    return best;
  }

  /** Coefficients for AudioContext.createPeriodicWave: x = sum real*cos + imag*sin. Index 0 is DC. */
  function periodicWaveCoeffs(amps, phases) {
    var N = amps.length, real = new Float32Array(N + 1), imag = new Float32Array(N + 1);
    for (var k = 1; k <= N; k++) {
      real[k] = amps[k - 1] * Math.cos(phases[k - 1]);
      imag[k] = -amps[k - 1] * Math.sin(phases[k - 1]);
    }
    return { real: real, imag: imag };
  }

  /** Everything the UI needs for one parameter set: waveforms and crest factor for all three modes. */
  function analyze(params) {
    var p = Object.assign({ N: 32, shape: 'flat', c: 1, seed: 1, period: 960 }, params);
    var amps = harmonicAmps(p.N, p.shape);
    var res = { params: p, amps: amps, modes: {} };
    MODES.forEach(function (m) {
      var ph = phasesFor(m, p.N, { seed: p.seed, c: p.c });
      var w = periodWaveform(p.period, amps, ph);
      res.modes[m] = { phases: ph, wave: w, peak: peakAbs(w), rms: rms(w), cf: crestFactor(w), db: crestDb(w) };
    });
    return res;
  }

  var API = {
    makeRng: makeRng, harmonicAmps: harmonicAmps, phasesFor: phasesFor, periodWaveform: periodWaveform,
    crestFactor: crestFactor, crestDb: crestDb, harmonicMagnitudes: harmonicMagnitudes, rms: rms,
    peakAbs: peakAbs, minimizeCrest: minimizeCrest, periodicWaveCoeffs: periodicWaveCoeffs,
    analyze: analyze, MODES: MODES, SHAPES: SHAPES
  };

  /* ------------------------------------------------------------------ UI */

  var uid = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var MODE_LABEL = { zero: 'Zero phase', random: 'Random phase', schroeder: 'Schroeder phase' };

  function mount(container, options) {
    if (typeof document === 'undefined') throw new Error('mount requires a DOM');
    var host = typeof container === 'string' ? document.getElementById(container) : container;
    if (!host) throw new Error('mount: container not found');
    var id = 'scl' + (++uid);
    host.textContent = '';
    host.classList.add('scl-root');

    var state = Object.assign({ mode: 'schroeder', f0: 110, N: 32, shape: 'flat', c: 1, seed: 7 }, options && options.state);
    var result = null, audio = null;

    host.append(el('h2', 'scl-title', 'Schroeder-Phase Crest Factor Lab'));
    host.append(el('p', 'scl-intro',
      'Three multisines share exactly the same harmonic magnitudes. Only the phases differ: with zero phase all ' +
      'harmonics peak together, random phase scatters them, and the Schroeder rule phi(k) = -pi k (k - 1) / N ' +
      'spreads the energy evenly in time and flattens the peaks.'));

    var bar = el('div', 'scl-bar');
    var audioBtn = el('button', 'scl-btn', 'Start audio');
    audioBtn.type = 'button';
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.addEventListener('click', toggleAudio);
    bar.append(audioBtn);
    var group = el('div', 'scl-modes');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Phase mode');
    MODES.forEach(function (m) {
      var lab = el('label', 'scl-mode');
      var inp = el('input');
      inp.type = 'radio'; inp.name = id + '-mode'; inp.value = m; inp.checked = state.mode === m;
      inp.addEventListener('change', function () { if (inp.checked) { state.mode = m; update(); } });
      lab.append(inp, el('span', '', MODE_LABEL[m]));
      group.append(lab);
    });
    bar.append(group);
    host.append(bar);

    var controls = el('div', 'scl-controls');
    host.append(controls);
    function field(label, control, name) {
      var w = el('div', 'scl-field');
      control.id = id + '-' + name;
      var l = el('label', 'scl-label', label);
      l.htmlFor = control.id;
      w.append(l, control);
      controls.append(w);
      return w;
    }
    function slider(name, label, min, max, step, value, fmt, apply) {
      var inp = el('input', 'scl-range');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
      var w = field(label, inp, name);
      var out = el('output', 'scl-value', fmt(value));
      out.htmlFor = inp.id;
      w.append(out);
      inp.addEventListener('input', function () { var v = parseFloat(inp.value); out.textContent = fmt(v); apply(v); });
      return { input: inp, output: out, fmt: fmt };
    }
    slider('f0', 'Fundamental', 55, 440, 1, state.f0, function (v) { return v + ' Hz'; },
      function (v) { state.f0 = v; update(); });
    slider('n', 'Harmonics', 4, 64, 1, state.N, function (v) { return String(v); },
      function (v) { state.N = v; update(); });
    var cSlider = slider('c', 'Schroeder chirp scale', -2, 2, 0.05, state.c,
      function (v) { return v.toFixed(2); }, function (v) { state.c = v; update(); });
    var sel = el('select', 'scl-select');
    [['flat', 'Flat (equal)'], ['sqrt', '1 / sqrt(k)'], ['inverse', '1 / k']].forEach(function (s) {
      var o = el('option', '', s[1]); o.value = s[0]; sel.append(o);
    });
    sel.value = state.shape;
    field('Harmonic amplitudes', sel, 'shape');
    sel.addEventListener('change', function () { state.shape = sel.value; update(); });

    var tools = el('div', 'scl-tools');
    function tool(text, handler) {
      var b = el('button', 'scl-btn', text);
      b.type = 'button';
      b.addEventListener('click', handler);
      tools.append(b);
      return b;
    }
    tool('Find best chirp scale', function () {
      var best = minimizeCrest(state.N, harmonicAmps(state.N, state.shape), { lo: 0, hi: 2, steps: 80 });
      state.c = Math.round(best.c * 20) / 20;
      cSlider.input.value = state.c;
      cSlider.output.textContent = cSlider.fmt(state.c);
      state.mode = 'schroeder';
      host.querySelectorAll('.scl-mode input').forEach(function (i) { i.checked = i.value === 'schroeder'; });
      update();
    });
    tool('New random phases', function () { state.seed = 1 + Math.floor(Math.random() * 1e6); update(); });
    host.append(tools);

    var wave = el('canvas', 'scl-canvas');
    wave.width = 900; wave.height = 240;
    wave.setAttribute('role', 'img');
    wave.setAttribute('aria-label', 'Two periods of the selected multisine over a grey ghost of the zero-phase waveform');
    var bars = el('canvas', 'scl-canvas scl-bars');
    bars.width = 900; bars.height = 130;
    bars.setAttribute('role', 'img');
    bars.setAttribute('aria-label', 'Harmonic magnitude bars, identical for every phase mode');
    host.append(wave, bars);
    var gw = wave.getContext('2d'), gb = bars.getContext('2d');

    var meter = el('div', 'scl-meter');
    host.append(meter);
    var readout = el('div', 'scl-readout');
    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'polite');
    host.append(readout);

    function drawWave() {
      var W = wave.width, H = wave.height, cur = result.modes[state.mode], zero = result.modes.zero;
      gw.fillStyle = '#060b12'; gw.fillRect(0, 0, W, H);
      var scale = (H / 2 - 12) / Math.max(zero.peak, 1e-9);
      var mid = H / 2;
      gw.strokeStyle = '#1e2a3a'; gw.lineWidth = 1; gw.beginPath(); gw.moveTo(0, mid + 0.5); gw.lineTo(W, mid + 0.5); gw.stroke();
      function trace(w, color, width) {
        gw.strokeStyle = color; gw.lineWidth = width; gw.beginPath();
        var P = w.length;
        for (var x = 0; x < W; x++) {
          var i = Math.floor(((x / (W - 1)) * 2 * P)) % P;
          var y = mid - w[i] * scale;
          if (x === 0) gw.moveTo(x, y); else gw.lineTo(x, y);
        }
        gw.stroke();
      }
      if (state.mode !== 'zero') trace(zero.wave, '#475569', 1);
      trace(cur.wave, '#22d3ee', 1.8);
      gw.setLineDash([6, 4]);
      gw.strokeStyle = '#fbbf24'; gw.lineWidth = 1;
      [cur.peak, -cur.peak].forEach(function (pk) {
        var y = mid - pk * scale; gw.beginPath(); gw.moveTo(0, y); gw.lineTo(W, y); gw.stroke();
      });
      gw.strokeStyle = '#4ade80';
      [cur.rms, -cur.rms].forEach(function (r) {
        var y = mid - r * scale; gw.beginPath(); gw.moveTo(0, y); gw.lineTo(W, y); gw.stroke();
      });
      gw.setLineDash([]);
    }

    function drawBars() {
      var W = bars.width, H = bars.height, N = result.amps.length;
      gb.fillStyle = '#060b12'; gb.fillRect(0, 0, W, H);
      var mags = harmonicMagnitudes(result.modes[state.mode].wave.subarray(0, result.params.period), N);
      var maxA = 1;
      for (var i = 0; i < N; i++) if (mags[i] > maxA) maxA = mags[i];
      var bw = W / N;
      gb.fillStyle = '#a78bfa';
      for (var k = 0; k < N; k++) {
        var h = (mags[k] / maxA) * (H - 10);
        gb.fillRect(k * bw + 1, H - h, Math.max(1, bw - 2), h);
      }
    }

    function drawMeter() {
      meter.textContent = '';
      var maxDb = 0;
      MODES.forEach(function (m) { maxDb = Math.max(maxDb, result.modes[m].db); });
      MODES.forEach(function (m) {
        var row = el('div', 'scl-row' + (m === state.mode ? ' scl-row-on' : ''));
        row.append(el('span', 'scl-row-name', MODE_LABEL[m]));
        var track = el('span', 'scl-track');
        var fill = el('span', 'scl-fill');
        fill.style.width = Math.max(2, (result.modes[m].db / Math.max(maxDb, 1)) * 100) + '%';
        track.append(fill);
        row.append(track, el('span', 'scl-row-val', result.modes[m].db.toFixed(2) + ' dB'));
        meter.append(row);
      });
    }

    function applyAudio() {
      if (!audio) return;
      var m = result.modes[state.mode];
      var coeffs = periodicWaveCoeffs(result.amps, m.phases);
      var wv = audio.ctx.createPeriodicWave(coeffs.real, coeffs.imag, { disableNormalization: true });
      audio.osc.setPeriodicWave(wv);
      audio.osc.frequency.setTargetAtTime(state.f0, audio.ctx.currentTime, 0.02);
      audio.gain.gain.setTargetAtTime(0.07 / Math.max(m.rms, 1e-6), audio.ctx.currentTime, 0.03);
    }

    function update() {
      result = analyze({ N: state.N, shape: state.shape, c: state.c, seed: state.seed, period: 960 });
      var cur = result.modes[state.mode];
      var z = result.modes.zero, s = result.modes.schroeder;
      drawWave(); drawBars(); drawMeter();
      readout.textContent = MODE_LABEL[state.mode] + ': crest factor ' + cur.cf.toFixed(2) + ' (' + cur.db.toFixed(2) +
        ' dB), peak ' + cur.peak.toFixed(2) + ', rms ' + cur.rms.toFixed(2) + '.  Zero phase ' + z.db.toFixed(2) +
        ' dB, Schroeder ' + s.db.toFixed(2) + ' dB (' + (z.db - s.db).toFixed(2) + ' dB lower).  ' +
        state.N + ' harmonics of ' + state.f0 + ' Hz, identical magnitudes in every mode.' + (audio ? '  Audio on.' : '');
      applyAudio();
    }

    function toggleAudio() {
      if (audio) {
        var old = audio;
        audio = null;
        old.gain.gain.setTargetAtTime(0, old.ctx.currentTime, 0.02);
        setTimeout(function () { try { old.osc.stop(); } catch (e) { /* ignore */ } old.ctx.close(); }, 120);
        audioBtn.textContent = 'Start audio';
        audioBtn.setAttribute('aria-pressed', 'false');
        update();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { readout.textContent = 'Web Audio is not available in this browser.'; return; }
      var ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start();
      audio = { ctx: ctx, osc: osc, gain: gain };
      if (ctx.state === 'suspended') ctx.resume();
      audioBtn.textContent = 'Stop audio';
      audioBtn.setAttribute('aria-pressed', 'true');
      update();
    }

    update();

    return {
      state: state,
      getResult: function () { return result; },
      destroy: function () {
        if (audio) toggleAudio();
        host.textContent = '';
        host.classList.remove('scl-root');
      }
    };
  }

  API.mount = mount;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.SchroederCrestLab = API;
})();
