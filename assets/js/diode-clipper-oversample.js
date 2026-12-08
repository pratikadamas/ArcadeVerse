/**
 * diode-clipper-oversample.js
 * Diode-clipper overdrive lab: a Shockley diode pair solved per sample (symmetric silicon, symmetric
 * germanium, or asymmetric germanium / double silicon), an input bias control for even harmonics, and
 * an optional 4x oversampling path (zero-stuffed polyphase half-band FIR up and down samplers) with a
 * live spectrum that colours aliased foldback red. Pure vanilla JS + Web Audio, no libraries, no emojis.
 *
 * Engine (no DOM, runs in node and browsers):
 *   diodeCurrent(v, cfg), diodeSlope(v, cfg)   Shockley currents of an anti-parallel diode pair
 *   solveClipper(vin, cfg, guess)              solves (vin - v) / R = I(v) with a bracketed Newton step
 *   CONFIGS                                    silicon | germanium | asymmetric diode parameters
 *   designHalfBand(taps, beta)                 Kaiser windowed half-band low-pass (gain 1 at DC)
 *   Upsampler2 / Downsampler2, Oversampler4    polyphase 2x stages, cascaded to 4x
 *   DiodeClipper                               drive, bias, mode and the oversampling switch
 *   fftReal, spectrumDb, analyzeTone           spectrum tools; analyzeTone separates harmonics from foldback
 *
 * Circuit: vin -> R (2.2k) -> node v, with the diode pair from v to ground. I(v) = Ip(v) - In(v) with
 * Ip = Isp (exp(v / (np Vt)) - 1) for forward bias and In = Isn (exp(-v / (nn Vt)) - 1) for reverse
 * bias. Symmetric pairs give odd-only harmonics; unequal diodes or a DC bias add even harmonics.
 *
 * UI: window.DiodeClipperLab.mount(container) builds the lab.
 */
