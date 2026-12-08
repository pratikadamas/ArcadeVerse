/**
 * sample-hold-slew-lab.js
 * Buchla-style random-source Sample-and-Hold with an asymmetric slew limiter and a
 * dual-trace oscilloscope driving a small polyphonic Web Audio synth.
 * Pure vanilla JS, no libraries, no emojis.
 *
 * Engine (no DOM, runs in node and browsers):
 *   makeRng(seed)                 deterministic mulberry32 generator
 *   SampleHoldSlew                streaming engine. Each voice owns a source, a clock-triggered sampler
 *                                 (held CV: a staircase that only changes on a clock edge) and a slew
 *                                 limiter with separate rise and fall behaviour (linear or exponential).
 *   renderCV(params, seconds)     offline render of { clock, held, slewed } arrays for tests
 *   slewStep(y, x, p, dt)         one slew-limiter step (pure)
 *   quantizeSemitones(cv, depth)  snap a CV value to whole semitones
 *   cvToFrequency(...)            1 V/oct style CV to Hz mapping
 *
 * CV range is -1..1. Linear slew moves at most 2/riseTime per second upward and 2/fallTime per second
 * downward (full scale in the stated time). Exponential slew uses a one-pole low-pass whose time
 * constant is riseTime going up and fallTime going down.
 *
 * UI: window.SampleHoldSlewLab.mount(container) builds the lab.
 */
