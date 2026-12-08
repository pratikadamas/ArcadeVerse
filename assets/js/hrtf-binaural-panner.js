/**
 * hrtf-binaural-panner.js
 * Educational binaural spatializer built from three classic HRTF cues: Woodworth spherical-head
 * interaural time difference (fractional delay), a Brown-Duda head-shadow shelf for the interaural
 * level difference, and elevation-dependent pinna notches. Pure vanilla JS + Web Audio, no
 * libraries, no emojis. Use headphones.
 *
 * Engine (no DOM, runs in node and browsers). Azimuth is in degrees, 0 = straight ahead, +90 = right
 * ear, +-180 = behind. Elevation is in degrees, 0 = ear level, +90 = overhead.
 *   lateralAngle(az, el)               asin(sin az cos el): the angle off the median plane
 *   woodworthItd(az, el, opts)         ITD in seconds, left arrival minus right arrival
 *   earAngles(az, el)                  angle between the source and each ear axis, degrees
 *   headShadowAlpha / headShadowCoeffs Brown-Duda first-order shelf, DC gain 1, HF gain alpha
 *   pinnaNotches(el)                   centre frequency, depth and Q of two elevation notches
 *   biquadPeaking / biquadHighShelf    RBJ coefficient designs
 *   earResponseDb(az, el, ear, f, sr)  magnitude response of one ear path in dB
 *   BinauralPanner                     streaming renderer (4-point Lagrange delay + shelf + notches)
 *   renderBinaural(x, az, el, sr, o)   offline convenience wrapper (o.filters = false: delays only)
 *
 * UI: window.HrtfBinauralPanner.mount(container) builds the panner (top view of the head, drag or use
 * the arrow keys, sliders, live per-ear response, ITD and ILD readouts).
 */
