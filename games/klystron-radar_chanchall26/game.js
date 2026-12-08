/* Klystron Radar - ArcadeVerse
 * Tune a klystron output cavity on a Smith chart, choose a chirp bandwidth and
 * weighting for pulse compression, and stagger the PRF around blind speeds.
 * All physics lives in the pure functions below (exposed as window.KlystronRadar). */
(function () {
  'use strict';

  var C = 299792458;
  var LAMBDA = 0.1;                       // S-band, 3 GHz
  var BANDS = [0.5, 1, 2, 4, 8, 16];      // chirp bandwidth, MHz
  var PRFS = [350, 500, 800, 1150, 1600, 2200];
  var HAMMING_LOSS = 0.86;                // about -1.3 dB
  var BASE_THRESHOLD = 0.12;
  var K_REACT = 4;                        // normalised reactance per plunger unit
  var SHOTS = 3, HULL = 3, TOTAL = 12;

  /* Stage table: range (km), target separation (m), weak-target amplitude,
   * radial speeds (m/s), hidden cavity load (b0) and detuning (p0), drift, clutter. */
  var STAGES = [
    { name: 'Harbour approach',   R: 28,  dr: 150, a2: 0.80, v1: 33,  v2: 33,  b0: 1.4, p0: 0.30, drift: 0.00, clut: 0.00 },
    { name: 'Coastal patrol',     R: 34,  dr: 90,  a2: 0.75, v1: 40,  v2: 52,  b0: 0.7, p0: -0.40, drift: 0.00, clut: 0.00 },
    { name: 'Convoy escort',      R: 42,  dr: 60,  a2: 0.70, v1: 25,  v2: 25,  b0: 2.1, p0: 0.55, drift: 0.00, clut: 0.02 },
    { name: 'Strait watch',       R: 55,  dr: 45,  a2: 0.65, v1: 50,  v2: 60,  b0: 0.5, p0: -0.65, drift: 0.00, clut: 0.03 },
    { name: 'Fog bank',           R: 62,  dr: 38,  a2: 0.60, v1: 40,  v2: 40,  b0: 1.8, p0: 0.20, drift: 0.12, clut: 0.05 },
    { name: 'Island gap',         R: 70,  dr: 30,  a2: 0.50, v1: 57,  v2: 80,  b0: 0.9, p0: -0.20, drift: 0.14, clut: 0.06 },
    { name: 'Sea-skimmer lane',   R: 78,  dr: 24,  a2: 0.45, v1: 80,  v2: 80,  b0: 2.4, p0: 0.70, drift: 0.16, clut: 0.07 },
    { name: 'Storm front',        R: 90,  dr: 19,  a2: 0.40, v1: 100, v2: 114, b0: 0.6, p0: -0.50, drift: 0.18, clut: 0.09 },
    { name: 'Carrier screen',     R: 102, dr: 15,  a2: 0.35, v1: 40,  v2: 57,  b0: 1.6, p0: 0.45, drift: 0.20, clut: 0.10 },
    { name: 'Deep range',         R: 118, dr: 12,  a2: 0.32, v1: 90,  v2: 120, b0: 0.8, p0: -0.70, drift: 0.22, clut: 0.11 },
    { name: 'Stealth pair',       R: 132, dr: 10,  a2: 0.30, v1: 75,  v2: 80,  b0: 2.2, p0: 0.60, drift: 0.24, clut: 0.12 },
    { name: 'Horizon finale',     R: 145, dr: 8.5, a2: 0.28, v1: 57,  v2: 100, b0: 1.2, p0: -0.30, drift: 0.26, clut: 0.13 }
  ];

  function sinc(x) { return Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x); }
  /* Matched-filter point response in resolution units x = B * delay. */
  function response(x, hamming) {
    if (!hamming) return Math.abs(sinc(x));
    return Math.abs((0.54 * sinc(x) + 0.23 * (sinc(x - 1) + sinc(x + 1))) / 0.54);
  }
  function gammaOf(r, x) {
    var d = (r + 1) * (r + 1) + x * x;
    var re = (r * r - 1 + x * x) / d, im = 2 * x / d;
    return { re: re, im: im, mag: Math.hypot(re, im) };
  }
  function vswrOf(mag) { return mag >= 0.999 ? 99 : (1 + mag) / (1 - mag); }
  function maxRange(prf) { return C / (2 * prf) / 1000; }
  function blindSpeed(prf) { return LAMBDA * prf / 2; }
  function mtiGain(v, prfList) {
    if (!prfList.length) return 0;
    var s = 0;
    for (var i = 0; i < prfList.length; i++) s += Math.abs(Math.sin(Math.PI * v / blindSpeed(prfList[i])));
    return s / prfList.length;
  }
  function drifted(stage, t) { return stage.p0 + stage.drift * 0.5 * Math.sin(t * 0.6 + stage.R); }
  function cavity(stage, cfg, t) {
    var r = Math.pow(10, cfg.iris) / stage.b0;
    var x = (cfg.plunger - drifted(stage, t)) * K_REACT;
    var g = gammaOf(r, x);
    return { r: r, x: x, g: g, vswr: vswrOf(g.mag), eff: Math.max(0, 1 - g.mag * g.mag) };
  }
  function geometry(stage) {
    var W = Math.max(stage.dr * 6, 120);
    return { r1: -stage.dr / 2, r2: stage.dr / 2, W: W };
  }
  function clutterAt(stage, rel) {
    var w = Math.max(stage.dr * 1.6, 60);
    return stage.clut * Math.exp(-Math.pow((rel + stage.dr * 0.2) / w, 2));
  }

  /* Evaluate one transmit. cfg: {iris, plunger, bi, hamming, prfs:[Hz]} */
  function evaluate(stage, cfg, t) {
    var cav = cavity(stage, cfg, t || 0);
    var B = BANDS[cfg.bi] * 1e6;
    var res = C / (2 * B);
    var geo = geometry(stage);
    var n = cfg.prfs.length;
    var out = { cav: cav, res: res, B: B, geo: geo, reasons: [], pass: false };
    var ambiguous = false, i;
    for (i = 0; i < n; i++) if (maxRange(cfg.prfs[i]) < stage.R) ambiguous = true;
    var d1 = mtiGain(stage.v1, cfg.prfs), d2 = mtiGain(stage.v2, cfg.prfs);
    var k = n ? 1 / Math.sqrt(n) : 0;
    var loss = cfg.hamming ? HAMMING_LOSS : 1;
    var a1 = Math.sqrt(cav.eff) * d1 * k * loss;
    var a2 = stage.a2 * Math.sqrt(cav.eff) * d2 * k * loss;
    out.a1 = a1; out.a2 = a2; out.d1 = d1; out.d2 = d2; out.ambiguous = ambiguous;

    var N = 400, ys = new Array(N), rel = new Array(N), thr = new Array(N), j;
    for (j = 0; j < N; j++) {
      var rr = -geo.W / 2 + geo.W * j / (N - 1);
      rel[j] = rr;
      var x1 = 2 * B * (rr - geo.r1) / C, x2 = 2 * B * (rr - geo.r2) / C;
      var h1 = response(x1, cfg.hamming), h2 = response(x2, cfg.hamming);
      ys[j] = Math.sqrt(a1 * a1 * h1 * h1 + a2 * a2 * h2 * h2);
      thr[j] = BASE_THRESHOLD + clutterAt(stage, rr);
    }
    out.rel = rel; out.ys = ys; out.thr = thr;

    function peakNear(c) {
      var best = 0, bi = 0;
      for (var q = 0; q < N; q++) if (Math.abs(rel[q] - c) <= Math.max(res * 0.6, 1) && ys[q] > best) { best = ys[q]; bi = q; }
      return { v: best, i: bi };
    }
    var p1 = peakNear(geo.r1), p2 = peakNear(geo.r2);
    var valley = 1e9;
    for (j = 0; j < N; j++) if (rel[j] >= geo.r1 && rel[j] <= geo.r2 && ys[j] < valley) valley = ys[j];
    out.p1 = p1.v; out.p2 = p2.v; out.valley = valley;
    out.det1 = p1.v >= thr[p1.i]; out.det2 = p2.v >= thr[p2.i];
    out.resolved = valley <= 0.707 * Math.min(p1.v, p2.v) && p1.v > 0 && p2.v > 0;
    var excl = 2.2 * res / 2 * 2; // 2.2 resolution cells either side of a target
    out.falseAlarm = false;
    for (j = 0; j < N; j++) {
      var near = Math.min(Math.abs(rel[j] - geo.r1), Math.abs(rel[j] - geo.r2));
      if (near > excl && ys[j] > thr[j]) { out.falseAlarm = true; break; }
    }
    if (!n) out.reasons.push('Select at least one PRF.');
    if (ambiguous) out.reasons.push('Range ambiguity: a chosen PRF folds echoes from ' + stage.R + ' km.');
    if (!ambiguous && n && (d1 * k < 0.25 || d2 * k < 0.25) && (!out.det1 || !out.det2)) out.reasons.push('Doppler blind: a target sits near a blind speed of the chosen PRFs.');
    if (cav.vswr > 1.6 && (!out.det1 || !out.det2)) out.reasons.push('Cavity mismatch (VSWR ' + cav.vswr.toFixed(1) + '): too little power reaches the antenna.');
    if (n && !ambiguous && (!out.det1 || !out.det2) && out.reasons.length === 0) out.reasons.push('A target is buried under the threshold. Raise power, avoid weighting loss, or stagger fewer PRFs.');
    if (n && !out.resolved && out.det1 && out.det2) out.reasons.push('Targets merged: resolution ' + res.toFixed(1) + ' m is too coarse for ' + stage.dr + ' m separation.');
    if (out.falseAlarm) out.reasons.push('Sidelobes crossed the threshold and created a false target. Try Hamming weighting.');
    out.pass = n > 0 && !ambiguous && out.det1 && out.det2 && out.resolved && !out.falseAlarm;
    return out;
  }

  function subsets() {
    var list = [], i, j, k;
    for (i = 0; i < PRFS.length; i++) {
      list.push([PRFS[i]]);
      for (j = i + 1; j < PRFS.length; j++) {
        list.push([PRFS[i], PRFS[j]]);
        for (k = j + 1; k < PRFS.length; k++) list.push([PRFS[i], PRFS[j], PRFS[k]]);
      }
    }
    return list;
  }
  /* Count winning setups assuming a perfectly tuned cavity. */
  function solve(stage) {
    var sols = [], subs = subsets();
    var perfect = { iris: Math.log10(stage.b0), plunger: stage.p0 };
    for (var bi = 0; bi < BANDS.length; bi++) for (var w = 0; w < 2; w++) for (var s = 0; s < subs.length; s++) {
      var cfg = { iris: perfect.iris, plunger: perfect.plunger, bi: bi, hamming: !!w, prfs: subs[s] };
      if (evaluate(stage, cfg, Math.asin(0) + 0).pass) sols.push(cfg);
    }
    return sols;
  }

  window.KlystronRadar = { STAGES: STAGES, BANDS: BANDS, PRFS: PRFS, evaluate: evaluate, solve: solve, gammaOf: gammaOf, vswrOf: vswrOf, response: response, mtiGain: mtiGain };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------ UI ----- */
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'klystron-radar-best-chanchall26';
  var state = { stage: 0, shots: SHOTS, hull: HULL, score: 0, best: 0, over: false, tClock: 0, cfg: null, prfs: [800], busy: false, last: null };
  try { state.best = parseInt(window.localStorage.getItem(KEY), 10) || 0; } catch (e) { /* storage unavailable */ }

  var el = {
    smith: $('smith'), profile: $('profile'), doppler: $('doppler'), plunger: $('plunger'), iris: $('iris'), bw: $('bw'),
    win0: $('win-0'), win1: $('win-1'), chips: $('prf-chips'), verdict: $('verdict'), fire: $('fire'), help: $('help'), result: $('result')
  };
  var cfg = { iris: 0, plunger: 0, bi: 2, hamming: false, prfs: [800] };
  var drag = false, lastFocus = null;

  function stage() { return STAGES[state.stage]; }

  function buildChips() {
    el.chips.innerHTML = '';
    PRFS.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.prf = p;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="k">' + (i + 1) + '</span><b>' + p + ' Hz</b><small></small>';
      b.addEventListener('click', function () { togglePrf(p); });
      el.chips.appendChild(b);
    });
  }
  function togglePrf(p) {
    var i = cfg.prfs.indexOf(p);
    if (i >= 0) cfg.prfs.splice(i, 1);
    else if (cfg.prfs.length < 3) cfg.prfs.push(p);
    else setVerdict('Three PRFs at most. Deselect one first.', 'warn');
    refreshChips();
  }
  function refreshChips() {
    var s = stage();
    Array.prototype.forEach.call(el.chips.children, function (b) {
      var p = +b.dataset.prf, on = cfg.prfs.indexOf(p) >= 0, bad = maxRange(p) < s.R;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('on', on);
      b.classList.toggle('bad', bad);
      b.querySelector('small').textContent = (bad ? 'folds ' : 'clear ') + maxRange(p).toFixed(0) + ' km';
    });
  }

  function sizeCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  /* Smith chart ---------------------------------------------------------- */
  function smithGeom(w, h) { var R = Math.min(w, h) / 2 - 8; return { cx: w / 2, cy: h / 2, R: R }; }
  function drawSmith(ev) {
    var s = sizeCanvas(el.smith), ctx = s.ctx, g = smithGeom(s.w, s.h);
    ctx.clearRect(0, 0, s.w, s.h);
    ctx.save();
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, 7); ctx.fillStyle = '#041a10'; ctx.fill(); ctx.clip();
    ctx.strokeStyle = 'rgba(56,255,138,.28)'; ctx.lineWidth = 1;
    [0.2, 0.5, 1, 2, 5].forEach(function (r) {
      ctx.beginPath(); ctx.arc(g.cx + g.R * r / (1 + r), g.cy, g.R / (1 + r), 0, 7); ctx.stroke();
    });
    [0.2, 0.5, 1, 2, 5].forEach(function (x) {
      [1, -1].forEach(function (sg) {
        ctx.beginPath(); ctx.arc(g.cx + g.R, g.cy - sg * g.R / x, g.R / x, 0, 7); ctx.stroke();
      });
    });
    ctx.beginPath(); ctx.moveTo(g.cx - g.R, g.cy); ctx.lineTo(g.cx + g.R, g.cy); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#38ff8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R, 0, 7); ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,210,90,.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R * 0.2, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,210,90,.9)'; ctx.font = '11px sans-serif'; ctx.fillText('VSWR 1.5', g.cx + 6, g.cy - g.R * 0.2 - 4);
    var px = g.cx + ev.cav.g.re * g.R, py = g.cy - ev.cav.g.im * g.R;
    var good = ev.cav.vswr <= 1.5;
    ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fillStyle = good ? '#38ff8a' : '#ff6b5e'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#04120b'; ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 13, 0, 7); ctx.strokeStyle = good ? '#38ff8a' : '#ff6b5e'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function smithPointer(e) {
    var rect = el.smith.getBoundingClientRect(), g = smithGeom(rect.width, rect.height);
    var gx = (e.clientX - rect.left - g.cx) / g.R, gy = -(e.clientY - rect.top - g.cy) / g.R;
    var m = Math.hypot(gx, gy);
    if (m > 0.97) { gx *= 0.97 / m; gy *= 0.97 / m; }
    var dr = (1 - gx) * (1 - gx) + gy * gy;
    var r = (1 - gx * gx - gy * gy) / dr, x = 2 * gy / dr;
    var s = stage();
    cfg.iris = Math.max(-1, Math.min(1, Math.log10(Math.max(r, 0.01) * s.b0)));
    cfg.plunger = Math.max(-1.5, Math.min(1.5, x / K_REACT + drifted(s, state.tClock)));
    el.iris.value = cfg.iris; el.plunger.value = cfg.plunger;
  }

  /* Range profile -------------------------------------------------------- */
  function drawProfile(ev) {
    var s = sizeCanvas(el.profile), ctx = s.ctx, w = s.w, h = s.h, padL = 30, padB = 22, padT = 8;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#041a10'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56,255,138,.18)'; ctx.lineWidth = 1;
    for (var gy = 0; gy <= 4; gy++) { var yy = padT + (h - padT - padB) * gy / 4; ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w, yy); ctx.stroke(); }
    var geo = ev.geo, N = ev.ys.length;
    function X(rel) { return padL + (rel + geo.W / 2) / geo.W * (w - padL - 4); }
    function Y(v) { return h - padB - Math.min(v, 1.05) / 1.05 * (h - padT - padB); }
    ctx.beginPath();
    for (var j = 0; j < N; j++) { var xx = X(ev.rel[j]); if (j) ctx.lineTo(xx, Y(ev.thr[j])); else ctx.moveTo(xx, Y(ev.thr[j])); }
    ctx.strokeStyle = '#ffd25a'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(X(ev.rel[0]), Y(0));
    for (j = 0; j < N; j++) ctx.lineTo(X(ev.rel[j]), Y(ev.ys[j]));
    ctx.lineTo(X(ev.rel[N - 1]), Y(0)); ctx.closePath();
    ctx.fillStyle = 'rgba(56,255,138,.18)'; ctx.fill();
    ctx.beginPath();
    for (j = 0; j < N; j++) { if (j) ctx.lineTo(X(ev.rel[j]), Y(ev.ys[j])); else ctx.moveTo(X(ev.rel[j]), Y(ev.ys[j])); }
    ctx.strokeStyle = '#38ff8a'; ctx.lineWidth = 2; ctx.stroke();
    [[geo.r1, ev.det1, 'A'], [geo.r2, ev.det2, 'B']].forEach(function (t) {
      ctx.strokeStyle = t[1] ? 'rgba(56,255,138,.8)' : 'rgba(255,107,94,.9)';
      ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(t[0]), padT); ctx.lineTo(X(t[0]), h - padB); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = t[1] ? '#38ff8a' : '#ff6b5e'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(t[2], X(t[0]) - 4, padT + 10);
    });
    ctx.fillStyle = '#8bd9ad'; ctx.font = '11px sans-serif';
    ctx.fillText('range offset (m)', padL, h - 6);
    ctx.fillText('-' + Math.round(geo.W / 2), padL, h - padB + 12);
    ctx.fillText('+' + Math.round(geo.W / 2), w - 30, h - padB + 12);
    ctx.fillText('amp', 2, padT + 10);
  }

  /* Doppler / MTI -------------------------------------------------------- */
  function drawDoppler() {
    var s = sizeCanvas(el.doppler), ctx = s.ctx, w = s.w, h = s.h, padL = 30, padB = 20, padT = 8, vmax = 150;
    var st = stage(), n = cfg.prfs.length;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#041a10'; ctx.fillRect(0, 0, w, h);
    function X(v) { return padL + v / vmax * (w - padL - 4); }
    function Y(g) { return h - padB - g * (h - padT - padB); }
    ctx.strokeStyle = 'rgba(56,255,138,.18)'; ctx.lineWidth = 1;
    for (var i = 0; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(padL, Y(i / 3)); ctx.lineTo(w, Y(i / 3)); ctx.stroke(); }
    if (n) {
      ctx.beginPath();
      for (var v = 0; v <= vmax; v += 1) { var g = mtiGain(v, cfg.prfs) / Math.sqrt(n); if (v) ctx.lineTo(X(v), Y(g)); else ctx.moveTo(X(v), Y(g)); }
      ctx.strokeStyle = '#38ff8a'; ctx.lineWidth = 2; ctx.stroke();
    }
    [[st.v1, 'A'], [st.v2, 'B']].forEach(function (t, idx) {
      ctx.strokeStyle = idx ? '#6fc3ff' : '#ffd25a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(X(t[0]), padT); ctx.lineTo(X(t[0]), h - padB); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = idx ? '#6fc3ff' : '#ffd25a'; ctx.font = 'bold 12px sans-serif'; ctx.fillText(t[1] + ' ' + t[0] + ' m/s', Math.min(X(t[0]) + 3, w - 70), padT + 12 + idx * 13);
    });
    ctx.fillStyle = '#8bd9ad'; ctx.font = '11px sans-serif';
    ctx.fillText('radial speed (m/s)', padL, h - 5); ctx.fillText('0', padL, h - padB + 11); ctx.fillText(String(vmax), w - 24, h - padB + 11);
  }

  /* HUD / flow ----------------------------------------------------------- */
  function setVerdict(msg, kind) { el.verdict.textContent = msg; el.verdict.className = 'verdict ' + (kind || ''); }
  function updateHud() {
    $('hud-stage').textContent = state.stage + 1; $('hud-shots').textContent = state.shots;
    $('hud-hull').textContent = state.hull; $('hud-score').textContent = state.score; $('hud-best').textContent = state.best;
  }
  function loadStage() {
    var s = stage();
    state.shots = SHOTS; state.busy = false;
    cfg.iris = 0.4; cfg.plunger = 0; el.iris.value = cfg.iris; el.plunger.value = cfg.plunger;
    cfg.bi = 2; el.bw.value = 2; cfg.hamming = false; cfg.prfs = [800]; setWin(false);
    $('brief').textContent = 'Stage ' + (state.stage + 1) + ' of ' + TOTAL + ': ' + s.name + '. Targets A and B at ' + s.R + ' km, ' + s.dr + ' m apart, closing at ' + s.v1 + ' and ' + s.v2 + ' m/s.';
    refreshChips(); updateHud();
    setVerdict('Tune the cavity, set bandwidth and PRFs, then transmit.', '');
  }
  function setWin(h) {
    cfg.hamming = h;
    el.win0.classList.toggle('on', !h); el.win1.classList.toggle('on', h);
    el.win0.setAttribute('aria-pressed', String(!h)); el.win1.setAttribute('aria-pressed', String(h));
  }
  function saveBest() { if (state.score > state.best) { state.best = state.score; try { window.localStorage.setItem(KEY, String(state.best)); } catch (e) { /* ignore */ } } }

  function showResult(title, text, btn) {
    $('res-title').textContent = title; $('res-text').textContent = text; $('res-btn').textContent = btn;
    lastFocus = document.activeElement; el.result.hidden = false; $('res-btn').focus();
  }
  function transmit() {
    if (state.over || state.busy || !el.result.hidden || !el.help.hidden) return;
    var s = stage(), ev = evaluate(s, cfg, state.tClock);
    state.last = ev;
    if (ev.pass) {
      var vs = ev.cav.vswr, tight = vs <= 1.1 ? 300 : vs <= 1.3 ? 200 : vs <= 1.6 ? 100 : 0;
      var gain = 200 + tight + state.shots * 50 + (state.stage + 1) * 20;
      state.score += gain; saveBest(); updateHud();
      setVerdict('Both targets resolved. +' + gain + ' points.', 'ok');
      state.busy = true;
      if (state.stage === TOTAL - 1) { state.over = true; showResult('Radar master', 'All 12 range stages cleared. Final score ' + state.score + '.', 'Play again'); }
      else showResult('Stage clear', 'VSWR ' + vs.toFixed(2) + ' with ' + (ev.res).toFixed(1) + ' m resolution. +' + gain + ' points.', 'Next stage');
      return;
    }
    state.shots--; updateHud();
    setVerdict('Miss. ' + ev.reasons.join(' '), 'bad');
    if (state.shots <= 0) {
      state.hull--; updateHud();
      if (state.hull <= 0) { state.over = true; saveBest(); showResult('Radar lost', 'The transmitter overheated. Final score ' + state.score + '.', 'Try again'); }
      else { state.busy = true; showResult('Out of shots', 'Hull damaged. The stage resets with a fresh cavity. ' + state.hull + ' hull left.', 'Retry stage'); }
    }
  }
  $('res-btn').addEventListener('click', function () {
    el.result.hidden = true;
    if (state.over) { restart(); return; }
    if (state.busy && state.last && state.last.pass) state.stage++;
    loadStage(); el.fire.focus();
  });
  function restart() {
    state.stage = 0; state.hull = HULL; state.score = 0; state.over = false; el.result.hidden = true; loadStage();
  }
  $('restart').addEventListener('click', restart);
  el.fire.addEventListener('click', transmit);

  function openHelp() { lastFocus = document.activeElement; el.help.hidden = false; $('help-close').focus(); }
  function closeHelp() { el.help.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  el.help.addEventListener('click', function (e) { if (e.target === el.help) closeHelp(); });

  el.plunger.addEventListener('input', function () { cfg.plunger = +el.plunger.value; });
  el.iris.addEventListener('input', function () { cfg.iris = +el.iris.value; });
  el.bw.addEventListener('input', function () { cfg.bi = +el.bw.value; });
  el.win0.addEventListener('click', function () { setWin(false); });
  el.win1.addEventListener('click', function () { setWin(true); });

  el.smith.addEventListener('pointerdown', function (e) { drag = true; el.smith.setPointerCapture(e.pointerId); smithPointer(e); });
  el.smith.addEventListener('pointermove', function (e) { if (drag) smithPointer(e); });
  el.smith.addEventListener('pointerup', function () { drag = false; });
  el.smith.addEventListener('pointercancel', function () { drag = false; });
  el.smith.addEventListener('keydown', function (e) {
    var st = 0.03, hit = true;
    if (e.key === 'ArrowLeft') cfg.plunger -= st; else if (e.key === 'ArrowRight') cfg.plunger += st;
    else if (e.key === 'ArrowUp') cfg.iris += st / 1.5; else if (e.key === 'ArrowDown') cfg.iris -= st / 1.5; else hit = false;
    if (hit) {
      cfg.plunger = Math.max(-1.5, Math.min(1.5, cfg.plunger)); cfg.iris = Math.max(-1, Math.min(1, cfg.iris));
      el.plunger.value = cfg.plunger; el.iris.value = cfg.iris; e.preventDefault();
    }
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') { if (!el.help.hidden) closeHelp(); return; }
    if (!el.help.hidden || !el.result.hidden) return;
    if (e.key === 'h' || e.key === 'H') { openHelp(); return; }
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') { e.preventDefault(); transmit(); return; }
    if (e.key === 'Enter' && tag !== 'BUTTON') { transmit(); return; }
    if (e.key === 'w' || e.key === 'W') { setWin(!cfg.hamming); return; }
    if (/^[1-6]$/.test(e.key) && tag !== 'INPUT') togglePrf(PRFS[+e.key - 1]);
  });

  function frame(ts) {
    state.tClock = ts / 1000;
    var s = stage(), ev = evaluate(s, cfg, state.tClock);
    drawSmith(ev); drawProfile(ev); drawDoppler();
    $('vswr-read').textContent = 'VSWR ' + (ev.cav.vswr > 50 ? '>50' : ev.cav.vswr.toFixed(2));
    $('eff-read').textContent = 'Power delivered ' + Math.round(ev.cav.eff * 100) + '%' + (s.drift ? ' - cavity drifts, re-tune before firing' : '');
    $('res-read').textContent = 'res ' + ev.res.toFixed(1) + ' m';
    $('bw-out').textContent = BANDS[cfg.bi] + ' MHz';
    $('prof-read').textContent = 'Separation ' + s.dr + ' m. Peak A ' + ev.p1.toFixed(2) + ', peak B ' + ev.p2.toFixed(2) + ', dip ' + (Math.min(ev.p1, ev.p2) ? (ev.valley / Math.min(ev.p1, ev.p2)).toFixed(2) : '-') + (ev.resolved ? ' (resolved)' : ' (need 0.71 or less)');
    $('prf-read').textContent = cfg.prfs.length ? 'Blind speeds repeat every ' + cfg.prfs.map(function (p) { return blindSpeed(p).toFixed(0); }).join(' / ') + ' m/s. Dwell split ' + cfg.prfs.length + ' way' + (cfg.prfs.length > 1 ? 's' : '') + '.' : 'No PRF selected.';
    $('dop-read').textContent = cfg.prfs.length + ' PRF';
    if (reduced) window.setTimeout(function () { window.requestAnimationFrame(frame); }, 120);
    else window.requestAnimationFrame(frame);
  }

  buildChips();
  loadStage();
  window.requestAnimationFrame(frame);
})();