(function () {
  'use strict';

  var VT = 0.025852;
  var R = 2200;

  var CONFIGS = {
    silicon: { name: 'Silicon pair (1N4148)', isp: 2.52e-9, np: 1.752, isn: 2.52e-9, nn: 1.752 },
    germanium: { name: 'Germanium pair (1N34A)', isp: 2e-7, np: 1.3, isn: 2e-7, nn: 1.3 },
    asymmetric: { name: 'Asymmetric: Ge up, 2x Si down', isp: 2e-7, np: 1.3, isn: 2.52e-9, nn: 3.504 }
  };

  function diodeCurrent(v, c) {
    return c.isp * (Math.exp(v / (c.np * VT)) - 1) - c.isn * (Math.exp(-v / (c.nn * VT)) - 1);
  }

  function diodeSlope(v, c) {
    return (c.isp / (c.np * VT)) * Math.exp(v / (c.np * VT)) + (c.isn / (c.nn * VT)) * Math.exp(-v / (c.nn * VT));
  }

  /**
   * Solve for the node voltage. The answer always lies between 0 and vin, so the search is bracketed:
   * a Newton step is used when it lands inside the bracket and converges fast, otherwise bisection
   * (the exponential makes plain Newton crawl when it starts far above the knee).
   */
  function solveClipper(vin, c, guess) {
    if (vin === 0) return 0;
    var lo = Math.min(0, vin), hi = Math.max(0, vin);
    var v = guess === undefined ? (vin > 0 ? 0.3 : -0.3) : guess;
    v = Math.max(lo, Math.min(hi, v));
    var dxOld = hi - lo, dx = dxOld;
    for (var it = 0; it < 100; it++) {
      var g = (vin - v) / R - diodeCurrent(v, c);
      var gp = -1 / R - diodeSlope(v, c);
      if (!isFinite(g)) {
        if (g === Infinity) lo = v; else hi = v;
        dxOld = dx; dx = (hi - lo) / 2; v = lo + dx;
        continue;
      }
      if (g > 0) lo = v; else hi = v;
      if (g === 0) break;
      if (((v - hi) * gp - g) * ((v - lo) * gp - g) > 0 || Math.abs(2 * g) > Math.abs(dxOld * gp)) {
        dxOld = dx; dx = (hi - lo) / 2; v = lo + dx;
      } else {
        dxOld = dx; dx = g / gp; v -= dx;
      }
      if (Math.abs(dx) < 1e-14) break;
    }
    return v;
  }

  /** Output level used to normalise every mode (largest clip level at a hard 10 V drive). */
  function clipLevel(c) {
    return Math.max(Math.abs(solveClipper(10, c)), Math.abs(solveClipper(-10, c)));
  }

  /* ---------------------------------------------------------- half-band FIR */

  function bessel0(x) {
    var sum = 1, term = 1;
    for (var k = 1; k < 40; k++) { term *= (x / (2 * k)) * (x / (2 * k)); sum += term; if (term < 1e-14 * sum) break; }
    return sum;
  }

  /** Odd length half-band low-pass: h[c +- 2j] = 0 for j >= 1, h[c] = 0.5, sum = 1. */
  function designHalfBand(taps, beta) {
    if (taps % 2 === 0) throw new Error('half-band length must be odd');
    var h = new Float64Array(taps), c = (taps - 1) / 2, i0 = bessel0(beta);
    for (var n = 0; n < taps; n++) {
      var m = n - c;
      var sinc = m === 0 ? 0.5 : Math.sin((Math.PI * m) / 2) / (Math.PI * m);
      var r = m / c;
      h[n] = sinc * (bessel0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0);
    }
    var s = 0;
    for (var k = 0; k < taps; k++) s += h[k];
    for (var q = 0; q < taps; q++) h[q] /= s;
    return h;
  }

  /** Zero-stuffed 2x interpolator computed as two polyphase branches (gain 2 restores amplitude). */
  function Upsampler2(h) {
    this.h = h;
    this.n = h.length;
    this.buf = new Float64Array(Math.ceil(h.length / 2) + 1);
    this.pos = 0;
  }
  Upsampler2.prototype.push = function (x, out, o) {
    var buf = this.buf, len = buf.length;
    this.pos = (this.pos + len - 1) % len;
    buf[this.pos] = x;
    for (var p = 0; p < 2; p++) {
      var acc = 0;
      for (var k = p, j = 0; k < this.n; k += 2, j++) acc += this.h[k] * buf[(this.pos + j) % len];
      out[o + p] = 2 * acc;
    }
  };

  /** FIR low-pass followed by decimation by 2, computed only at the kept samples. */
  function Downsampler2(h) {
    this.h = h;
    this.n = h.length;
    this.buf = new Float64Array(h.length);
    this.pos = 0;
    this.phase = 0;
  }
  Downsampler2.prototype.push = function (x) {
    var len = this.n;
    this.pos = (this.pos + len - 1) % len;
    this.buf[this.pos] = x;
    var emit = this.phase === 0;
    this.phase ^= 1;
    if (!emit) return null;
    var acc = 0;
    for (var k = 0; k < len; k++) acc += this.h[k] * this.buf[(this.pos + k) % len];
    return acc;
  };

  var STAGE1_TAPS = 63, STAGE2_TAPS = 23, BETA = 8;

  function Oversampler4() {
    this.h1 = designHalfBand(STAGE1_TAPS, BETA);
    this.h2 = designHalfBand(STAGE2_TAPS, BETA);
    this.up1 = new Upsampler2(this.h1);
    this.up2 = new Upsampler2(this.h2);
    this.dn2 = new Downsampler2(this.h2);
    this.dn1 = new Downsampler2(this.h1);
    this.tmp2 = new Float64Array(2);
    this.tmp4 = new Float64Array(4);
  }

  /** Total latency of the up + down chain in base-rate samples. */
  Oversampler4.latency = function () {
    return 2 * ((STAGE1_TAPS - 1) / 4 + (STAGE2_TAPS - 1) / 8);
  };

  /** Interpolate one input sample into four samples at 4x rate (written to out[0..3]). */
  Oversampler4.prototype.up = function (x, out) {
    this.up1.push(x, this.tmp2, 0);
    this.up2.push(this.tmp2[0], out, 0);
    this.up2.push(this.tmp2[1], out, 2);
  };

  /** Filter and decimate four samples at 4x rate back to one sample. */
  Oversampler4.prototype.down = function (u) {
    var a = this.dn2.push(u[0]);
    this.dn2.push(u[1]);
    var c = this.dn2.push(u[2]);
    this.dn2.push(u[3]);
    var r = this.dn1.push(a);
    this.dn1.push(c);
    return r;
  };

  /* ------------------------------------------------------------- the clipper */

  function DiodeClipper(opts) {
    this.o = Object.assign({ mode: 'silicon', driveDb: 30, bias: 0, oversample: true, inputScale: 0.3 }, opts || {});
    this.os = new Oversampler4();
    this.u = new Float64Array(4);
    this.guess = 0;
    this.refresh();
  }

  DiodeClipper.prototype.refresh = function () {
    var c = CONFIGS[this.o.mode] || CONFIGS.silicon;
    this.cfg = c;
    this.level = clipLevel(c);
    this.gain = this.o.inputScale * Math.pow(10, this.o.driveDb / 20);
    this.dc = solveClipper(this.o.bias, c) / this.level;
  };

  DiodeClipper.prototype.set = function (patch) {
    Object.assign(this.o, patch);
    this.refresh();
  };

  /** Static transfer: one input sample through the diode network (no oversampling), DC removed. */
  DiodeClipper.prototype.shape = function (x) {
    var v = solveClipper(x * this.gain + this.o.bias, this.cfg, this.guess);
    this.guess = v;
    return v / this.level - this.dc;
  };

  DiodeClipper.prototype.process = function (x) {
    if (!this.o.oversample) return this.shape(x);
    var u = this.u;
    this.os.up(x, u);
    for (var i = 0; i < 4; i++) u[i] = this.shape(u[i]);
    return this.os.down(u);
  };

  /* ------------------------------------------------------------ spectrum tools */

  function fftReal(re, im) {
    var n = re.length, i, j, k;
    for (i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < len / 2; k++) {
          var a = i + k, b = a + len / 2;
          var xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }

  /** Hann windowed magnitude spectrum (amplitude units: a full-scale coherent sine reads 1.0). */
  function spectrumMag(x) {
    var n = x.length, re = new Float64Array(n), im = new Float64Array(n), s = 0;
    for (var i = 0; i < n; i++) { var w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); re[i] = x[i] * w; s += w; }
    fftReal(re, im);
    var mag = new Float64Array(n / 2 + 1);
    for (var k = 0; k <= n / 2; k++) mag[k] = (2 * Math.hypot(re[k], im[k])) / s;
    return mag;
  }

  function spectrumDb(x) {
    var m = spectrumMag(x), out = new Float64Array(m.length);
    for (var k = 0; k < m.length; k++) out[k] = 20 * Math.log10(m[k] + 1e-12);
    return out;
  }

  /** Which bins belong to true harmonics of a coherent tone at bin k0 (within +-2 bins). */
  function harmonicMask(k0, n) {
    var mask = new Uint8Array(n / 2 + 1);
    for (var m = 1; m * k0 <= n / 2; m++) {
      for (var d = -2; d <= 2; d++) { var b = m * k0 + d; if (b >= 0 && b <= n / 2) mask[b] = 1; }
    }
    for (var z = 0; z <= 2; z++) mask[z] = 1;
    return mask;
  }

  /** Harmonic levels (amplitude relative to the fundamental) and foldback power for a coherent tone. */
  function analyzeTone(x, k0) {
    var n = x.length, mag = spectrumMag(x), mask = harmonicMask(k0, n);
    var fund = 0, i, maxH = Math.floor(n / 2 / k0), harmonics = [];
    for (var m = 1; m <= maxH; m++) {
      var best = 0;
      for (var d = -1; d <= 1; d++) best = Math.max(best, mag[m * k0 + d] || 0);
      harmonics.push(best);
    }
    fund = harmonics[0];
    var alias = 0, total = 0;
    for (i = 3; i < mag.length; i++) {
      total += mag[i] * mag[i];
      if (!mask[i]) alias += mag[i] * mag[i];
    }
    return {
      fundamental: fund,
      harmonics: harmonics,
      harmonicDb: harmonics.map(function (h) { return 20 * Math.log10(h / fund + 1e-12); }),
      aliasPower: alias,
      aliasDb: 10 * Math.log10(alias / total + 1e-15),
      mask: mask
    };
  }

  var API = {
    CONFIGS: CONFIGS, diodeCurrent: diodeCurrent, diodeSlope: diodeSlope, solveClipper: solveClipper,
    clipLevel: clipLevel, designHalfBand: designHalfBand, Upsampler2: Upsampler2, Downsampler2: Downsampler2,
    Oversampler4: Oversampler4, DiodeClipper: DiodeClipper, fftReal: fftReal, spectrumMag: spectrumMag,
    spectrumDb: spectrumDb, harmonicMask: harmonicMask, analyzeTone: analyzeTone, R: R, VT: VT
  };

  /* ------------------------------------------------------------------ UI */

  var uid = 0;
  var NOTES = [['A', 261.63, 'C4'], ['S', 293.66, 'D4'], ['D', 329.63, 'E4'], ['F', 392.0, 'G4'],
    ['G', 440.0, 'A4'], ['H', 523.25, 'C5'], ['J', 587.33, 'D5'], ['K', 659.25, 'E5']];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function mount(container, options) {
    if (typeof document === 'undefined') throw new Error('mount requires a DOM');
    var host = typeof container === 'string' ? document.getElementById(container) : container;
    if (!host) throw new Error('mount: container not found');
    var id = 'dco' + (++uid);
    host.textContent = '';
    host.classList.add('dco-root');

    var SR = 48000, N = 4096;
    var state = Object.assign({ mode: 'silicon', driveDb: 36, bias: 0, oversample: false, source: 'tone', toneHz: 3000,
      latch: false }, options && options.state);
    var clipper = new DiodeClipper({ mode: state.mode, driveDb: state.driveDb, bias: state.bias, oversample: state.oversample });
    var ring = new Float32Array(N), ringPos = 0;
    var phase = 0, voices = {}, audio = null, raf = 0, lastNow = 0, acc = 0, lastDraw = 0;
    var analysis = null;
    var reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* An odd bin is coprime with N, so aliased harmonics land between the true ones instead of on them. */
    function toneBin() {
      var k = Math.max(3, Math.round((state.toneHz * N) / SR));
      return k % 2 === 0 ? k + 1 : k;
    }

    function nextSample() {
      var x = 0;
      if (state.source === 'tone') {
        phase += toneBin() / N;
        if (phase >= 1) phase -= 1;
        x = Math.sin(2 * Math.PI * phase);
      } else {
        for (var key in voices) {
          var v = voices[key];
          v.env += ((v.on ? 1 : 0) - v.env) * 0.004;
          v.ph += v.f / SR; if (v.ph >= 1) v.ph -= 1;
          x += Math.sin(2 * Math.PI * v.ph) * v.env;
          if (!v.on && v.env < 0.0005) delete voices[key];
        }
        x = x * 0.6;
      }
      return clipper.process(x);
    }

    host.append(el('h2', 'dco-title', 'Diode Clipper and 4x Oversampling Lab'));
    host.append(el('p', 'dco-intro',
      'A resistor and a pair of diodes clip the signal; the diode equation is solved for every sample. Silicon ' +
      'and germanium pairs add only odd harmonics. Asymmetric diodes or DC bias add even ones. High harmonics ' +
      'above half the sample rate fold back as inharmonic spikes (red) unless 4x oversampling is switched on.'));

    var bar = el('div', 'dco-bar');
    var audioBtn = el('button', 'dco-btn', 'Start audio');
    audioBtn.type = 'button';
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.addEventListener('click', toggleAudio);
    bar.append(audioBtn);
    var osBtn = el('button', 'dco-btn', '4x oversampling: off');
    osBtn.type = 'button';
    osBtn.setAttribute('aria-pressed', 'false');
    osBtn.addEventListener('click', function () {
      state.oversample = !state.oversample;
      clipper.set({ oversample: state.oversample });
      clipper.os = new Oversampler4();
      syncUi();
    });
    bar.append(osBtn);
    host.append(bar);

    var controls = el('div', 'dco-controls');
    host.append(controls);
    function field(label, control, name) {
      var w = el('div', 'dco-field');
      control.id = id + '-' + name;
      var l = el('label', 'dco-label', label);
      l.htmlFor = control.id;
      w.append(l, control);
      controls.append(w);
      return w;
    }
    function slider(name, label, min, max, step, value, fmt, apply) {
      var inp = el('input', 'dco-range');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
      var w = field(label, inp, name);
      var out = el('output', 'dco-value', fmt(value));
      out.htmlFor = inp.id;
      w.append(out);
      inp.addEventListener('input', function () { var v = parseFloat(inp.value); out.textContent = fmt(v); apply(v); });
      return inp;
    }
    function select(name, label, items, value, apply) {
      var s = el('select', 'dco-select');
      items.forEach(function (it) { var o = el('option', '', it[1]); o.value = it[0]; s.append(o); });
      s.value = value;
      field(label, s, name);
      s.addEventListener('change', function () { apply(s.value); });
      return s;
    }
    select('mode', 'Diodes', [['silicon', CONFIGS.silicon.name], ['germanium', CONFIGS.germanium.name],
      ['asymmetric', CONFIGS.asymmetric.name]], state.mode, function (v) { state.mode = v; clipper.set({ mode: v }); syncUi(); });
    slider('drive', 'Drive', 0, 50, 1, state.driveDb, function (v) { return v + ' dB'; },
      function (v) { state.driveDb = v; clipper.set({ driveDb: v }); syncUi(); });
    slider('bias', 'Input bias', -0.5, 0.5, 0.01, state.bias, function (v) { return v.toFixed(2) + ' V'; },
      function (v) { state.bias = v; clipper.set({ bias: v }); syncUi(); });
    select('source', 'Source', [['tone', 'Test sine'], ['keys', 'Polyphonic keys']], state.source,
      function (v) { state.source = v; syncUi(); });
    var toneSlider = slider('tone', 'Test tone', 500, 9000, 50, state.toneHz, function (v) { return v + ' Hz'; },
      function (v) { state.toneHz = v; });

    var keysBox = el('div', 'dco-keys');
    keysBox.setAttribute('role', 'group');
    keysBox.setAttribute('aria-label', 'Polyphonic keys, keyboard letters A to K');
    var keyEls = {};
    function noteOn(i) {
      var n = NOTES[i];
      var v = voices[i];
      if (state.latch && v && v.on) { noteOff(i, true); return; }
      voices[i] = { f: n[1], ph: v ? v.ph : 0, env: v ? v.env : 0, on: true };
      keyEls[i].classList.add('dco-key-on');
      keyEls[i].setAttribute('aria-pressed', 'true');
    }
    function noteOff(i, force) {
      if (state.latch && !force) return;
      if (voices[i]) voices[i].on = false;
      keyEls[i].classList.remove('dco-key-on');
      keyEls[i].setAttribute('aria-pressed', 'false');
    }
    NOTES.forEach(function (n, i) {
      var b = el('button', 'dco-key', n[2]);
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', 'Note ' + n[2] + ', key ' + n[0]);
      b.append(el('small', 'dco-key-hint', n[0]));
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); noteOn(i); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { noteOff(i); }); });
      b.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); noteOn(i); } });
      b.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') noteOff(i); });
      keyEls[i] = b;
      keysBox.append(b);
    });
    var latch = el('input', 'dco-check');
    latch.type = 'checkbox';
    latch.id = id + '-latch';
    var latchLab = el('label', 'dco-latch', 'Latch keys');
    latchLab.htmlFor = latch.id;
    latch.addEventListener('change', function () {
      state.latch = latch.checked;
      if (!latch.checked) for (var i = 0; i < NOTES.length; i++) noteOff(i, true);
    });
    var keyRow = el('div', 'dco-keyrow');
    keyRow.append(keysBox, latch, latchLab);
    host.append(keyRow);
    host.addEventListener('keydown', function (e) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' && e.target.type === 'range') return;
      var i = NOTES.findIndex(function (n) { return n[0].toLowerCase() === e.key.toLowerCase(); });
      if (i >= 0 && state.source === 'keys') noteOn(i);
    });
    host.addEventListener('keyup', function (e) {
      var i = NOTES.findIndex(function (n) { return n[0].toLowerCase() === e.key.toLowerCase(); });
      if (i >= 0) noteOff(i);
    });

    var canvas = el('canvas', 'dco-canvas');
    canvas.width = 900; canvas.height = 280;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Output spectrum in dB. Cyan lines are true harmonics, red lines are aliased foldback.');
    host.append(canvas);
    var g = canvas.getContext('2d');
    var legend = el('p', 'dco-legend');
    legend.append(el('span', 'dco-key-h', 'True harmonics'));
    legend.append(el('span', 'dco-key-a', 'Aliased foldback'));
    host.append(legend);
    var readout = el('div', 'dco-readout');
    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'polite');
    host.append(readout);

    function syncUi() {
      osBtn.textContent = '4x oversampling: ' + (state.oversample ? 'on' : 'off');
      osBtn.setAttribute('aria-pressed', String(state.oversample));
      toneSlider.disabled = state.source !== 'tone';
      keysBox.classList.toggle('dco-dim', state.source !== 'keys');
    }

    function draw() {
      var W = canvas.width, H = canvas.height;
      var db = spectrumDb(concatRing());
      g.fillStyle = '#060b12'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#1e2a3a'; g.lineWidth = 1; g.beginPath();
      for (var gy = 0; gy <= 6; gy++) { var yy = Math.round((gy * (H - 1)) / 6) + 0.5; g.moveTo(0, yy); g.lineTo(W, yy); }
      g.stroke();
      g.fillStyle = '#64748b'; g.font = '11px sans-serif';
      for (var f = 0; f <= SR / 2; f += 4000) { var fx = (f / (SR / 2)) * (W - 1); g.fillText(f / 1000 + 'k', fx + 3, H - 4); }
      var half = N / 2, tone = state.source === 'tone';
      var mask = tone ? harmonicMask(toneBin(), N) : null;
      analysis = tone ? analyzeTone(concatRing(), toneBin()) : null;
      for (var k = 3; k <= half; k++) {
        var x = (k / half) * (W - 1);
        var y = (1 - (db[k] + 120) / 120) * (H - 16);
        y = Math.max(0, Math.min(H - 16, y));
        g.strokeStyle = !tone ? '#fbbf24' : (mask[k] ? '#22d3ee' : '#f87171');
        g.beginPath(); g.moveTo(x, H - 16); g.lineTo(x, y); g.stroke();
      }
      var evenOdd = '';
      if (analysis && analysis.harmonicDb.length > 2) {
        evenOdd = '2nd harmonic ' + analysis.harmonicDb[1].toFixed(1) + ' dB, 3rd ' + analysis.harmonicDb[2].toFixed(1) +
          ' dB.  Aliased foldback ' + analysis.aliasDb.toFixed(1) + ' dB of total.  ';
      }
      readout.textContent = CONFIGS[state.mode].name + ', drive ' + state.driveDb + ' dB, bias ' + state.bias.toFixed(2) +
        ' V, 4x oversampling ' + (state.oversample ? 'ON' : 'off') + '.  ' + evenOdd + (audio ? 'Audio on.' : 'Audio off.');
    }

    function concatRing() {
      var out = new Float64Array(N);
      for (var i = 0; i < N; i++) out[i] = ring[(ringPos + i) % N];
      return out;
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      if (!audio) {
        acc += dt * SR;
        var n = Math.min(Math.floor(acc), 4096);
        acc -= Math.floor(acc);
        for (var i = 0; i < n; i++) { ring[ringPos] = nextSample(); ringPos = (ringPos + 1) % N; }
      }
      if (now - lastDraw >= (reduced ? 250 : 40)) { lastDraw = now; draw(); }
    }

    function toggleAudio() {
      if (audio) {
        var old = audio;
        audio = null;
        old.node.onaudioprocess = null;
        old.node.disconnect();
        old.ctx.close();
        SR = 48000;
        audioBtn.textContent = 'Start audio';
        audioBtn.setAttribute('aria-pressed', 'false');
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { readout.textContent = 'Web Audio is not available in this browser.'; return; }
      var ctx = new AC({ sampleRate: 48000 });
      SR = ctx.sampleRate;
      var node = ctx.createScriptProcessor(1024, 0, 1);
      node.onaudioprocess = function (e) {
        var out = e.outputBuffer.getChannelData(0);
        for (var i = 0; i < out.length; i++) {
          var y = nextSample();
          out[i] = y * 0.25;
          ring[ringPos] = y; ringPos = (ringPos + 1) % N;
        }
      };
      node.connect(ctx.destination);
      audio = { ctx: ctx, node: node };
      if (ctx.state === 'suspended') ctx.resume();
      audioBtn.textContent = 'Stop audio';
      audioBtn.setAttribute('aria-pressed', 'true');
    }

    syncUi();
    raf = requestAnimationFrame(frame);

    return {
      state: state,
      clipper: clipper,
      getAnalysis: function () { return analysis; },
      noteOn: noteOn,
      noteOff: noteOff,
      destroy: function () {
        cancelAnimationFrame(raf);
        if (audio) toggleAudio();
        host.textContent = '';
        host.classList.remove('dco-root');
      }
    };
  }

  API.mount = mount;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.DiodeClipperLab = API;
})();
