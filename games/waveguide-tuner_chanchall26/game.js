(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Constants
   * ------------------------------------------------------------------ */
  var TWO_PI = Math.PI * 2;
  var SP = 0.125;                  // stub spacing in wavelengths (one eighth)
  var D_MIN = 0.03, D_MAX = 0.47;  // stub depth range in wavelengths
  var TUBES = 3, MAX_STRIKES = 3, TIME_LIMIT = 100, LOCK_TIME = 1.5;
  var N_PUZZLES = 14;
  var BEST_KEY = 'waveguide_tuner_best_v1';
  var NAMES = ['Cold Start', 'Slot Array', 'Window Mismatch', 'Iris Reactance', 'Ferrite Load', 'Rotary Joint', 'Antenna Feed',
    'Water Load', 'Duplexer Port', 'Phase Shifter', 'Switch Arc', 'Slotted Radome', 'Wet Flange', 'Full Power'];

  /* ------------------------------------------------------------------ *
   *  Complex helpers and line physics (exported for the harness)
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
  function cabs(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1]); }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Move a normalised admittance a distance ell (wavelengths) toward the generator.
  function lineY(y, ell) {
    var th = TWO_PI * ell, c = Math.cos(th), s = Math.sin(th);
    return cdiv([y[0] * c, y[1] * c + s], [c - y[1] * s, y[0] * s]);
  }
  // Susceptance of a short-circuited stub of depth d (wavelengths).
  function stubB(d) {
    var th = TWO_PI * d;
    return clamp(-Math.cos(th) / Math.sin(th), -12, 12);
  }
  // Chart coordinate of an admittance (admittance Smith chart: centre is a match).
  function chartPt(y) { return cdiv([y[0] - 1, y[1]], [y[0] + 1, y[1]]); }
  // Voltage reflection coefficient seen looking toward the load at an admittance y.
  function gammaV(y) { return cdiv([1 - y[0], -y[1]], [1 + y[0], y[1]]); }

  // Walk from the load to the generator through three stubs. Returns every waypoint.
  function chain(P, d) {
    var y0 = P.yL, y1 = lineY(y0, P.ell1);
    var y1s = [y1[0], y1[1] + stubB(d[0])];
    var y2 = lineY(y1s, SP), y2s = [y2[0], y2[1] + stubB(d[1])];
    var y3 = lineY(y2s, SP), y3s = [y3[0], y3[1] + stubB(d[2])];
    return { yL: y0, a0: y1, a: y1s, b0: y2, b: y2s, c0: y3, c: y3s };
  }
  function gammaFor(P, d) { return cabs(gammaV(chain(P, d).c)); }

  // Grid search plus pattern search for the best reachable match of a puzzle.
  function bestMatch(P) {
    var best = 9, bd = [0.25, 0.25, 0.25], n = 18, i, j, k, d, g;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) for (k = 0; k < n; k++) {
      d = [D_MIN + (D_MAX - D_MIN) * i / (n - 1), D_MIN + (D_MAX - D_MIN) * j / (n - 1), D_MIN + (D_MAX - D_MIN) * k / (n - 1)];
      g = gammaFor(P, d);
      if (g < best) { best = g; bd = d; }
    }
    var step = 0.02;
    for (var r = 0; r < 6; r++) {
      for (var pass = 0; pass < 30; pass++) {
        var improved = false;
        for (var a = 0; a < 3; a++) for (var sgn = -1; sgn <= 1; sgn += 2) {
          var t = bd.slice(); t[a] = clamp(t[a] + sgn * step, D_MIN, D_MAX);
          g = gammaFor(P, t);
          if (g < best) { best = g; bd = t; improved = true; }
        }
        if (!improved) break;
      }
      step /= 2.2;
    }
    return { gamma: best, d: bd };
  }

  function makePuzzle(i) {
    var gm = 0.3 + 0.034 * i;
    for (var attempt = 0; attempt < 40; attempt++) {
      var rnd = mulberry32(i * 7919 + attempt * 131 + 5);
      var ang = rnd() * TWO_PI;
      var gl = [gm * Math.cos(ang), gm * Math.sin(ang)];
      var yL = cdiv([1 - gl[0], -gl[1]], [1 + gl[0], gl[1]]);
      var P = {
        idx: i, name: NAMES[i], gammaL: gm, yL: yL, ell1: 0.04 + rnd() * 0.42,
        vratio: 1.6 - 0.032 * i, target: Math.max(0.04, 0.12 - 0.006 * i), period: 6 - 0.15 * i
      };
      var m = bestMatch(P);
      if (m.gamma < 0.015) { P.reach = m.gamma; P.sol = m.d; return P; }
    }
    return null;
  }

  window.WaveguideTuner = Object.freeze({
    lineY: lineY, stubB: stubB, chain: chain, gammaFor: gammaFor, gammaV: gammaV, makePuzzle: makePuzzle, bestMatch: bestMatch, N: N_PUZZLES
  });

  /* ------------------------------------------------------------------ *
   *  DOM and state
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var smithCv = $('smith'), sctx = smithCv.getContext('2d');
  var waveCv = $('wave'), wctx = waveCv.getContext('2d');
  var sliders = [$('stub0'), $('stub1'), $('stub2')];
  var reduceMotion = false;
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotion = mq.matches;
    if (mq.addEventListener) mq.addEventListener('change', function (e) { reduceMotion = e.matches; });
  }
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function setStyle(id, prop, v) { var k = id + prop; if (hudCache[k] !== v) { hudCache[k] = v; $(id).style[prop] = v; } }

  var S = {
    state: 'menu', idx: 0, P: null, score: 0, best: 0, tubes: TUBES, d: [0.25, 0.25, 0.25], sel: 0,
    time: 0, pulseT: 0, strikes: 0, lock: 0, gamma: 0, ch: null, flash: 0, flashBad: false, phase: 0, warn: ''
  };
  var puzzles = [];
  var keys = {}, overlayAction = null, rafId = 0, last = 0, acc = 0, stopped = false;

  function loadBest() {
    try { var v = JSON.parse(localStorage.getItem(BEST_KEY)); if (typeof v === 'number' && v > 0) S.best = v; } catch (e) { S.best = 0; }
  }
  function saveBest() {
    if (S.score > S.best) {
      S.best = S.score;
      try { localStorage.setItem(BEST_KEY, JSON.stringify(S.best)); } catch (e) { /* storage unavailable */ }
    }
  }
  function setStatus(t, cls) { var el = $('status-line'); el.textContent = t; el.className = 'status-line' + (cls ? ' ' + cls : ''); }
  function getPuzzle(i) { if (!puzzles[i]) puzzles[i] = makePuzzle(i) || makePuzzle(i + 1); return puzzles[i]; }

  function recompute() {
    S.ch = chain(S.P, S.d);
    S.gamma = cabs(gammaV(S.ch.c));
  }
  function initPuzzle(i) {
    S.idx = i; S.P = getPuzzle(i);
    S.d = [0.25, 0.25, 0.25]; S.sel = 0;
    S.time = 0; S.pulseT = 0; S.pulsed = false; S.strikes = 0; S.lock = 0; S.flash = 0; S.warn = '';
    for (var k = 0; k < 3; k++) sliders[k].value = S.d[k];
    recompute();
  }

  /* ------------------------------------------------------------------ *
   *  Overlay and flow
   * ------------------------------------------------------------------ */
  function showOverlay(title, text, stats, label, action) {
    $('ov-title').textContent = title; $('ov-text').textContent = text; $('ov-stats').textContent = stats || '';
    $('ov-primary').textContent = label; overlayAction = action;
    $('overlay').classList.remove('hidden');
    $('ov-primary').focus({ preventScroll: true });
  }
  function hideOverlay() {
    $('overlay').classList.add('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function briefPuzzle(i) {
    initPuzzle(i);
    S.state = 'brief';
    var P = S.P;
    showOverlay('Puzzle ' + (i + 1) + ' of ' + N_PUZZLES + ': ' + P.name,
      'The load reflects part of the pulse. Slide the stubs to cancel it before the arcs build up.',
      'Load reflection ' + P.gammaL.toFixed(2) + '   VSWR ' + ((1 + P.gammaL) / (1 - P.gammaL)).toFixed(1) +
      '\nArc limit ' + Math.round((P.vratio - 1) * 100) + '% reflection   Lock below ' + P.target.toFixed(2) +
      '\nPulse every ' + P.period.toFixed(1) + ' s',
      'Begin', function () { S.state = 'playing'; hideOverlay(); setStatus('Select a stub with 1, 2 or 3 and slide it.', ''); });
    setStatus('Puzzle ' + (i + 1) + ' briefing.', '');
  }
  function newRun() { S.score = 0; S.tubes = TUBES; briefPuzzle(0); }

  function failPuzzle(reason) {
    if (S.state !== 'playing') return;
    S.tubes--;
    if (S.tubes <= 0) {
      saveBest(); S.state = 'gameover';
      showOverlay('Tubes exhausted', reason + ' No spare tubes remain.', 'Final score ' + S.score + '\nBest ' + S.best, 'New run', newRun);
      setStatus(reason + ' Run over.', 'bad');
    } else {
      S.state = 'fail';
      showOverlay('Tube burned out', reason, 'Spare tubes left ' + S.tubes, 'Retry puzzle', function () { briefPuzzle(S.idx); });
      setStatus(reason, 'bad');
    }
  }
  function solvePuzzle() {
    var bT = Math.round(Math.max(0, TIME_LIMIT - S.time) * 5), bS = (MAX_STRIKES - S.strikes) * 100;
    S.score += 500 + bT + bS;
    saveBest();
    var stats = 'Match |G| ' + S.gamma.toFixed(3) + '\nTime bonus +' + bT + '\nStrike bonus +' + bS + '\nScore ' + S.score;
    if (S.idx >= N_PUZZLES - 1) {
      S.state = 'win';
      showOverlay('All puzzles matched', 'Every load is matched and the dummy load stays cool. The transmitter is ready.', stats + '\nBest ' + S.best, 'Tune again', newRun);
      setStatus('Run complete.', 'good');
    } else {
      S.state = 'legdone';
      showOverlay('Matched: ' + S.P.name, 'Reflected power is almost gone.', stats, 'Next puzzle', function () { briefPuzzle(S.idx + 1); });
      setStatus('Match locked.', 'good');
    }
  }
  function pauseGame() {
    if (S.state !== 'playing') return;
    S.state = 'paused';
    showOverlay('Paused', 'The magnetron is idle. Stubs keep their positions.', '', 'Resume', resumeGame);
  }
  function resumeGame() { if (S.state === 'paused') { S.state = 'playing'; hideOverlay(); } }

  /* ------------------------------------------------------------------ *
   *  Simulation
   * ------------------------------------------------------------------ */
  function step(dt) {
    var P = S.P;
    S.time += dt;
    S.phase += dt * 3;
    var rate = (keys.shift ? 0.03 : 0.12) * dt;
    if (keys.left) S.d[S.sel] -= rate;
    if (keys.right) S.d[S.sel] += rate;
    S.d[S.sel] = clamp(S.d[S.sel], D_MIN, D_MAX);
    recompute();

    // Match lock
    if (S.gamma <= P.target) S.lock += dt / LOCK_TIME; else S.lock = Math.max(0, S.lock - dt / 0.6);

    // Pulses: the first one after two periods of warm-up
    S.pulseT += dt;
    var first = S.pulsed ? 1 : 2;
    if (S.pulseT >= P.period * first) {
      S.pulseT = 0; S.pulsed = true;
      var vpk = 1 + S.gamma;
      S.flash = 0.5;
      if (vpk > P.vratio) {
        S.strikes++; S.flashBad = true;
        S.score = Math.max(0, S.score - 50);
        setStatus('Arc in the waveguide. Peak voltage was above the limit. Strike ' + S.strikes + ' of ' + MAX_STRIKES + '.', 'bad');
      } else {
        S.flashBad = false;
        setStatus('Pulse delivered cleanly.', 'good');
      }
    }
    if (S.flash > 0) S.flash -= dt;

    var wk = '';
    if (1 + S.gamma > P.vratio) wk = 'over';
    else if (S.gamma <= P.target) wk = 'lock';
    if (wk !== S.warn) {
      S.warn = wk;
      if (wk === 'over') setStatus('Peak voltage is over the arc limit. Reduce the reflection before the next pulse.', 'warn');
      else if (wk === 'lock') setStatus('Inside the lock circle. Hold it steady.', '');
    }

    if (S.lock >= 1) { solvePuzzle(); return; }
    if (S.strikes >= MAX_STRIKES) { failPuzzle('Repeated arcing burned out the tube.'); return; }
    if (S.time > TIME_LIMIT) failPuzzle('The test window closed before the match was locked.');
  }

  /* ------------------------------------------------------------------ *
   *  Rendering: Smith chart
   * ------------------------------------------------------------------ */
  var SZ = 560, CX = 280, CY = 280, R = 250;
  function pt(y) { var g = chartPt(y); return [CX + R * g[0], CY - R * g[1]]; }

  function drawSmith() {
    var c = sctx, P = S.P, i;
    c.fillStyle = '#0d0820'; c.fillRect(0, 0, SZ, SZ);
    c.save();
    c.beginPath(); c.arc(CX, CY, R, 0, TWO_PI); c.clip();
    c.fillStyle = '#140c2b'; c.fillRect(0, 0, SZ, SZ);
    c.lineWidth = 1; c.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    var gs = [0.2, 0.5, 1, 2, 5];
    for (i = 0; i < gs.length; i++) {
      c.beginPath(); c.arc(CX + R * gs[i] / (1 + gs[i]), CY, R / (1 + gs[i]), 0, TWO_PI); c.stroke();
    }
    var bs = [0.2, 0.5, 1, 2, 5];
    for (i = 0; i < bs.length; i++) {
      c.beginPath(); c.arc(CX + R, CY - R / bs[i], R / bs[i], 0, TWO_PI); c.stroke();
      c.beginPath(); c.arc(CX + R, CY + R / bs[i], R / bs[i], 0, TWO_PI); c.stroke();
    }
    c.strokeStyle = 'rgba(167, 139, 250, 0.55)';
    c.beginPath(); c.moveTo(CX - R, CY); c.lineTo(CX + R, CY); c.stroke();
    // constant |G| circle of the load
    c.setLineDash([4, 4]); c.strokeStyle = 'rgba(248, 113, 113, 0.6)';
    c.beginPath(); c.arc(CX, CY, R * P.gammaL, 0, TWO_PI); c.stroke(); c.setLineDash([]);
    c.restore();
    c.strokeStyle = '#a78bfa'; c.lineWidth = 2; c.beginPath(); c.arc(CX, CY, R, 0, TWO_PI); c.stroke();

    // Lock circle
    c.fillStyle = 'rgba(163, 230, 53, 0.25)'; c.strokeStyle = '#a3e635'; c.lineWidth = 2;
    c.beginPath(); c.arc(CX, CY, R * P.target, 0, TWO_PI); c.fill(); c.stroke();

    // Trajectory
    var ch = S.ch;
    function lineSeg(y, ell) {
      c.strokeStyle = '#22d3ee'; c.lineWidth = 3; c.beginPath();
      var p0 = pt(y); c.moveTo(p0[0], p0[1]);
      for (var k = 1; k <= 28; k++) { var p = pt(lineY(y, ell * k / 28)); c.lineTo(p[0], p[1]); }
      c.stroke();
    }
    function stubSeg(y, b) {
      c.strokeStyle = '#fb923c'; c.lineWidth = 3; c.beginPath();
      var p0 = pt(y); c.moveTo(p0[0], p0[1]);
      for (var k = 1; k <= 20; k++) { var p = pt([y[0], y[1] + b * k / 20]); c.lineTo(p[0], p[1]); }
      c.stroke();
    }
    lineSeg(ch.yL, S.P.ell1); stubSeg(ch.a0, stubB(S.d[0]));
    lineSeg(ch.a, SP); stubSeg(ch.b0, stubB(S.d[1]));
    lineSeg(ch.b, SP); stubSeg(ch.c0, stubB(S.d[2]));
    var pts = [ch.yL, ch.a, ch.b, ch.c], labels = ['L', '1', '2', '3'];
    c.font = 'bold 14px system-ui, sans-serif'; c.textAlign = 'center';
    for (i = 0; i < pts.length; i++) {
      var p = pt(pts[i]);
      c.fillStyle = i === 3 ? '#fff' : '#f3eeff';
      c.beginPath(); c.arc(p[0], p[1], i === 3 ? 8 : 6, 0, TWO_PI); c.fill();
      c.fillStyle = '#12091f'; c.fillText(labels[i], p[0], p[1] + 5);
    }
    c.fillStyle = 'rgba(243, 238, 255, 0.75)'; c.font = '12px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillText('Admittance chart: centre = matched', 10, 18);
    c.fillStyle = '#22d3ee'; c.fillText('line', 10, 36);
    c.fillStyle = '#fb923c'; c.fillText('stub', 50, 36);
    c.fillStyle = '#a3e635'; c.fillText('lock', 94, 36);
  }

  /* ------------------------------------------------------------------ *
   *  Rendering: travelling waves
   * ------------------------------------------------------------------ */
  function drawWave() {
    var c = wctx, P = S.P, W = 560, H = 560, x0 = 14, x1 = W - 14, midY = 230, amp = 96;
    c.fillStyle = '#0d0820'; c.fillRect(0, 0, W, H);
    var g = gammaV(S.ch.c), gm = cabs(g), ph = Math.atan2(g[1], g[0]);
    var wt = reduceMotion ? 0.6 : S.phase;
    function X(z) { return x0 + (z + 2) / 2 * (x1 - x0); }        // z in wavelengths, -2 .. 0
    function Y(v) { return midY - v * amp / 2; }

    c.fillStyle = 'rgba(167, 139, 250, 0.08)'; c.fillRect(x0, Y(2), x1 - x0, Y(-2) - Y(2));
    c.strokeStyle = 'rgba(167, 139, 250, 0.3)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x0, midY); c.lineTo(x1, midY); c.stroke();
    for (var w = 0; w <= 2; w += 0.5) { c.beginPath(); c.moveTo(X(-w), Y(2)); c.lineTo(X(-w), Y(-2)); c.stroke(); }

    // Arc limit
    var over = 1 + gm > P.vratio;
    c.setLineDash([6, 4]); c.strokeStyle = '#f87171'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x0, Y(P.vratio)); c.lineTo(x1, Y(P.vratio)); c.moveTo(x0, Y(-P.vratio)); c.lineTo(x1, Y(-P.vratio)); c.stroke();
    // Envelope
    c.strokeStyle = over ? '#fb923c' : 'rgba(243, 238, 255, 0.6)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x0, Y(1 + gm)); c.lineTo(x1, Y(1 + gm)); c.moveTo(x0, Y(-1 - gm)); c.lineTo(x1, Y(-1 - gm)); c.stroke();
    c.setLineDash([]);

    function trace(fn, color, lw) {
      c.strokeStyle = color; c.lineWidth = lw; c.beginPath();
      for (var px = 0; px <= 200; px++) {
        var z = -2 + 2 * px / 200, v = fn(z);
        if (px === 0) c.moveTo(X(z), Y(v)); else c.lineTo(X(z), Y(v));
      }
      c.stroke();
    }
    var fwd = function (z) { return Math.cos(wt - TWO_PI * z); };
    var ref = function (z) { return gm * Math.cos(wt + TWO_PI * z + ph); };
    trace(fwd, '#60a5fa', 2);
    trace(ref, '#f472b6', 2);
    trace(function (z) { return fwd(z) + ref(z); }, over ? '#fb923c' : '#ffffff', 3);

    c.font = '12px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillStyle = '#60a5fa'; c.fillText('forward', 14, 20);
    c.fillStyle = '#f472b6'; c.fillText('reflected', 80, 20);
    c.fillStyle = '#ffffff'; c.fillText('total', 156, 20);
    c.fillStyle = '#f87171'; c.fillText('arc limit', 204, 20);
    c.fillStyle = 'rgba(243, 238, 255, 0.7)'; c.textAlign = 'right';
    c.fillText('2 wavelengths at the generator side of stub 3', W - 14, H / 2 + 8);

    // Reflected-power readout
    var pr = gm * gm;
    c.textAlign = 'left'; c.fillStyle = '#f3eeff'; c.font = 'bold 14px system-ui, sans-serif';
    c.fillText('Reflected power ' + (pr * 100).toFixed(1) + '%   Delivered ' + ((1 - pr) * 100).toFixed(1) + '%', 14, 360);

    // Dummy-load heat bar and magnetron pulse
    c.font = '12px system-ui, sans-serif'; c.fillStyle = 'rgba(243, 238, 255, 0.7)';
    c.fillText('Dummy load absorbs', 14, 392);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(14, 400, W - 28, 16);
    c.fillStyle = '#fb923c'; c.fillRect(14, 400, (W - 28) * (1 - pr), 16);
    c.fillStyle = 'rgba(243, 238, 255, 0.7)'; c.fillText('Magnetron pulse', 14, 444);
    var period = P.period * (S.pulsed ? 1 : 2);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(14, 452, W - 28, 16);
    c.fillStyle = '#a78bfa'; c.fillRect(14, 452, (W - 28) * clamp(S.pulseT / period, 0, 1), 16);
    if (S.flash > 0) {
      c.fillStyle = S.flashBad ? 'rgba(248, 113, 113, ' + (S.flash * 1.2).toFixed(2) + ')' : 'rgba(94, 234, 212, ' + (S.flash * 0.9).toFixed(2) + ')';
      c.fillRect(0, 0, W, H);
    }
  }

  function updateHud() {
    var P = S.P, g = S.gamma;
    setText('hud-leg', (S.idx + 1) + '/' + N_PUZZLES);
    setText('hud-score', String(S.score));
    setText('hud-best', String(Math.max(S.best, S.score)));
    setText('hud-lives', String(S.tubes));
    setText('hud-time', String(Math.max(0, Math.ceil(TIME_LIMIT - S.time))));
    for (var k = 0; k < 3; k++) {
      setText('stub' + k + '-read', S.d[k].toFixed(3) + ' (b ' + (stubB(S.d[k]) >= 0 ? '+' : '') + stubB(S.d[k]).toFixed(2) + ')');
      if (parseFloat(sliders[k].value) !== S.d[k]) sliders[k].value = S.d[k];
      $('ctrl-' + k).classList.toggle('active', S.sel === k);
    }
    setText('gam-read', g.toFixed(3));
    setStyle('gam-fill', 'width', clamp(g, 0, 1) * 100 + '%');
    setStyle('gam-target', 'left', P.target * 100 + '%');
    var rl = g > 1e-4 ? -20 * Math.log10(g) : 80;
    setText('vswr-read', 'VSWR ' + ((1 + g) / Math.max(1 - g, 1e-3)).toFixed(2) + ' / RL ' + rl.toFixed(1) + ' dB');
    setStyle('rl-fill', 'width', clamp(rl / 30, 0, 1) * 100 + '%');
    var vpk = 1 + g;
    setText('volt-read', Math.round(vpk / P.vratio * 100) + '% of limit');
    setStyle('volt-fill', 'width', clamp(vpk / 2, 0, 1) * 100 + '%');
    setStyle('volt-limit', 'left', P.vratio / 2 * 100 + '%');
    var period = P.period * (S.pulsed ? 1 : 2);
    setText('pulse-read', 'fires in ' + Math.max(0, period - S.pulseT).toFixed(1) + ' s');
    setStyle('pulse-fill', 'width', clamp(S.pulseT / period, 0, 1) * 100 + '%');
    setText('lock-read', Math.round(clamp(S.lock, 0, 1) * 100) + '%');
    setStyle('lock-fill', 'width', clamp(S.lock, 0, 1) * 100 + '%');
    setText('strike-read', S.strikes + ' / ' + MAX_STRIKES);
    setStyle('strike-fill', 'width', S.strikes / MAX_STRIKES * 100 + '%');
  }

  var FIXED = 1 / 60;
  function frame(now) {
    if (stopped) return;
    rafId = requestAnimationFrame(frame);
    var elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (S.state === 'playing') {
      acc += elapsed;
      var guard = 0;
      while (acc >= FIXED && guard++ < 6) { step(FIXED); acc -= FIXED; if (S.state !== 'playing') { acc = 0; break; } }
    } else { acc = 0; if (!reduceMotion) S.phase += elapsed * 3; }
    drawSmith(); drawWave(); updateHud();
  }

  /* ------------------------------------------------------------------ *
   *  Input
   * ------------------------------------------------------------------ */
  function openHelp() { if (S.state === 'playing') pauseGame(); $('help-modal').classList.remove('hidden'); $('help-done').focus({ preventScroll: true }); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (S.state === 'paused') resumeGame(); }
  function select(k) { S.sel = k; }

  window.addEventListener('keydown', function (e) {
    var helpOpen = !$('help-modal').classList.contains('hidden');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (helpOpen) { if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); closeHelp(); } return; }
    if (e.key === 'Shift') { keys.shift = true; return; }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); return; }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); return; }
    if (e.key === '1' || e.key === '2' || e.key === '3') { select(parseInt(e.key, 10) - 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); select((S.sel + 2) % 3); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); select((S.sel + 1) % 3); return; }
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if (!e.repeat && S.state !== 'playing' && overlayAction) overlayAction(); return; }
    if (e.key === 'Enter') { if (S.state !== 'playing' && overlayAction && document.activeElement && document.activeElement.tagName !== 'BUTTON') overlayAction(); return; }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame();
    } else if (e.key === 'r' || e.key === 'R') newRun();
    else if (e.key === 'h' || e.key === 'H') openHelp();
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'Shift') keys.shift = false;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });
  window.addEventListener('blur', function () { keys = {}; if (S.state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && S.state === 'playing') pauseGame(); });

  sliders.forEach(function (sl, k) {
    sl.addEventListener('input', function () { S.d[k] = clamp(parseFloat(sl.value) || 0.25, D_MIN, D_MAX); S.sel = k; if (S.state !== 'playing') recompute(); });
    sl.addEventListener('focus', function () { S.sel = k; });
    sl.addEventListener('keydown', function (e) { if (e.key.indexOf('Arrow') === 0) e.preventDefault(); });
  });
  $('ov-primary').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-help').addEventListener('click', openHelp);
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-done').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', function () { if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame(); });
  $('restart-btn').addEventListener('click', newRun);

  function boot() {
    loadBest();
    initPuzzle(0);
    S.state = 'menu';
    showOverlay('Waveguide Tuner',
      'Slide three stubs along a waveguide to cancel the reflected power from a mismatched load. Follow the Smith chart, and stay under the arc limit when the magnetron fires.',
      'Press H any time for the full rules.', 'Start tuning', function () { newRun(); });
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  var sdk = window.ArcadeVerse;
  if (sdk) {
    if (sdk.onPause) sdk.onPause(function () { pauseGame(); });
    if (sdk.onTeardown) sdk.onTeardown(function () { stopped = true; cancelAnimationFrame(rafId); });
  }
  boot();
})();
