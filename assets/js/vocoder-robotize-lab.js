/**
 * vocoder-robotize-lab.js
 * Real-time STFT phase-vocoder workbench: Normal, Robotize (zero phase), Whisperize (uniform random
 * phase) and spectral-bin masking, resynthesised with Hann windowed overlap-add.
 * Pure vanilla JS + Web Audio API, no libraries, no emojis.
 *
 * Engine (no DOM, runs in node and browsers):
 *   fft(re, im) / ifft(re, im)       in-place radix-2 transforms (ifft includes the 1/N scale)
 *   hann(N)                          periodic Hann window
 *   colaGain(win, hop)               sum of win^2 at the hop spacing (constant 1.5 for hop = N/4)
 *   transformSpectrum(re, im, o, r)  masking plus phase mode applied to one half-complex spectrum
 *   StreamStft                       streaming analysis / modify / synthesis overlap-add (hop = N/4)
 *   stftProcess(x, opts)             offline run of the same processor, latency compensated
 *   VoiceSource, makeRng             deterministic test signal generators
 *
 * Robotize replaces every bin by its magnitude (phase zeroed). The resynthesised frame is then a
 * symmetric pulse centred in the window, repeated every hop, so the pitch is sampleRate / hop.
 * Whisperize keeps magnitudes (scaled by WHISPER_GAIN to compensate incoherent overlap) and draws a fresh uniform phase for every bin of every frame, keeping
 * conjugate symmetry so the inverse transform stays real.
 *
 * UI: window.VocoderRobotizeLab.mount(container) builds the workbench.
 */