(function () {
  'use strict';

  var CV_SPAN = 2;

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

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /** One slew limiter step. p = { rise, fall, shape } with times in seconds. Returns the new output. */
  function slewStep(y, x, p, dt) {
    var rising = x > y;
    var t = rising ? p.rise : p.fall;
    if (!(t > 0)) return x;
    if (p.shape === 'exp') {
      return y + (x - y) * (1 - Math.exp(-dt / t));
    }
    var maxStep = (CV_SPAN / t) * dt;
    return rising ? Math.min(x, y + maxStep) : Math.max(x, y - maxStep);
  }

  function quantizeSemitones(cv, depthSemitones) {
    var semis = cv * depthSemitones;
    return Math.round(semis) / depthSemitones;
  }

  function cvToFrequency(cv, baseHz, depthSemitones) {
    return baseHz * Math.pow(2, (cv * depthSemitones) / 12);
  }

  var SOURCES = ['noise', 'walk', 'sine', 'saw'];

  function DEFAULTS() {
    return {
      sampleRate: 1000,
      clockHz: 3,
      pulseWidth: 0.5,
      rise: 0.08,
      fall: 0.3,
      shape: 'linear',
      source: 'noise',
      voices: 3,
      seed: 12345,
      quantize: false,
      depth: 12
    };
  }

  function SampleHoldSlew(params) {
    this.p = Object.assign(DEFAULTS(), params || {});
    this.reset();
  }

  SampleHoldSlew.prototype.reset = function () {
    var p = this.p;
    this.rng = makeRng(p.seed);
    this.clockPhase = 0;
    this.firstSample = true;
    this.tick = 0;
    this.voices = [];
    for (var i = 0; i < Math.max(1, p.voices | 0); i++) {
      this.voices.push({ walk: this.rng() * 2 - 1, src: 0, held: 0, slewed: 0, started: false });
    }
  };

  SampleHoldSlew.prototype.setParams = function (patch) {
    Object.assign(this.p, patch);
    if (patch.seed !== undefined || patch.voices !== undefined) this.reset();
  };

  /** Advance one engine sample. Returns { clock, trigger, voices:[{ src, held, slewed }] }. */
  SampleHoldSlew.prototype.step = function () {
    var p = this.p;
    var dt = 1 / p.sampleRate;
    var trigger = false;
    this.clockPhase += p.clockHz * dt;
    if (this.firstSample || this.clockPhase >= 1) {
      this.clockPhase -= Math.floor(this.clockPhase);
      trigger = true;
      this.firstSample = false;
    }
    var clockHigh = this.clockPhase < p.pulseWidth;
    var t = this.tick * dt;
    this.tick++;
    var out = [];
    for (var i = 0; i < this.voices.length; i++) {
      var v = this.voices[i];
      var s;
      if (p.source === 'noise') {
        s = this.rng() * 2 - 1;
      } else if (p.source === 'walk') {
        v.walk = clamp(v.walk + (this.rng() - 0.5) * 0.06, -1, 1);
        s = v.walk;
      } else if (p.source === 'sine') {
        s = Math.sin(2 * Math.PI * (0.31 + 0.11 * i) * t);
      } else {
        s = ((((0.23 + 0.07 * i) * t) % 1) * 2) - 1;
      }
      v.src = s;
      if (trigger) {
        v.held = p.quantize ? quantizeSemitones(s, p.depth) : s;
      }
      v.slewed = slewStep(v.slewed, v.held, p, dt);
      out.push({ src: s, held: v.held, slewed: v.slewed });
    }
    return { clock: clockHigh ? 1 : 0, trigger: trigger, voices: out };
  };

  /** Offline render of voice 0 for tests and diagnostics. */
  function renderCV(params, seconds) {
    var eng = new SampleHoldSlew(params);
    var n = Math.round(seconds * eng.p.sampleRate);
    var clock = new Float64Array(n), held = new Float64Array(n), slewed = new Float64Array(n);
    var triggers = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      var r = eng.step();
      clock[i] = r.clock;
      triggers[i] = r.trigger ? 1 : 0;
      held[i] = r.voices[0].held;
      slewed[i] = r.voices[0].slewed;
    }
    return { clock: clock, held: held, slewed: slewed, triggers: triggers, sampleRate: eng.p.sampleRate };
  }

  /** Stats used by tests and the readout: slopes (units per second) while rising and falling. */
  function slopeStats(slewed, sampleRate) {
    var maxRise = 0, maxFall = 0;
    for (var i = 1; i < slewed.length; i++) {
      var d = (slewed[i] - slewed[i - 1]) * sampleRate;
      if (d > maxRise) maxRise = d;
      if (-d > maxFall) maxFall = -d;
    }
    return { maxRise: maxRise, maxFall: maxFall };
  }

  /** Lengths of the distinct stair steps in a held trace (changes happen only on triggers). */
  function countHeldSteps(held) {
    var n = held.length ? 1 : 0;
    for (var i = 1; i < held.length; i++) if (held[i] !== held[i - 1]) n++;
    return n;
  }

  var API = {
    makeRng: makeRng, slewStep: slewStep, quantizeSemitones: quantizeSemitones,
    cvToFrequency: cvToFrequency, SampleHoldSlew: SampleHoldSlew, renderCV: renderCV,
    slopeStats: slopeStats, countHeldSteps: countHeldSteps, DEFAULTS: DEFAULTS, SOURCES: SOURCES
  };

  /* ------------------------------------------------------------------ UI */

  var uid = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var VOICE_COLORS = ['#fbbf24', '#f472b6', '#a78bfa', '#34d399'];

  function mount(container, options) {
    if (typeof document === 'undefined') throw new Error('mount requires a DOM');
    var host = typeof container === 'string' ? document.getElementById(container) : container;
    if (!host) throw new Error('mount: container not found');
    var id = 'shs' + (++uid);
    host.textContent = '';
    host.classList.add('shs-root');

    var engine = new SampleHoldSlew(Object.assign({}, options && options.params));
    var HIST = 4000;
    var hist = { held: new Float32Array(HIST), clock: new Float32Array(HIST), slew: [], head: 0, filled: 0 };
    function allocHist() {
      hist.slew = [];
      for (var i = 0; i < engine.p.voices; i++) hist.slew.push(new Float32Array(HIST));
    }
    allocHist();

    var audio = null;
    var running = true;
    var lastNow = 0;
    var acc = 0;
    var raf = 0;
    var lastDraw = 0;
    var reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    host.append(el('h2', 'shs-title', 'Sample-and-Hold and Slew Limiter Lab'));
    host.append(el('p', 'shs-intro',
      'A clock samples a random source and holds each value until the next tick, giving a staircase control ' +
      'voltage. The slew limiter then glides between steps with separate rise and fall times. Both traces ' +
      'steer the pitch of the synth voices.'));

    var bar = el('div', 'shs-bar');
    function button(text, handler) {
      var b = el('button', 'shs-btn', text);
      b.type = 'button';
      b.addEventListener('click', handler);
      bar.append(b);
      return b;
    }
    var audioBtn = button('Start audio', toggleAudio);
    var pauseBtn = button('Pause scope', function () {
      running = !running;
      pauseBtn.textContent = running ? 'Pause scope' : 'Resume scope';
      pauseBtn.setAttribute('aria-pressed', String(!running));
    });
    pauseBtn.setAttribute('aria-pressed', 'false');
    button('New random seed', function () {
      var s = 1 + Math.floor(Math.random() * 1e9);
      engine.setParams({ seed: s });
      seedOut.textContent = 'seed ' + s;
    });
    var seedOut = el('span', 'shs-seed', 'seed ' + engine.p.seed);
    bar.append(seedOut);
    host.append(bar);

    var controls = el('div', 'shs-controls');
    host.append(controls);

    function field(label, control, name) {
      var w = el('div', 'shs-field');
      control.id = id + '-' + name;
      var l = el('label', 'shs-label', label);
      l.htmlFor = control.id;
      w.append(l, control);
      controls.append(w);
      return w;
    }
    function slider(name, label, min, max, step, value, fmt, apply) {
      var inp = el('input', 'shs-range');
      inp.type = 'range';
      inp.min = min; inp.max = max; inp.step = step; inp.value = value;
      var w = field(label, inp, name);
      var out = el('output', 'shs-value', fmt(value));
      out.htmlFor = inp.id;
      w.append(out);
      inp.addEventListener('input', function () {
        var v = parseFloat(inp.value);
        out.textContent = fmt(v);
        apply(v);
      });
      return inp;
    }
    function select(name, label, items, value, apply) {
      var s = el('select', 'shs-select');
      items.forEach(function (it) {
        var o = el('option', '', it[1]);
        o.value = it[0];
        s.append(o);
      });
      s.value = value;
      field(label, s, name);
      s.addEventListener('change', function () { apply(s.value); });
      return s;
    }

    slider('clock', 'Clock rate', 0.5, 16, 0.1, engine.p.clockHz,
      function (v) { return v.toFixed(1) + ' Hz'; }, function (v) { engine.setParams({ clockHz: v }); });
    slider('rise', 'Rise slew', 0, 1.5, 0.01, engine.p.rise,
      function (v) { return v === 0 ? 'off' : (v * 1000).toFixed(0) + ' ms'; },
      function (v) { engine.setParams({ rise: v }); });
    slider('fall', 'Fall slew', 0, 1.5, 0.01, engine.p.fall,
      function (v) { return v === 0 ? 'off' : (v * 1000).toFixed(0) + ' ms'; },
      function (v) { engine.setParams({ fall: v }); });
    slider('depth', 'Pitch range', 1, 36, 1, engine.p.depth,
      function (v) { return '+/- ' + v + ' st'; }, function (v) { engine.setParams({ depth: v }); });
    slider('voices', 'Voices', 1, 4, 1, engine.p.voices,
      function (v) { return String(v); },
      function (v) { engine.setParams({ voices: v }); allocHist(); hist.head = 0; hist.filled = 0; });
    select('shape', 'Slew curve', [['linear', 'Linear ramp'], ['exp', 'Exponential']], engine.p.shape,
      function (v) { engine.setParams({ shape: v }); });
    select('source', 'Random source', [['noise', 'White noise'], ['walk', 'Random walk'],
      ['sine', 'Sine LFO'], ['saw', 'Sawtooth LFO']], engine.p.source,
      function (v) { engine.setParams({ source: v }); });
    var q = el('input', 'shs-check');
    q.type = 'checkbox';
    var qw = field('Quantize to semitones', q, 'quant');
    qw.classList.add('shs-field-check');
    q.addEventListener('change', function () { engine.setParams({ quantize: q.checked }); });

    var canvas = el('canvas', 'shs-scope');
    canvas.width = 900; canvas.height = 300;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label',
      'Dual trace oscilloscope. Cyan staircase is the held control voltage, coloured curves are the slewed voices.');
    host.append(canvas);
    var g = canvas.getContext('2d');

    var legend = el('p', 'shs-legend');
    legend.append(el('span', 'shs-key shs-key-held', 'Held CV (staircase)'));
    legend.append(el('span', 'shs-key shs-key-slew', 'Slewed CV per voice'));
    legend.append(el('span', 'shs-key shs-key-clock', 'Clock'));
    host.append(legend);

    var readout = el('div', 'shs-readout');
    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'off');
    host.append(readout);

    function pushHistory(r) {
      var h = hist.head;
      hist.held[h] = r.voices[0].held;
      hist.clock[h] = r.clock;
      for (var i = 0; i < hist.slew.length; i++) hist.slew[i][h] = r.voices[i].slewed;
      hist.head = (h + 1) % HIST;
      if (hist.filled < HIST) hist.filled++;
    }

    function scheduleAudio(r) {
      if (!audio) return;
      var ctx = audio.ctx;
      var when = Math.max(audio.cursor, ctx.currentTime + 0.03);
      audio.cursor = when + 1 / engine.p.sampleRate;
      for (var i = 0; i < audio.oscs.length; i++) {
        var v = r.voices[i];
        audio.gains[i].gain.setValueAtTime(v ? 0.35 : 0, when);
        if (!v) continue;
        var f = cvToFrequency(v.slewed, 130.81 * (i === 0 ? 1 : Math.pow(2, (i * 7) / 12)), engine.p.depth);
        audio.oscs[i].frequency.setValueAtTime(clamp(f, 20, 8000), when);
      }
      if (r.trigger) {
        audio.env.gain.cancelScheduledValues(when);
        audio.env.gain.setValueAtTime(0.5, when);
        audio.env.gain.setTargetAtTime(0.28, when, 0.05);
      }
    }

    function stepEngine(seconds) {
      acc += seconds * engine.p.sampleRate;
      var n = Math.min(Math.floor(acc), 400);
      acc -= Math.floor(acc);
      var last = null;
      for (var i = 0; i < n; i++) {
        last = engine.step();
        pushHistory(last);
        scheduleAudio(last);
      }
      return last;
    }

    function draw(now) {
      var W = canvas.width, H = canvas.height;
      g.fillStyle = '#060b12';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#1e2a3a';
      g.lineWidth = 1;
      g.beginPath();
      for (var gy = 0; gy <= 4; gy++) { var yy = Math.round(gy * (H - 1) / 4) + 0.5; g.moveTo(0, yy); g.lineTo(W, yy); }
      for (var gx = 0; gx <= 8; gx++) { var xx = Math.round(gx * (W - 1) / 8) + 0.5; g.moveTo(xx, 0); g.lineTo(xx, H); }
      g.stroke();
      var n = hist.filled;
      if (n < 2) return;
      var start = (hist.head - n + HIST) % HIST;
      function trace(arr, color, width, stepped) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (var x = 0; x < W; x++) {
          var idx = Math.floor((x / (W - 1)) * (n - 1));
          var val = arr[(start + idx) % HIST];
          var y = (1 - (val + 1) / 2) * (H - 20) + 10;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      // clock strip along the bottom
      g.fillStyle = '#334155';
      for (var cx = 0; cx < W; cx++) {
        var ci = Math.floor((cx / (W - 1)) * (n - 1));
        if (hist.clock[(start + ci) % HIST] > 0.5) g.fillRect(cx, H - 6, 1, 6);
      }
      for (var vi = hist.slew.length - 1; vi >= 0; vi--) {
        trace(hist.slew[vi], VOICE_COLORS[vi % VOICE_COLORS.length], vi === 0 ? 2.5 : 1.2);
      }
      trace(hist.held, '#22d3ee', 1.5);
    }

    function updateReadout(r) {
      if (!r) return;
      var p = engine.p;
      var v = r.voices[0];
      var semis = v.slewed * p.depth;
      readout.textContent = 'Held ' + v.held.toFixed(3) + ' V   Slewed ' + v.slewed.toFixed(3) + ' V   ' +
        semis.toFixed(1) + ' st   ' + cvToFrequency(v.slewed, 130.81, p.depth).toFixed(1) + ' Hz   ' +
        (p.rise > 0 ? 'rise ' + Math.round(p.rise * 1000) + ' ms' : 'rise off') + ' / ' +
        (p.fall > 0 ? 'fall ' + Math.round(p.fall * 1000) + ' ms' : 'fall off') + '   ' +
        (audio ? 'audio on' : 'audio off');
    }

    var lastResult = null;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      if (running) {
        var r = stepEngine(dt);
        if (r) lastResult = r;
      }
      var interval = reduced ? 150 : 0;
      if (now - lastDraw >= interval) {
        lastDraw = now;
        draw(now);
        updateReadout(lastResult);
      }
    }

    function toggleAudio() {
      if (audio) {
        try { audio.master.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.02); } catch (e) { /* ignore */ }
        var old = audio;
        audio = null;
        setTimeout(function () {
          old.oscs.forEach(function (o) { try { o.stop(); } catch (e) { /* ignore */ } });
          old.ctx.close();
        }, 150);
        audioBtn.textContent = 'Start audio';
        audioBtn.setAttribute('aria-pressed', 'false');
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { readout.textContent = 'Web Audio is not available in this browser.'; return; }
      var ctx = new AC();
      var master = ctx.createGain();
      master.gain.value = 0.0001;
      var env = ctx.createGain();
      env.gain.value = 0.28;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      env.connect(lp); lp.connect(master); master.connect(ctx.destination);
      var oscs = [], gains = [];
      for (var i = 0; i < 4; i++) {
        var o = ctx.createOscillator();
        o.type = i === 0 ? 'sawtooth' : 'triangle';
        var vg = ctx.createGain();
        vg.gain.value = i < engine.p.voices ? 0.35 : 0;
        gains.push(vg);
        o.connect(vg); vg.connect(env);
        o.start();
        oscs.push(o);
      }
      master.gain.setTargetAtTime(0.5, ctx.currentTime, 0.05);
      audio = { ctx: ctx, master: master, env: env, oscs: oscs, gains: gains, cursor: ctx.currentTime };
      if (ctx.state === 'suspended') ctx.resume();
      audioBtn.textContent = 'Stop audio';
      audioBtn.setAttribute('aria-pressed', 'true');
    }
    audioBtn.setAttribute('aria-pressed', 'false');

    raf = requestAnimationFrame(frame);

    return {
      engine: engine,
      destroy: function () {
        cancelAnimationFrame(raf);
        if (audio) toggleAudio();
        host.textContent = '';
        host.classList.remove('shs-root');
      }
    };
  }

  API.mount = mount;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.SampleHoldSlewLab = API;
})();