(function () {
  'use strict';

  var HEAD_RADIUS = 0.0875;
  var SOUND_SPEED = 343;
  var DEG = Math.PI / 180;

  function wrapAz(az) {
    var a = ((az + 180) % 360 + 360) % 360 - 180;
    return a === -180 ? 180 : a;
  }

  function direction(az, el) {
    var a = az * DEG, e = el * DEG;
    return { x: Math.sin(a) * Math.cos(e), y: Math.cos(a) * Math.cos(e), z: Math.sin(e) };
  }

  function lateralAngle(az, el) {
    return Math.asin(Math.max(-1, Math.min(1, direction(az, el).x)));
  }

  /** Woodworth: ITD = (a / c) (lambda + sin lambda), lambda the lateral angle. Positive = source on the right. */
  function woodworthItd(az, el, opts) {
    var o = Object.assign({ headRadius: HEAD_RADIUS, c: SOUND_SPEED }, opts || {});
    var lam = lateralAngle(az, el), s = lam < 0 ? -1 : 1;
    var l = Math.abs(lam);
    var itd = (o.headRadius / o.c) * (l + Math.sin(l));
    return itd === 0 ? 0 : s * itd;
  }

  /** Angle in degrees between the source direction and each ear axis (left ear at -90, right ear at +90). */
  function earAngles(az, el) {
    var x = direction(az, el).x;
    return { left: Math.acos(-x) / DEG, right: Math.acos(x) / DEG };
  }

  /** Brown-Duda head-shadow gain at high frequency: 2 facing the ear, 0.1 at 150 degrees off axis. */
  function headShadowAlpha(thetaDeg) {
    var aMin = 0.1, thetaMin = 150;
    return 1 + aMin / 2 + (1 - aMin / 2) * Math.cos((thetaDeg / thetaMin) * Math.PI);
  }

  /** H(s) = (alpha s + beta) / (s + beta), beta = 2 c / a, bilinear transformed. Returns { b:[b0,b1], a:[1,a1] }. */
  function headShadowCoeffs(thetaDeg, sr, headRadius) {
    var beta = (2 * SOUND_SPEED) / (headRadius || HEAD_RADIUS);
    var alpha = headShadowAlpha(thetaDeg), K = 2 * sr;
    var a0 = K + beta;
    return { b: [(alpha * K + beta) / a0, (beta - alpha * K) / a0], a: [1, (beta - K) / a0], alpha: alpha };
  }

  function biquadPeaking(f, gainDb, q, sr) {
    var A = Math.pow(10, gainDb / 40), w = (2 * Math.PI * f) / sr, al = Math.sin(w) / (2 * q), cw = Math.cos(w);
    var a0 = 1 + al / A;
    return { b: [(1 + al * A) / a0, (-2 * cw) / a0, (1 - al * A) / a0], a: [1, (-2 * cw) / a0, (1 - al / A) / a0] };
  }

  function biquadHighShelf(f, gainDb, sr) {
    var A = Math.pow(10, gainDb / 40), w = (2 * Math.PI * f) / sr, cw = Math.cos(w), sw = Math.sin(w);
    var beta = 2 * Math.sqrt(A) * (sw / Math.SQRT2);
    var a0 = (A + 1) - (A - 1) * cw + beta;
    return {
      b: [(A * ((A + 1) + (A - 1) * cw + beta)) / a0, (-2 * A * ((A - 1) + (A + 1) * cw)) / a0,
        (A * ((A + 1) + (A - 1) * cw - beta)) / a0],
      a: [1, (2 * ((A - 1) - (A + 1) * cw)) / a0, ((A + 1) - (A - 1) * cw - beta) / a0]
    };
  }

  /** Two elevation dependent notches: the first sweeps 4 kHz (down) to 12 kHz (overhead). */
  function pinnaNotches(el, sr) {
    var nyq = (sr || 48000) * 0.45;
    var f1 = Math.max(4000, Math.min(12000, 8000 + 4000 * (el / 90)));
    return [{ f: f1, gainDb: -14, q: 4 }, { f: Math.min(nyq, f1 * 1.45), gainDb: -9, q: 3 }];
  }

  /** Mild high-frequency loss for sources behind the head (pinna shadow). Negative dB, 0 in front. */
  function rearShelfDb(az, el) {
    return -5 * Math.max(0, -direction(az, el).y);
  }

  function response(coefs, f, sr) {
    var w = (2 * Math.PI * f) / sr, re = 1, im = 0;
    for (var i = 0; i < coefs.length; i++) {
      var b = coefs[i].b, a = coefs[i].a;
      var nr = 0, ni = 0, dr = 0, di = 0, k;
      for (k = 0; k < b.length; k++) { nr += b[k] * Math.cos(k * w); ni -= b[k] * Math.sin(k * w); }
      for (k = 0; k < a.length; k++) { dr += a[k] * Math.cos(k * w); di -= a[k] * Math.sin(k * w); }
      var d2 = dr * dr + di * di;
      var hr = (nr * dr + ni * di) / d2, hi = (ni * dr - nr * di) / d2;
      var tr = re * hr - im * hi; im = re * hi + im * hr; re = tr;
    }
    return Math.hypot(re, im);
  }

  /** The IIR cascade used for one ear: head shadow, two pinna notches, rear shelf. */
  function earFilters(az, el, ear, sr) {
    var ang = earAngles(az, el)[ear];
    var list = [headShadowCoeffs(ang, sr)];
    pinnaNotches(el, sr).forEach(function (n) { list.push(biquadPeaking(n.f, n.gainDb, n.q, sr)); });
    list.push(biquadHighShelf(3000, rearShelfDb(az, el), sr)); // always present so filter state stays aligned
    return list;
  }

  function earResponseDb(az, el, ear, f, sr) {
    return 20 * Math.log10(response(earFilters(az, el, ear, sr), f, sr));
  }

  /* ------------------------------------------------------------ streaming renderer */

  var DELAY_LEN = 1024;
  var BASE_DELAY = 3;

  function FractionalDelay() {
    this.buf = new Float64Array(DELAY_LEN);
    this.pos = 0;
  }
  FractionalDelay.prototype.process = function (x, d) {
    this.buf[this.pos] = x;
    var di = Math.floor(d), f = d - di, b = this.buf, m = DELAY_LEN - 1;
    // 4-point Lagrange interpolation around delay di + f (taps at di-1 .. di+2)
    var y0 = b[(this.pos - (di - 1)) & m], y1 = b[(this.pos - di) & m], y2 = b[(this.pos - (di + 1)) & m],
      y3 = b[(this.pos - (di + 2)) & m];
    var c0 = -f * (f - 1) * (f - 2) / 6, c1 = (f + 1) * (f - 1) * (f - 2) / 2,
      c2 = -(f + 1) * f * (f - 2) / 2, c3 = (f + 1) * f * (f - 1) / 6;
    this.pos = (this.pos + 1) & m;
    return c0 * y0 + c1 * y1 + c2 * y2 + c3 * y3;
  };

  function Cascade() { this.stages = []; this.state = []; }
  Cascade.prototype.set = function (list) {
    this.stages = list;
    while (this.state.length < list.length) this.state.push([0, 0]);
  };
  Cascade.prototype.process = function (x) {
    for (var i = 0; i < this.stages.length; i++) {
      var s = this.stages[i], st = this.state[i], b = s.b, a = s.a;
      var y = b[0] * x + st[0];
      if (b.length === 2) { st[0] = b[1] * x - a[1] * y; }
      else { st[0] = b[1] * x - a[1] * y + st[1]; st[1] = b[2] * x - a[2] * y; }
      x = y;
    }
    return x;
  };

  function BinauralPanner(sampleRate, opts) {
    this.sr = sampleRate || 48000;
    this.useFilters = !(opts && opts.filters === false);
    this.az = 0; this.el = 0;
    this.dl = new FractionalDelay(); this.dr = new FractionalDelay();
    this.fl = new Cascade(); this.fr = new Cascade();
    this.delayL = BASE_DELAY; this.delayR = BASE_DELAY;
    this.setPosition(0, 0);
  }

  /** Recompute delays and filters for a new source direction (call once per block, not per sample). */
  BinauralPanner.prototype.setPosition = function (az, el) {
    this.az = wrapAz(az); this.el = Math.max(-90, Math.min(90, el));
    var itd = woodworthItd(this.az, this.el) * this.sr;
    this.delayL = BASE_DELAY + Math.max(0, itd);
    this.delayR = BASE_DELAY + Math.max(0, -itd);
    this.fl.set(this.useFilters ? earFilters(this.az, this.el, 'left', this.sr) : []);
    this.fr.set(this.useFilters ? earFilters(this.az, this.el, 'right', this.sr) : []);
  };

  /** Process one mono sample; writes left and right into out[0], out[1]. */
  BinauralPanner.prototype.process = function (x, out) {
    out[0] = this.fl.process(this.dl.process(x, this.delayL));
    out[1] = this.fr.process(this.dr.process(x, this.delayR));
  };

  function renderBinaural(x, az, el, sr, opts) {
    var p = new BinauralPanner(sr, opts), l = new Float64Array(x.length), r = new Float64Array(x.length), o = [0, 0];
    p.setPosition(az, el);
    for (var i = 0; i < x.length; i++) { p.process(x[i], o); l[i] = o[0]; r[i] = o[1]; }
    return { left: l, right: r, baseDelay: BASE_DELAY };
  }

  var API = {
    wrapAz: wrapAz, direction: direction, lateralAngle: lateralAngle, woodworthItd: woodworthItd,
    earAngles: earAngles, headShadowAlpha: headShadowAlpha, headShadowCoeffs: headShadowCoeffs,
    biquadPeaking: biquadPeaking, biquadHighShelf: biquadHighShelf, pinnaNotches: pinnaNotches,
    rearShelfDb: rearShelfDb, response: response, earFilters: earFilters, earResponseDb: earResponseDb,
    FractionalDelay: FractionalDelay, BinauralPanner: BinauralPanner, renderBinaural: renderBinaural,
    HEAD_RADIUS: HEAD_RADIUS, SOUND_SPEED: SOUND_SPEED, BASE_DELAY: BASE_DELAY
  };

  /* ------------------------------------------------------------------ UI */

  var uid = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function makeSource(kind, sr) {
    var n = Math.floor(sr * 1.2), buf = new Float32Array(n), seed = 12345, i;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }
    if (kind === 'clicks') {
      for (i = 0; i < n; i += Math.floor(sr * 0.2)) { buf[i] = 0.9; buf[i + 1] = -0.5; }
    } else if (kind === 'pink') {
      var b0 = 0, b1 = 0, b2 = 0;
      for (i = 0; i < n; i++) {
        var w = rnd();
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        buf[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      }
    } else {
      var burst = Math.floor(sr * 0.15), period = Math.floor(sr * 0.3);
      for (i = 0; i < n; i++) {
        var t = i % period;
        var env = t < burst ? Math.sin((Math.PI * t) / burst) : 0;
        buf[i] = rnd() * env * 0.6;
      }
    }
    return buf;
  }

  function mount(container, options) {
    if (typeof document === 'undefined') throw new Error('mount requires a DOM');
    var host = typeof container === 'string' ? document.getElementById(container) : container;
    if (!host) throw new Error('mount: container not found');
    var id = 'hbp' + (++uid);
    host.textContent = '';
    host.classList.add('hbp-root');

    var state = Object.assign({ az: 45, el: 0, source: 'bursts', orbit: false }, options && options.state);
    var audio = null, raf = 0, lastNow = 0, drag = false;
    var reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var azSmooth = state.az, elSmooth = state.el;

    host.append(el('h2', 'hbp-title', 'Binaural HRTF Panner'));
    host.append(el('p', 'hbp-intro',
      'Drag the source around the head, or focus the head view and use the arrow keys. Three cues are ' +
      'rendered: the interaural time difference (the far ear hears it later), the interaural level difference ' +
      '(the head shadows high frequencies) and pinna notches that move with elevation. Headphones are required.'));

    var bar = el('div', 'hbp-bar');
    var audioBtn = el('button', 'hbp-btn', 'Start audio');
    audioBtn.type = 'button';
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.addEventListener('click', toggleAudio);
    var orbitBtn = el('button', 'hbp-btn', 'Orbit: off');
    orbitBtn.type = 'button';
    orbitBtn.setAttribute('aria-pressed', 'false');
    orbitBtn.addEventListener('click', function () {
      state.orbit = !state.orbit;
      orbitBtn.textContent = 'Orbit: ' + (state.orbit ? 'on' : 'off');
      orbitBtn.setAttribute('aria-pressed', String(state.orbit));
    });
    var frontBtn = el('button', 'hbp-btn', 'Front (0 deg)');
    frontBtn.type = 'button';
    frontBtn.addEventListener('click', function () { setPos(0, 0); });
    bar.append(audioBtn, orbitBtn, frontBtn);
    host.append(bar);

    var controls = el('div', 'hbp-controls');
    host.append(controls);
    function field(label, control, name) {
      var w = el('div', 'hbp-field');
      control.id = id + '-' + name;
      var l = el('label', 'hbp-label', label);
      l.htmlFor = control.id;
      w.append(l, control);
      controls.append(w);
      return w;
    }
    function slider(name, label, min, max, step, value, fmt, apply) {
      var inp = el('input', 'hbp-range');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
      var w = field(label, inp, name);
      var out = el('output', 'hbp-value', fmt(value));
      out.htmlFor = inp.id;
      w.append(out);
      inp.addEventListener('input', function () { apply(parseFloat(inp.value)); });
      return { input: inp, output: out, fmt: fmt };
    }
    var azCtl = slider('az', 'Azimuth', -180, 180, 1, state.az, function (v) { return v + ' deg'; },
      function (v) { setPos(v, state.el); });
    var elCtl = slider('el', 'Elevation', -90, 90, 1, state.el, function (v) { return v + ' deg'; },
      function (v) { setPos(state.az, v); });
    var sel = el('select', 'hbp-select');
    [['bursts', 'Noise bursts'], ['pink', 'Pink noise'], ['clicks', 'Click train']].forEach(function (s) {
      var o = el('option', '', s[1]); o.value = s[0]; sel.append(o);
    });
    sel.value = state.source;
    field('Source', sel, 'source');
    sel.addEventListener('change', function () { state.source = sel.value; if (audio) restartSource(); });

    var head = el('canvas', 'hbp-canvas hbp-head');
    head.width = 420; head.height = 420;
    head.tabIndex = 0;
    head.setAttribute('role', 'application');
    head.setAttribute('aria-label',
      'Top view of the head. Arrow left and right change azimuth, arrow up and down change elevation, Home faces the source front.');
    var resp = el('canvas', 'hbp-canvas hbp-resp');
    resp.width = 520; resp.height = 420;
    resp.setAttribute('role', 'img');
    resp.setAttribute('aria-label', 'Frequency response of the left ear in cyan and the right ear in amber');
    var views = el('div', 'hbp-views');
    views.append(head, resp);
    host.append(views);
    var gh = head.getContext('2d'), gr = resp.getContext('2d');

    var legend = el('p', 'hbp-legend');
    legend.append(el('span', 'hbp-key-l', 'Left ear'));
    legend.append(el('span', 'hbp-key-r', 'Right ear'));
    host.append(legend);
    var readout = el('div', 'hbp-readout');
    readout.setAttribute('role', 'status');
    readout.setAttribute('aria-live', 'polite');
    host.append(readout);

    function setPos(az, elv) {
      state.az = wrapAz(az);
      state.el = Math.max(-90, Math.min(90, elv));
      azCtl.input.value = state.az; azCtl.output.textContent = azCtl.fmt(Math.round(state.az));
      elCtl.input.value = state.el; elCtl.output.textContent = elCtl.fmt(Math.round(state.el));
      if (audio) audio.dirty = true;
      updateText();
    }

    function updateText() {
      var itd = woodworthItd(state.az, state.el), sr = audio ? audio.ctx.sampleRate : 48000;
      var side = Math.abs(state.az) < 1 || Math.abs(Math.abs(state.az) - 180) < 1 ? 'centre' : (state.az > 0 ? 'right' : 'left');
      var d = function (az) { return earResponseDb(state.az, state.el, 'right', az, sr) - earResponseDb(state.az, state.el, 'left', az, sr); };
      var notch = pinnaNotches(state.el, sr)[0].f;
      readout.textContent = 'Azimuth ' + Math.round(state.az) + ' deg (' + side + '), elevation ' + Math.round(state.el) +
        ' deg.  ITD ' + (itd * 1e6).toFixed(0) + ' us (' + (Math.abs(itd) * sr).toFixed(1) + ' samples, ' +
        (itd > 0 ? 'left ear later' : itd < 0 ? 'right ear later' : 'no delay') + ').  ILD at 4 kHz ' + d(4000).toFixed(1) +
        ' dB, at 8 kHz ' + d(8000).toFixed(1) + ' dB (right minus left).  Pinna notch at ' + Math.round(notch) + ' Hz.' +
        (audio ? '  Audio on.' : '');
    }

    function drawHead() {
      var W = head.width, H = head.height, cx = W / 2, cy = H / 2, R = 150;
      gh.fillStyle = '#060b12'; gh.fillRect(0, 0, W, H);
      gh.strokeStyle = '#1e2a3a'; gh.lineWidth = 1;
      for (var r = 1; r <= 3; r++) { gh.beginPath(); gh.arc(cx, cy, (R * r) / 3 + 20 * (r === 3 ? 1 : 0), 0, 2 * Math.PI); gh.stroke(); }
      gh.beginPath(); gh.moveTo(cx, 10); gh.lineTo(cx, H - 10); gh.moveTo(10, cy); gh.lineTo(W - 10, cy); gh.stroke();
      gh.fillStyle = '#64748b'; gh.font = '12px sans-serif';
      gh.fillText('front', cx - 14, 22); gh.fillText('back', cx - 13, H - 12); gh.fillText('L', 14, cy - 6); gh.fillText('R', W - 24, cy - 6);
      // head, nose, ears
      gh.fillStyle = '#111a27'; gh.strokeStyle = '#94a3b8'; gh.lineWidth = 2;
      gh.beginPath(); gh.arc(cx, cy, 52, 0, 2 * Math.PI); gh.fill(); gh.stroke();
      gh.beginPath(); gh.moveTo(cx - 9, cy - 50); gh.lineTo(cx, cy - 68); gh.lineTo(cx + 9, cy - 50); gh.stroke();
      gh.fillStyle = '#22d3ee'; gh.fillRect(cx - 60, cy - 12, 10, 24);
      gh.fillStyle = '#fbbf24'; gh.fillRect(cx + 50, cy - 12, 10, 24);
      // source on the orbit (radius shrinks a little with elevation)
      var rad = (R + 20) * (1 - 0.35 * Math.abs(Math.sin(elSmooth * DEG)));
      var a = azSmooth * DEG, sx = cx + Math.sin(a) * rad, sy = cy - Math.cos(a) * rad;
      gh.strokeStyle = '#fbbf24'; gh.lineWidth = 1; gh.setLineDash([4, 4]);
      gh.beginPath(); gh.moveTo(cx, cy); gh.lineTo(sx, sy); gh.stroke(); gh.setLineDash([]);
      gh.fillStyle = state.el >= 0 ? '#f472b6' : '#a78bfa';
      gh.beginPath(); gh.arc(sx, sy, 12 + 5 * Math.sin(elSmooth * DEG), 0, 2 * Math.PI); gh.fill();
      gh.strokeStyle = '#e2e8f0'; gh.lineWidth = 2; gh.stroke();
      if (document.activeElement === head) { gh.strokeStyle = '#fbbf24'; gh.strokeRect(2, 2, W - 4, H - 4); }
    }

    function drawResp() {
      var W = resp.width, H = resp.height, sr = audio ? audio.ctx.sampleRate : 48000;
      gr.fillStyle = '#060b12'; gr.fillRect(0, 0, W, H);
      var fMin = 100, fMax = 16000, dbMin = -30, dbMax = 10;
      function X(f) { return (Math.log(f / fMin) / Math.log(fMax / fMin)) * (W - 1); }
      function Y(db) { return (1 - (db - dbMin) / (dbMax - dbMin)) * (H - 20) + 6; }
      gr.strokeStyle = '#1e2a3a'; gr.lineWidth = 1; gr.fillStyle = '#64748b'; gr.font = '11px sans-serif';
      for (var db = dbMin; db <= dbMax; db += 10) { gr.beginPath(); gr.moveTo(0, Y(db)); gr.lineTo(W, Y(db)); gr.stroke(); gr.fillText(db + ' dB', 4, Y(db) - 2); }
      [100, 1000, 10000].forEach(function (f) { gr.beginPath(); gr.moveTo(X(f), 0); gr.lineTo(X(f), H); gr.stroke(); gr.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), X(f) + 3, H - 4); });
      [['left', '#22d3ee'], ['right', '#fbbf24']].forEach(function (e) {
        gr.strokeStyle = e[1]; gr.lineWidth = 2; gr.beginPath();
        for (var x = 0; x < W; x++) {
          var f = fMin * Math.pow(fMax / fMin, x / (W - 1));
          var v = Math.max(dbMin, Math.min(dbMax, earResponseDb(azSmooth, elSmooth, e[0], f, sr)));
          if (x === 0) gr.moveTo(x, Y(v)); else gr.lineTo(x, Y(v));
        }
        gr.stroke();
      });
    }

    function pointerToAz(ev) {
      var rect = head.getBoundingClientRect();
      var x = ((ev.clientX - rect.left) / rect.width) * head.width - head.width / 2;
      var y = ((ev.clientY - rect.top) / rect.height) * head.height - head.height / 2;
      return Math.atan2(x, -y) / DEG;
    }
    head.addEventListener('pointerdown', function (e) {
      drag = true; head.focus();
      if (head.setPointerCapture) head.setPointerCapture(e.pointerId);
      setPos(pointerToAz(e), state.el);
    });
    head.addEventListener('pointermove', function (e) { if (drag) setPos(pointerToAz(e), state.el); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { head.addEventListener(ev, function () { drag = false; }); });
    head.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 15 : 5, used = true;
      if (e.key === 'ArrowLeft') setPos(state.az - step, state.el);
      else if (e.key === 'ArrowRight') setPos(state.az + step, state.el);
      else if (e.key === 'ArrowUp') setPos(state.az, state.el + step);
      else if (e.key === 'ArrowDown') setPos(state.az, state.el - step);
      else if (e.key === 'Home') setPos(0, 0);
      else used = false;
      if (used) e.preventDefault();
    });

    function restartSource() {
      if (!audio) return;
      try { audio.src.stop(); } catch (e) { /* ignore */ }
      var s = audio.ctx.createBufferSource();
      var b = audio.ctx.createBuffer(1, Math.floor(audio.ctx.sampleRate * 1.2), audio.ctx.sampleRate);
      b.getChannelData(0).set(makeSource(state.source, audio.ctx.sampleRate));
      s.buffer = b; s.loop = true;
      s.connect(audio.node);
      s.start();
      audio.src = s;
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      if (state.orbit) {
        var spd = reduced ? 15 : 40;
        setPos(state.az + spd * dt, state.el);
      }
      var k = 1 - Math.exp(-dt / 0.05);
      var da = ((state.az - azSmooth + 540) % 360) - 180;
      azSmooth += da * k; elSmooth += (state.el - elSmooth) * k;
      if (audio) audio.panner.setPosition(azSmooth, elSmooth);
      drawHead(); drawResp();
    }

    function toggleAudio() {
      if (audio) {
        var old = audio;
        audio = null;
        old.node.onaudioprocess = null;
        try { old.src.stop(); } catch (e) { /* ignore */ }
        old.node.disconnect();
        old.ctx.close();
        audioBtn.textContent = 'Start audio';
        audioBtn.setAttribute('aria-pressed', 'false');
        updateText();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { readout.textContent = 'Web Audio is not available in this browser.'; return; }
      var ctx = new AC();
      var panner = new BinauralPanner(ctx.sampleRate);
      panner.setPosition(azSmooth, elSmooth);
      var node = ctx.createScriptProcessor(1024, 1, 2), tmp = [0, 0];
      node.onaudioprocess = function (e) {
        var inp = e.inputBuffer.getChannelData(0), l = e.outputBuffer.getChannelData(0), r = e.outputBuffer.getChannelData(1);
        for (var i = 0; i < inp.length; i++) { panner.process(inp[i], tmp); l[i] = tmp[0] * 0.5; r[i] = tmp[1] * 0.5; }
      };
      node.connect(ctx.destination);
      audio = { ctx: ctx, node: node, panner: panner, src: null, dirty: false };
      restartSource();
      if (ctx.state === 'suspended') ctx.resume();
      audioBtn.textContent = 'Stop audio';
      audioBtn.setAttribute('aria-pressed', 'true');
      updateText();
    }

    updateText();
    raf = requestAnimationFrame(frame);

    return {
      state: state,
      setPosition: setPos,
      destroy: function () {
        cancelAnimationFrame(raf);
        if (audio) toggleAudio();
        host.textContent = '';
        host.classList.remove('hbp-root');
      }
    };
  }

  API.mount = mount;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') window.HrtfBinauralPanner = API;
})();