(function () {
  'use strict';

  var twiddleCache = {};

  function twiddles(n) {
    if (!twiddleCache[n]) {
      var cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
      for (var i = 0; i < n / 2; i++) {
        cos[i] = Math.cos((2 * Math.PI * i) / n);
        sin[i] = -Math.sin((2 * Math.PI * i) / n);
      }
      var rev = new Uint32Array(n);
      var bits = Math.round(Math.log2(n));
      for (var j = 0; j < n; j++) {
        var r = 0;
        for (var b = 0; b < bits; b++) r |= ((j >> b) & 1) << (bits - 1 - b);
        rev[j] = r;
      }
      twiddleCache[n] = { cos: cos, sin: sin, rev: rev };
    }
    return twiddleCache[n];
  }

  function transform(re, im, inverse) {
    var n = re.length;
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error('FFT size must be a power of two');
    var t = twiddles(n);
    for (var i = 0; i < n; i++) {
      var j = t.rev[i];
      if (j > i) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (var size = 2; size <= n; size <<= 1) {
      var half = size >> 1, step = n / size;
      for (var start = 0; start < n; start += size) {
        for (var k = 0; k < half; k++) {
          var wr = t.cos[k * step], wi = inverse ? -t.sin[k * step] : t.sin[k * step];
          var a = start + k, b = a + half;
          var xr = re[b] * wr - im[b] * wi;
          var xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
    if (inverse) for (var q = 0; q < n; q++) { re[q] /= n; im[q] /= n; }
  }

  function fft(re, im) { transform(re, im, false); }
  function ifft(re, im) { transform(re, im, true); }

  function hann(n) {
    var w = new Float64Array(n);
    for (var i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    return w;
  }

  /** Sum over overlapping frames of win^2 at a given offset (constant when COLA holds). */
  function colaSums(win, hop) {
    var n = win.length, out = new Float64Array(hop);
    for (var o = 0; o < hop; o++) {
      var s = 0;
      for (var k = o; k < n; k += hop) s += win[k] * win[k];
      out[o] = s;
    }
    return out;
  }

  function colaGain(win, hop) {
    var s = colaSums(win, hop);
    return s[0];
  }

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

  var MODES = ['normal', 'robotize', 'whisperize'];

  /**
   * Random phase spreads each frame's energy evenly across the window, so incoherent overlap-add
   * of Hann frames at hop N/4 returns only 3/8 * 1.5 / 1.5^2 = 1/4 of the power. Doubling the
   * magnitudes restores the input level (verified in the tests).
   */
  var WHISPER_GAIN = 2;

  /**
   * Apply mask and phase mode to a full complex spectrum of length N (bins 0..N-1, conjugate
   * symmetric on entry). Options: mode, sampleRate, lowHz, highHz, comb (keep bins with k % comb == 0;
   * 0 or 1 disables). Mutates re/im.
   */
  function transformSpectrum(re, im, o, rng) {
    var n = re.length, half = n / 2;
    var sr = o.sampleRate || 48000;
    var binHz = sr / n;
    var lo = o.lowHz > 0 ? Math.ceil(o.lowHz / binHz) : 0;
    var hi = o.highHz > 0 && o.highHz < sr / 2 ? Math.floor(o.highHz / binHz) : half;
    var comb = o.comb | 0;
    var k;
    for (k = 0; k <= half; k++) {
      var keep = k >= lo && k <= hi && (comb < 2 || k % comb === 0);
      if (!keep) {
        re[k] = 0; im[k] = 0;
        if (k > 0 && k < half) { re[n - k] = 0; im[n - k] = 0; }
      }
    }
    if (o.mode === 'robotize') {
      for (k = 0; k < n; k++) { re[k] = Math.hypot(re[k], im[k]); im[k] = 0; }
    } else if (o.mode === 'whisperize') {
      var rand = rng || Math.random;
      re[0] = WHISPER_GAIN * Math.hypot(re[0], im[0]); im[0] = 0;
      re[half] = WHISPER_GAIN * Math.hypot(re[half], im[half]); im[half] = 0;
      for (k = 1; k < half; k++) {
        var mag = WHISPER_GAIN * Math.hypot(re[k], im[k]);
        var ph = rand() * 2 * Math.PI;
        re[k] = mag * Math.cos(ph); im[k] = mag * Math.sin(ph);
        re[n - k] = re[k]; im[n - k] = -im[k];
      }
    }
  }

  /** Streaming STFT overlap-add processor with hop = N/4. Latency is N samples. */
  function StreamStft(opts) {
    var o = this.opts = Object.assign({ size: 1024, mode: 'normal', sampleRate: 48000, lowHz: 0, highHz: 0,
      comb: 0, seed: 1 }, opts || {});
    this.n = o.size;
    this.hop = this.n / 4;
    this.win = hann(this.n);
    this.norm = 1 / colaGain(this.win, this.hop);
    this.ring = new Float64Array(this.n);
    this.pos = 0;
    this.count = 0;
    this.acc = new Float64Array(this.n);
    this.ready = new Float64Array(this.hop);
    this.readIdx = 0;
    this.rng = makeRng(o.seed);
    this.re = new Float64Array(this.n);
    this.im = new Float64Array(this.n);
    this.inMag = new Float64Array(this.n / 2 + 1);
    this.outMag = new Float64Array(this.n / 2 + 1);
    this.lastImagPeak = 0;
    this.frames = 0;
  }

  StreamStft.prototype.setOptions = function (patch) { Object.assign(this.opts, patch); };

  StreamStft.prototype.frame = function () {
    var n = this.n, hop = this.hop, re = this.re, im = this.im, win = this.win, i;
    for (i = 0; i < n; i++) { re[i] = this.ring[(this.pos + i) % n] * win[i]; im[i] = 0; }
    fft(re, im);
    var half = n / 2;
    for (i = 0; i <= half; i++) this.inMag[i] = Math.hypot(re[i], im[i]);
    transformSpectrum(re, im, this.opts, this.rng);
    for (i = 0; i <= half; i++) this.outMag[i] = Math.hypot(re[i], im[i]);
    ifft(re, im);
    var peak = 0;
    for (i = 0; i < n; i++) { if (Math.abs(im[i]) > peak) peak = Math.abs(im[i]); }
    this.lastImagPeak = peak;
    for (i = 0; i < n; i++) this.acc[i] += re[i] * win[i] * this.norm;
    for (i = 0; i < hop; i++) this.ready[i] = this.acc[i];
    this.acc.copyWithin(0, hop);
    this.acc.fill(0, n - hop);
    this.frames++;
  };

  StreamStft.prototype.process = function (x) {
    this.ring[this.pos] = x;
    this.pos = (this.pos + 1) % this.n;
    var y = this.ready[this.readIdx++];
    if (++this.count % this.hop === 0) { this.frame(); this.readIdx = 0; }
    return y;
  };

  StreamStft.prototype.processBlock = function (input, output) {
    for (var i = 0; i < input.length; i++) output[i] = this.process(input[i]);
  };

  /** Offline processing with latency compensation; output has the length of x. */
  function stftProcess(x, opts) {
    var s = new StreamStft(opts);
    var n = s.n, out = new Float64Array(x.length);
    for (var i = 0; i < x.length + n; i++) {
      var y = s.process(i < x.length ? x[i] : 0);
      if (i >= n) out[i - n] = y;
    }
    return out;
  }

  /** Deterministic voice-like source: sawtooth glottal pulse through three formant resonators. */
  var VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410]];
  var MELODY = [0, 3, 7, 5, 3, 0, -2, 0];

  function VoiceSource(sampleRate, seed) {
    this.sr = sampleRate;
    this.rng = makeRng(seed || 7);
    this.t = 0;
    this.phase = 0;
    this.f = [{ y1: 0, y2: 0 }, { y1: 0, y2: 0 }, { y1: 0, y2: 0 }];
  }

  VoiceSource.prototype.next = function () {
    var sr = this.sr, note = Math.floor(this.t / (0.45 * sr)) % MELODY.length;
    var vowel = VOWELS[Math.floor(this.t / (0.9 * sr)) % VOWELS.length];
    var vib = 1 + 0.012 * Math.sin((2 * Math.PI * 5.2 * this.t) / sr);
    var f0 = 130.81 * Math.pow(2, MELODY[note] / 12) * vib;
    this.phase += f0 / sr;
    if (this.phase >= 1) this.phase -= 1;
    var src = (1 - 2 * this.phase) * 0.6 + (this.rng() - 0.5) * 0.04;
    var out = 0;
    for (var i = 0; i < 3; i++) {
      var fr = vowel[i], bw = 90 + 60 * i;
      var r = Math.exp((-Math.PI * bw) / sr);
      var b1 = 2 * r * Math.cos((2 * Math.PI * fr) / sr), b2 = -r * r;
      var s = this.f[i];
      var y = (1 - r) * src + b1 * s.y1 + b2 * s.y2;
      s.y2 = s.y1; s.y1 = y;
      out += y * (i === 0 ? 1 : 0.7 / i);
    }
    this.t++;
    return out * 1.6;
  };

  function makeSource(kind, sampleRate, seed) {
    if (kind === 'noise') {
      var rng = makeRng(seed || 3);
      return { next: function () { return (rng() * 2 - 1) * 0.5; } };
    }
    if (kind === 'chord') {
      var ph = [0, 0, 0], fr = [130.81, 164.81, 196.0];
      return { next: function () {
        var s = 0;
        for (var i = 0; i < 3; i++) { ph[i] = (ph[i] + fr[i] / sampleRate) % 1; s += (1 - 2 * ph[i]) * 0.2; }
        return s;
      } };
    }
    return new VoiceSource(sampleRate, seed);
  }

  var API = {
    fft: fft, ifft: ifft, hann: hann, colaSums: colaSums, colaGain: colaGain, makeRng: makeRng,
    transformSpectrum: transformSpectrum, StreamStft: StreamStft, stftProcess: stftProcess,
    VoiceSource: VoiceSource, makeSource: makeSource, MODES: MODES, WHISPER_GAIN: WHISPER_GAIN
  };

  /* ------------------------------------------------------------------ UI */

  var uid = 0;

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
    var id = 'vrl' + (++uid);
    host.textContent = '';
    host.classList.add('vrl-root');

    var state = { mode: 'normal', size: 1024, source: 'voice', lowHz: 0, highHz: 0, comb: 0, sr: 44100 };
    Object.assign(state, options && options.state);
    var source = null, stft = null;
    var audio = null, raf = 0, lastNow = 0, acc = 0;
    var recent = new Float32Array(2048), recentPos = 0;
    var reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    function rebuild() {
      source = makeSource(state.source, state.sr, 11);
      stft = new StreamStft({ size: state.size, mode: state.mode, sampleRate: state.sr, lowHz: state.lowHz,
        highHz: state.highHz, comb: state.comb, seed: 5 });
    }
    function sync() {
      stft.setOptions({ mode: state.mode, sampleRate: state.sr, lowHz: state.lowHz, highHz: state.highHz,
        comb: state.comb });
    }
    rebuild();

    host.append(el('h2', 'vrl-title', 'Phase Vocoder Robotize and Whisperize Workbench'));
    host.append(el('p', 'vrl-intro',
      'The signal is cut into overlapping Hann frames, transformed with an FFT, modified, and rebuilt by ' +
      'overlap-add. Zeroing every phase makes a robot at one pulse per hop; random phase keeps the spectrum ' +
      'but removes pitch, leaving a whisper.'));

    var bar = el('div', 'vrl-bar');
    var audioBtn = el('button', 'vrl-btn', 'Start audio');
    audioBtn.type = 'button';
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.addEventListener('click', toggleAudio);
    bar.append(audioBtn);

    var group = el('div', 'vrl-modes');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Processing mode');
    var modeInputs = {};
    [['normal', 'Normal'], ['robotize', 'Robotize'], ['whisperize', 'Whisperize']].forEach(function (m) {
      var lab = el('label', 'vrl-mode');
      var inp = el('input');
      inp.type = 'radio'; inp.name = id + '-mode'; inp.value = m[0];
      inp.checked = state.mode === m[0];
      inp.addEventListener('change', function () { if (inp.checked) { state.mode = m[0]; sync(); updateText(); } });
      lab.append(inp, el('span', '', m[1]));
      group.append(lab);
      modeInputs[m[0]] = inp;
    });
    bar.append(group);
    host.append(bar);

    var controls = el('div', 'vrl-controls');
    host.append(controls);
    function field(label, control, name) {
      var w = el('div', 'vrl-field');
      control.id = id + '-' + name;
      var l = el('label', 'vrl-label', label);
      l.htmlFor = control.id;
      w.append(l, control);
      controls.append(w);
      return w;
    }
    function select(name, label, items, value, apply) {
      var s = el('select', 'vrl-select');
      items.forEach(function (it) { var o = el('option', '', it[1]); o.value = it[0]; s.append(o); });
      s.value = String(value);
      field(label, s, name);
      s.addEventListener('change', function () { apply(s.value); });
      return s;
    }
    function slider(name, label, min, max, step, value, fmt, apply) {
      var inp = el('input', 'vrl-range');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
      var w = field(label, inp, name);
      var out = el('output', 'vrl-value', fmt(value));
      out.htmlFor = inp.id;
      w.append(out);
      inp.addEventListener('input', function () { var v = parseFloat(inp.value); out.textContent = fmt(v); apply(v); });
      return inp;
    }
    select('source', 'Source', [['voice', 'Synth voice'], ['chord', 'Saw chord'], ['noise', 'White noise']],
      state.source, function (v) { state.source = v; rebuild(); updateText(); });
    select('size', 'Frame size', [['512', '512 samples'], ['1024', '1024 samples'], ['2048', '2048 samples']],
      state.size, function (v) { state.size = parseInt(v, 10); rebuild(); updateText(); });
    slider('low', 'Mask below', 0, 4000, 50, state.lowHz,
      function (v) { return v === 0 ? 'off' : v + ' Hz'; }, function (v) { state.lowHz = v; sync(); });
    slider('high', 'Mask above', 500, 12000, 100, state.highHz || 12000,
      function (v) { return v >= 12000 ? 'off' : v + ' Hz'; },
      function (v) { state.highHz = v >= 12000 ? 0 : v; sync(); });
    select('comb', 'Bin comb mask', [['0', 'Off (all bins)'], ['2', 'Keep every 2nd bin'],
      ['4', 'Keep every 4th bin'], ['8', 'Keep every 8th bin']], state.comb,
      function (v) { state.comb = parseInt(v, 10); sync(); });

    var spec = el('canvas', 'vrl-canvas');
    spec.width = 900; spec.height = 260;
    spec.setAttribute('role', 'img');
    spec.setAttribute('aria-label', 'Spectrum of the input frame in grey and the processed frame in amber');
    var wave = el('canvas', 'vrl-canvas vrl-wave');
    wave.width = 900; wave.height = 140;
    wave.setAttribute('role', 'img');
    wave.setAttribute('aria-label', 'Output waveform of the most recent samples');
    host.append(spec, wave);
    var gs = spec.getContext('2d'), gw = wave.getContext('2d');

    var legend = el('p', 'vrl-legend');
    legend.append(el('span', 'vrl-key vrl-key-in', 'Input spectrum'));
    legend.append(el('span', 'vrl-key vrl-key-out', 'Processed spectrum'));
    host.append(legend);
    var readout = el('div', 'vrl-readout');
    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'polite');
    host.append(readout);

    function updateText() {
      var hop = stft.hop;
      var base = 'Mode ' + state.mode + '.  Frame ' + state.size + ', hop ' + hop + ', ' +
        (state.sr / state.size).toFixed(1) + ' Hz bins.  ';
      var extra = state.mode === 'robotize' ? 'Robot pitch ' + (state.sr / hop).toFixed(1) + ' Hz (sample rate / hop).'
        : state.mode === 'whisperize' ? 'Phases randomised every frame: no pitch.'
          : 'Original phases kept: transparent resynthesis.';
      readout.textContent = base + extra + (audio ? '  Audio on.' : '  Audio off.');
    }

    function render(n) {
      for (var i = 0; i < n; i++) {
        var y = stft.process(source.next());
        recent[recentPos] = y;
        recentPos = (recentPos + 1) % recent.length;
      }
    }

    function drawSpectrum() {
      var W = spec.width, H = spec.height, n = stft.n, half = n / 2;
      gs.fillStyle = '#060b12'; gs.fillRect(0, 0, W, H);
      gs.strokeStyle = '#1e2a3a'; gs.lineWidth = 1; gs.beginPath();
      for (var gy = 0; gy <= 5; gy++) { var yy = Math.round((gy * (H - 1)) / 5) + 0.5; gs.moveTo(0, yy); gs.lineTo(W, yy); }
      gs.stroke();
      var fMin = 40, fMax = state.sr / 2;
      gs.fillStyle = '#64748b'; gs.font = '11px sans-serif';
      [100, 1000, 10000].forEach(function (f) {
        var x = (Math.log(f / fMin) / Math.log(fMax / fMin)) * W;
        gs.fillRect(x, 0, 1, H); gs.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x + 3, H - 4);
      });
      function curve(mags, color, fill) {
        gs.strokeStyle = color; gs.lineWidth = 1.6; gs.beginPath();
        for (var x = 0; x < W; x++) {
          var f = fMin * Math.pow(fMax / fMin, x / (W - 1));
          var k = Math.min(half, Math.max(0, Math.round((f * n) / state.sr)));
          var db = 20 * Math.log10((mags[k] / (n / 4)) + 1e-6);
          var y = (1 - (db + 90) / 90) * (H - 14) + 4;
          y = Math.min(H - 1, Math.max(0, y));
          if (x === 0) gs.moveTo(x, y); else gs.lineTo(x, y);
        }
        gs.stroke();
      }
      curve(stft.inMag, '#64748b');
      curve(stft.outMag, '#fbbf24');
    }

    function drawWave() {
      var W = wave.width, H = wave.height;
      gw.fillStyle = '#060b12'; gw.fillRect(0, 0, W, H);
      gw.strokeStyle = '#1e2a3a'; gw.beginPath(); gw.moveTo(0, H / 2 + 0.5); gw.lineTo(W, H / 2 + 0.5); gw.stroke();
      gw.strokeStyle = '#22d3ee'; gw.lineWidth = 1.4; gw.beginPath();
      var len = recent.length;
      for (var x = 0; x < W; x++) {
        var idx = Math.floor((x / (W - 1)) * (len - 1));
        var v = recent[(recentPos + idx) % len];
        var y = H / 2 - Math.max(-1, Math.min(1, v)) * (H / 2 - 6);
        if (x === 0) gw.moveTo(x, y); else gw.lineTo(x, y);
      }
      gw.stroke();
    }

    var lastDraw = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      if (!audio) {
        acc += dt * state.sr;
        var n = Math.min(Math.floor(acc), 8192);
        acc -= Math.floor(acc);
        render(n);
      }
      if (now - lastDraw >= (reduced ? 200 : 0)) {
        lastDraw = now;
        drawSpectrum();
        drawWave();
      }
    }

    function toggleAudio() {
      if (audio) {
        var old = audio;
        audio = null;
        old.node.onaudioprocess = null;
        old.node.disconnect();
        old.ctx.close();
        state.sr = 44100;
        rebuild();
        audioBtn.textContent = 'Start audio';
        audioBtn.setAttribute('aria-pressed', 'false');
        updateText();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { readout.textContent = 'Web Audio is not available in this browser.'; return; }
      var ctx = new AC();
      state.sr = ctx.sampleRate;
      rebuild();
      var node = ctx.createScriptProcessor(1024, 0, 1);
      node.onaudioprocess = function (e) {
        var out = e.outputBuffer.getChannelData(0);
        for (var i = 0; i < out.length; i++) {
          var y = stft.process(source.next());
          out[i] = y * 0.6;
          recent[recentPos] = y;
          recentPos = (recentPos + 1) % recent.length;
        }
      };
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 9000;
      node.connect(lp); lp.connect(ctx.destination);
      audio = { ctx: ctx, node: node };
      if (ctx.state === 'suspended') ctx.resume();
      audioBtn.textContent = 'Stop audio';
      audioBtn.setAttribute('aria-pressed', 'true');
      updateText();
    }

    updateText();
    raf = requestAnimationFrame(frame);

    return {
      state: state,
      getProcessor: function () { return stft; },
      destroy: function () {
        cancelAnimationFrame(raf);
        if (audio) toggleAudio();
        host.textContent = '';
        host.classList.remove('vrl-root');
      }
    };
  }

  API.mount = mount;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.VocoderRobotizeLab = API;
})();
