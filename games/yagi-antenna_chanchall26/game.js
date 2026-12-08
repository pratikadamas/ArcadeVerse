(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Constants
   * ------------------------------------------------------------------ */
  var TWO_PI = Math.PI * 2, DEG = Math.PI / 180;
  var WORLD = 10;                  // km across the city
  var SZ = 560, PXK = SZ / WORLD;
  var N_HUNTS = 12, BATTERIES = 3, STATIONS = 3, MAX_WRONG = 2;
  var Q = 14;                      // detuning sensitivity of parasitic current phase
  var NPAT = 720;                  // pattern samples around the circle
  var BEST_KEY = 'yagi_foxhunt_best_v1';

  /* ------------------------------------------------------------------ *
   *  Antenna model (pure, exported for the harness)
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Each element: position x along the boom (wavelengths), relative amplitude a, current phase psi.
  // The reflector (behind the driven element) and the directors (in front) carry currents whose
  // phase is set by detuning: a longer element is inductive and lags, a shorter one leads.
  function elements(p) {
    var s = p.spacing, ks = TWO_PI * s;
    var el = [{ x: 0, a: 1, psi: 0 }];
    el.push({ x: -s, a: 0.95, psi: Math.PI - Math.atan(Q * (p.lr - 1)) });
    var base = -Math.PI / 2 - Math.atan(Q * (p.ld - 1));
    var hw = 0.8 * Math.PI / (2 * (p.nd + 2));            // extra delay per director: a narrower beam
    for (var k = 1; k <= p.nd; k++) {
      el.push({ x: k * s, a: 0.95, psi: base - k * hw - (k - 1) * ks });
    }
    return el;
  }
  // Array-factor magnitude at angle theta (radians from the boom direction).
  function afMag(el, theta) {
    var re = 0, im = 0, c = Math.cos(theta);
    for (var i = 0; i < el.length; i++) {
      var ph = el[i].psi + TWO_PI * el[i].x * c;
      re += el[i].a * Math.cos(ph); im += el[i].a * Math.sin(ph);
    }
    return Math.sqrt(re * re + im * im);
  }
  // Pattern table in dB relative to an isotropic radiator in the azimuth plane, plus summary figures.
  function analyze(p) {
    var el = elements(p), af = new Float32Array(NPAT), sq = 0, i, mx = 0, mi = 0;
    for (i = 0; i < NPAT; i++) {
      af[i] = afMag(el, i / NPAT * TWO_PI);
      sq += af[i] * af[i];
      if (af[i] > mx) { mx = af[i]; mi = i; }
    }
    var ms = sq / NPAT, db = new Float32Array(NPAT);
    for (i = 0; i < NPAT; i++) db[i] = 20 * Math.log10(Math.max(af[i], 1e-3)) - 10 * Math.log10(ms);
    var peak = db[mi], width = 0, j;
    for (j = 1; j < NPAT / 2; j++) { if (db[(mi + j) % NPAT] < peak - 3) break; width++; }
    var wl = 0;
    for (j = 1; j < NPAT / 2; j++) { if (db[(mi - j + NPAT) % NPAT] < peak - 3) break; wl++; }
    var rear = -99;
    for (i = 0; i < NPAT; i++) {
      var dd = ((i - mi - NPAT / 2) % NPAT + NPAT * 1.5) % NPAT - NPAT / 2;   // offset from the rear point
      if (Math.abs(dd) <= NPAT / 6) rear = Math.max(rear, db[i]);              // rear sector, +-60 degrees
    }
    return {
      db: db, peak: peak, peakIdx: mi, beamwidth: (width + wl + 1) * 360 / NPAT, fb: peak - rear
    };
  }
  function gainAt(an, theta) {
    var t = ((theta % TWO_PI) + TWO_PI) % TWO_PI / TWO_PI * NPAT;
    var i = Math.floor(t) % NPAT, f = t - Math.floor(t);
    return an.db[i] * (1 - f) + an.db[(i + 1) % NPAT] * f;
  }

  /* ------------------------------------------------------------------ *
   *  City, propagation and hunts
   * ------------------------------------------------------------------ */
  function buildHunt(i) {
    var rnd = mulberry32(i * 4421 + 17);
    var density = 0.4 + 0.03 * i, blds = [], hills = [], cx, cy, k;
    for (cx = 0; cx < WORLD; cx++) for (cy = 0; cy < WORLD; cy++) {
      if (rnd() < density) {
        var w = 0.45 + rnd() * 0.35, h = 0.45 + rnd() * 0.35;
        blds.push({ x0: cx + 0.1 + rnd() * (0.8 - w), y0: cy + 0.1 + rnd() * (0.8 - h), w: w, h: h });
      }
    }
    var nh = 1 + Math.floor(i / 4);
    for (k = 0; k < nh; k++) hills.push({ x: 1.5 + rnd() * 7, y: 1.5 + rnd() * 7, rx: 0.9 + rnd() * 0.9, ry: 0.8 + rnd() * 0.8 });
    var H = {
      idx: i, blds: blds, hills: hills, p0: 30 - 1.2 * i, tol: 1.0 - 0.055 * i, sigma: 0.6 + 0.12 * i, time: 150 - 4 * i
    };
    for (var tries = 0; tries < 200; tries++) {
      var fx = 1 + rnd() * 8, fy = 1 + rnd() * 8;
      if (!inBuilding(H, fx, fy) && Math.hypot(fx - 5, fy - 5) > 2) { H.fox = { x: fx, y: fy }; break; }
    }
    if (!H.fox) H.fox = { x: 2.5, y: 7.5 };
    return H;
  }
  function inBuilding(H, x, y) {
    for (var i = 0; i < H.blds.length; i++) {
      var b = H.blds[i];
      if (x >= b.x0 && x <= b.x0 + b.w && y >= b.y0 && y <= b.y0 + b.h) return i;
    }
    return false;
  }
  function pathLoss(H, a, b) {
    var seen = {}, blocks = 0, hillsHit = 0, last = -1, hs = {}, n = 80;
    for (var s = 0; s <= n; s++) {
      var x = a.x + (b.x - a.x) * s / n, y = a.y + (b.y - a.y) * s / n;
      var bi = inBuilding(H, x, y);
      if (bi !== false) { if (bi !== last && !seen[bi]) { seen[bi] = 1; blocks++; } last = bi; } else last = -1;
      for (var h = 0; h < H.hills.length; h++) {
        var hl = H.hills[h];
        if (!hs[h] && Math.pow((x - hl.x) / hl.rx, 2) + Math.pow((y - hl.y) / hl.ry, 2) <= 1) { hs[h] = 1; hillsHit++; }
      }
    }
    return { blocks: blocks, hills: hillsHit, db: 5 * blocks + 8 * hillsHit };
  }
  // Received level (dB) at a station that points its antenna along azimuth az (degrees, from north).
  function receivedLevel(H, an, st, azDeg) {
    var dx = H.fox.x - st.x, dy = H.fox.y - st.y, d = Math.max(0.15, Math.hypot(dx, dy));
    var brg = Math.atan2(dx, dy);                       // clockwise from north
    var off = brg - azDeg * DEG;
    var pl = pathLoss(H, st, H.fox);
    return H.p0 - 20 * Math.log10(d) - pl.db + gainAt(an, off) - 15;
  }
  // Least-squares crossing point of the logged bearing lines.
  function estimate(stations) {
    var a11 = 0, a12 = 0, a22 = 0, r1 = 0, r2 = 0, n = 0;
    for (var i = 0; i < stations.length; i++) {
      var s = stations[i];
      if (s.bearing === null) continue;
      var b = s.bearing * DEG, nx = Math.cos(b), ny = -Math.sin(b);
      a11 += nx * nx; a12 += nx * ny; a22 += ny * ny;
      var c = nx * s.x + ny * s.y; r1 += nx * c; r2 += ny * c; n++;
    }
    if (n < 2) return null;
    var det = a11 * a22 - a12 * a12;
    if (Math.abs(det) < 0.02) return null;
    return { x: (r1 * a22 - r2 * a12) / det, y: (a11 * r2 - a12 * r1) / det };
  }

  window.YagiFox = Object.freeze({
    elements: elements, analyze: analyze, gainAt: gainAt, buildHunt: buildHunt, pathLoss: pathLoss,
    receivedLevel: receivedLevel, estimate: estimate, N: N_HUNTS
  });

  /* ------------------------------------------------------------------ *
   *  DOM and state
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var cityCv = $('city'), cctx = cityCv.getContext('2d');
  var polCv = $('polar'), pctx = polCv.getContext('2d');
  var sl = { lr: $('refl'), ld: $('dirl'), sp: $('spac'), az: $('azi') };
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
    state: 'menu', idx: 0, H: null, score: 0, best: 0, batteries: BATTERIES,
    p: { lr: 1.05, ld: 0.95, spacing: 0.2, nd: 2 }, an: null, az: 0, stations: [], left: STATIONS, cur: -1,
    time: 0, wrong: 0, est: null, meter: -60, meterT: -60, chirpT: 0, ring: 0, level: -60, reveal: false, anKey: ''
  };
  var keys = {}, overlayAction = null, rafId = 0, last = 0, acc = 0, stopped = false;
  var audio = { ctx: null, muted: false };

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
  function refreshPattern() {
    var key = [S.p.lr, S.p.ld, S.p.spacing, S.p.nd].join('|');
    if (key !== S.anKey) { S.anKey = key; S.an = analyze(S.p); }
  }
  function initHunt(i) {
    S.idx = i; S.H = buildHunt(i);
    S.stations = []; S.left = STATIONS; S.cur = -1; S.time = 0; S.wrong = 0; S.est = null;
    S.meter = -60; S.meterT = -60; S.chirpT = 0; S.reveal = false;
    refreshPattern();
  }

  /* ------------------------------------------------------------------ *
   *  Audio
   * ------------------------------------------------------------------ */
  function ensureAudio() {
    if (audio.ctx || audio.muted) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { audio.ctx = new AC(); } catch (e) { audio.ctx = null; }
  }
  function chirp(frac) {
    if (!audio.ctx || audio.muted || audio.ctx.state === 'closed') return;
    if (audio.ctx.state === 'suspended') { audio.ctx.resume().catch(function () { /* blocked until a gesture */ }); return; }
    var t = audio.ctx.currentTime, o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
    var f = 500 + 900 * frac;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.1);
    var v = 0.02 + 0.12 * frac;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(audio.ctx.destination);
    o.start(t); o.stop(t + 0.14);
  }
  function setMuted(m) {
    audio.muted = m;
    $('sound-btn').setAttribute('aria-pressed', m ? 'true' : 'false');
    $('sound-btn').setAttribute('aria-label', m ? 'Unmute beacon audio' : 'Mute beacon audio');
    $('snd-wave').style.display = m ? 'none' : '';
    if (!m) ensureAudio();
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
  function briefHunt(i) {
    initHunt(i);
    S.state = 'brief';
    var H = S.H;
    showOverlay('Hunt ' + (i + 1) + ' of ' + N_HUNTS,
      'A fox is chirping somewhere in the city. Place stations, take bearings and declare its position.',
      'Buildings ' + H.blds.length + '   Hills ' + H.hills.length + '\nTolerance ' + H.tol.toFixed(2) + ' km   Time ' + H.time + ' s\nStations ' + STATIONS + '   Wrong guesses allowed ' + (MAX_WRONG - 1),
      'Begin hunt', function () { ensureAudio(); S.state = 'playing'; hideOverlay(); setStatus('Click open ground on the map to place your first station.', ''); });
    setStatus('Hunt ' + (i + 1) + ' briefing.', '');
  }
  function newRun() { S.score = 0; S.batteries = BATTERIES; briefHunt(0); }

  function failHunt(reason) {
    if (S.state !== 'playing') return;
    S.batteries--; S.reveal = true;
    if (S.batteries <= 0) {
      saveBest(); S.state = 'gameover';
      showOverlay('Out of batteries', reason + ' No batteries remain.', 'Final score ' + S.score + '\nBest ' + S.best, 'New run', newRun);
      setStatus(reason + ' Run over.', 'bad');
    } else {
      S.state = 'fail';
      showOverlay('Hunt failed', reason, 'Batteries left ' + S.batteries, 'Retry hunt', function () { briefHunt(S.idx); });
      setStatus(reason, 'bad');
    }
  }
  function winHunt(err) {
    var H = S.H, timeLeft = Math.max(0, H.time - S.time);
    var bS = S.left * 100, bA = Math.round((1 - err / H.tol) * 200), bT = Math.round(timeLeft * 2);
    S.score += 400 + bS + bA + bT; S.reveal = true;
    saveBest();
    var stats = 'Error ' + err.toFixed(2) + ' km (tolerance ' + H.tol.toFixed(2) + ')\nUnused stations +' + bS + '\nAccuracy +' + bA + '\nTime +' + bT + '\nScore ' + S.score;
    if (S.idx >= N_HUNTS - 1) {
      S.state = 'win';
      showOverlay('Every fox found', 'All twelve hunts are done. The band is quiet again.', stats + '\nBest ' + S.best, 'Hunt again', newRun);
      setStatus('Run complete.', 'good');
    } else {
      S.state = 'legdone';
      showOverlay('Fox found', 'Hunt ' + (S.idx + 1) + ' complete.', stats, 'Next hunt', function () { briefHunt(S.idx + 1); });
      setStatus('Fox found.', 'good');
    }
  }
  function pauseGame() {
    if (S.state !== 'playing') return;
    S.state = 'paused';
    showOverlay('Paused', 'The receiver is idle. The clock is stopped.', '', 'Resume', resumeGame);
  }
  function resumeGame() { if (S.state === 'paused') { S.state = 'playing'; hideOverlay(); } }

  /* ------------------------------------------------------------------ *
   *  Actions
   * ------------------------------------------------------------------ */
  function placeStation(x, y) {
    if (S.state !== 'playing') return;
    if (x < 0 || y < 0 || x > WORLD || y > WORLD) return;
    if (inBuilding(S.H, x, y) !== false) { setStatus('That spot is inside a building. Pick open ground.', 'warn'); return; }
    if (S.left <= 0) { setStatus('No stations left. Log bearings or declare.', 'warn'); return; }
    S.stations.push({ x: x, y: y, bearing: null });
    S.cur = S.stations.length - 1; S.left--;
    S.meter = S.meterT = -60;
    setStatus('Station ' + (S.cur + 1) + ' placed. Rotate the antenna to the strongest signal, then log the bearing.', '');
  }
  function logBearing() {
    if (S.state !== 'playing') return;
    if (S.cur < 0) { setStatus('Place a station first.', 'warn'); return; }
    S.stations[S.cur].bearing = S.az;
    S.est = estimate(S.stations);
    var n = 0; for (var i = 0; i < S.stations.length; i++) if (S.stations[i].bearing !== null) n++;
    setStatus('Bearing ' + Math.round(S.az) + ' degrees logged at station ' + (S.cur + 1) + '. ' + (n < 2 ? 'Move to another station for a second bearing.' : 'Declare when the crossing looks right.'), 'good');
  }
  function declare() {
    if (S.state !== 'playing') return;
    if (!S.est) { setStatus('Log bearings from at least two stations first.', 'warn'); return; }
    var err = Math.hypot(S.est.x - S.H.fox.x, S.est.y - S.H.fox.y);
    if (err <= S.H.tol) { winHunt(err); return; }
    S.wrong++;
    S.score = Math.max(0, S.score - 50);
    if (S.wrong >= MAX_WRONG) { failHunt('Two wrong guesses. The fox moved on.'); return; }
    setStatus('Not there. The real fox is more than ' + S.H.tol.toFixed(2) + ' km from that point. Take another bearing.', 'bad');
  }

  /* ------------------------------------------------------------------ *
   *  Simulation
   * ------------------------------------------------------------------ */
  function step(dt) {
    S.time += dt;
    var rate = (keys.shift ? 12 : 60) * dt;
    if (keys.left) S.az -= rate;
    if (keys.right) S.az += rate;
    S.az = ((S.az % 360) + 360) % 360;
    refreshPattern();

    if (S.cur >= 0) {
      var st = S.stations[S.cur];
      var lvl = receivedLevel(S.H, S.an, st, S.az);
      S.level = lvl;
      S.chirpT -= dt;
      var frac = clamp((lvl + 60) / 80, 0, 1);
      if (S.chirpT <= 0) {
        S.meterT = lvl + (Math.random() + Math.random() + Math.random() - 1.5) * 2 * S.H.sigma;
        chirp(frac);
        S.ring = 0.6;
        S.chirpT = 1.1 - 0.9 * frac;
      }
      S.meter += (S.meterT - S.meter) * (1 - Math.exp(-dt / 0.15));
    } else { S.meter = -60; S.level = -60; }
    if (S.ring > 0) S.ring -= dt;
    if (S.time > S.H.time) failHunt('Time ran out before you declared the fox.');
  }

  /* ------------------------------------------------------------------ *
   *  Rendering
   * ------------------------------------------------------------------ */
  function mp(x, y) { return [x * PXK, SZ - y * PXK]; }

  function drawCity() {
    var c = cctx, H = S.H, i;
    c.fillStyle = '#0a2018'; c.fillRect(0, 0, SZ, SZ);
    c.strokeStyle = 'rgba(52, 211, 153, 0.12)'; c.lineWidth = 1;
    for (i = 1; i < WORLD; i++) {
      c.beginPath(); c.moveTo(i * PXK, 0); c.lineTo(i * PXK, SZ); c.moveTo(0, i * PXK); c.lineTo(SZ, i * PXK); c.stroke();
    }
    for (i = 0; i < H.hills.length; i++) {
      var h = H.hills[i], p = mp(h.x, h.y);
      c.fillStyle = 'rgba(180, 120, 60, 0.35)'; c.strokeStyle = 'rgba(217, 160, 90, 0.7)';
      c.beginPath(); c.ellipse(p[0], p[1], h.rx * PXK, h.ry * PXK, 0, 0, TWO_PI); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(p[0], p[1], h.rx * PXK * 0.6, h.ry * PXK * 0.6, 0, 0, TWO_PI); c.stroke();
    }
    c.fillStyle = '#41525a'; c.strokeStyle = '#6b8591'; c.lineWidth = 1;
    for (i = 0; i < H.blds.length; i++) {
      var b = H.blds[i], q = mp(b.x0, b.y0 + b.h);
      c.fillRect(q[0], q[1], b.w * PXK, b.h * PXK); c.strokeRect(q[0], q[1], b.w * PXK, b.h * PXK);
    }
    c.fillStyle = 'rgba(234, 255, 246, 0.6)'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillText('N', 8, 14); c.fillText('1 km grid', 8, SZ - 8);

    // Beam wedge at the current station
    if (S.cur >= 0 && S.an) {
      var s0 = S.stations[S.cur], sp = mp(s0.x, s0.y), half = Math.max(3, S.an.beamwidth / 2) * DEG, a0 = S.az * DEG - Math.PI / 2;
      c.fillStyle = 'rgba(253, 224, 71, 0.18)';
      c.beginPath(); c.moveTo(sp[0], sp[1]); c.arc(sp[0], sp[1], 900, a0 - half, a0 + half); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(253, 224, 71, 0.8)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(sp[0], sp[1]); c.lineTo(sp[0] + Math.sin(S.az * DEG) * 900, sp[1] - Math.cos(S.az * DEG) * 900); c.stroke();
    }
    // Logged bearings
    for (i = 0; i < S.stations.length; i++) {
      var s = S.stations[i], pp = mp(s.x, s.y);
      if (s.bearing !== null) {
        c.strokeStyle = '#34d399'; c.lineWidth = 2; c.setLineDash([8, 5]);
        c.beginPath(); c.moveTo(pp[0], pp[1]); c.lineTo(pp[0] + Math.sin(s.bearing * DEG) * 1000, pp[1] - Math.cos(s.bearing * DEG) * 1000); c.stroke(); c.setLineDash([]);
      }
    }
    for (i = 0; i < S.stations.length; i++) {
      var t = S.stations[i], tp = mp(t.x, t.y);
      c.fillStyle = i === S.cur ? '#fde047' : '#34d399';
      c.beginPath(); c.arc(tp[0], tp[1], 9, 0, TWO_PI); c.fill();
      c.fillStyle = '#04150f'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), tp[0], tp[1] + 4);
      if (i === S.cur && S.ring > 0 && !reduceMotion) {
        c.strokeStyle = 'rgba(253, 224, 71, ' + S.ring.toFixed(2) + ')'; c.lineWidth = 2;
        c.beginPath(); c.arc(tp[0], tp[1], 9 + (0.6 - S.ring) * 60, 0, TWO_PI); c.stroke();
      }
    }
    if (S.est) {
      var e = mp(S.est.x, S.est.y);
      c.strokeStyle = '#fde047'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(e[0] - 9, e[1] - 9); c.lineTo(e[0] + 9, e[1] + 9); c.moveTo(e[0] + 9, e[1] - 9); c.lineTo(e[0] - 9, e[1] + 9); c.stroke();
      c.beginPath(); c.arc(e[0], e[1], H.tol * PXK, 0, TWO_PI); c.setLineDash([4, 4]); c.stroke(); c.setLineDash([]);
    }
    if (S.reveal) {
      var f = mp(H.fox.x, H.fox.y);
      c.fillStyle = '#f87171'; c.beginPath(); c.moveTo(f[0], f[1] - 12); c.lineTo(f[0] + 10, f[1] + 8); c.lineTo(f[0] - 10, f[1] + 8); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'left'; c.fillText('fox', f[0] + 12, f[1]);
    }
    if (S.state === 'playing' && S.cur < 0) {
      c.fillStyle = 'rgba(2, 10, 7, 0.7)'; c.fillRect(0, SZ / 2 - 20, SZ, 40);
      c.fillStyle = '#eafff6'; c.font = '15px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('Click open ground to place a station', SZ / 2, SZ / 2 + 5);
    }
  }

  function drawPolar() {
    var c = pctx, an = S.an, CX = 280, CY = 285, R = 225, i;
    c.fillStyle = '#06150f'; c.fillRect(0, 0, SZ, SZ);
    function rad(g) { return R * clamp((g + 30) / 45, 0, 1); }
    c.strokeStyle = 'rgba(52, 211, 153, 0.25)'; c.lineWidth = 1; c.font = '10px system-ui, sans-serif'; c.fillStyle = 'rgba(234, 255, 246, 0.55)'; c.textAlign = 'left';
    var rings = [-20, -10, 0, 10];
    for (i = 0; i < rings.length; i++) { c.beginPath(); c.arc(CX, CY, rad(rings[i]), 0, TWO_PI); c.stroke(); c.fillText(rings[i] + ' dB', CX + 4, CY - rad(rings[i]) + 11); }
    for (i = 0; i < 12; i++) {
      var a = i * 30 * DEG; c.beginPath(); c.moveTo(CX, CY); c.lineTo(CX + Math.sin(a) * R, CY - Math.cos(a) * R); c.stroke();
    }
    c.fillStyle = '#eafff6'; c.font = 'bold 13px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('N', CX, CY - R - 8); c.fillText('S', CX, CY + R + 18); c.fillText('E', CX + R + 12, CY + 4); c.fillText('W', CX - R - 14, CY + 4);

    // Pattern filled
    c.beginPath();
    for (i = 0; i <= NPAT; i += 2) {
      var th = i / NPAT * TWO_PI, phi = S.az * DEG + th, g = an.db[i % NPAT], r = rad(g);
      var x = CX + Math.sin(phi) * r, y = CY - Math.cos(phi) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = 'rgba(52, 211, 153, 0.28)'; c.fill();
    c.strokeStyle = '#34d399'; c.lineWidth = 2.5; c.stroke();
    // Boom line
    c.strokeStyle = '#fde047'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(CX - Math.sin(S.az * DEG) * 30, CY + Math.cos(S.az * DEG) * 30); c.lineTo(CX + Math.sin(S.az * DEG) * R, CY - Math.cos(S.az * DEG) * R); c.stroke();
    // Element ticks on the boom
    var el = elements(S.p);
    for (i = 0; i < el.length; i++) {
      var d = el[i].x * 140, bx = CX + Math.sin(S.az * DEG) * d, by = CY - Math.cos(S.az * DEG) * d;
      c.strokeStyle = i === 0 ? '#ffffff' : (el[i].x < 0 ? '#f87171' : '#60a5fa'); c.lineWidth = 3;
      var len = 18 * (i === 0 ? 1 : (el[i].x < 0 ? S.p.lr : S.p.ld));
      c.beginPath(); c.moveTo(bx - Math.cos(S.az * DEG) * len, by - Math.sin(S.az * DEG) * len); c.lineTo(bx + Math.cos(S.az * DEG) * len, by + Math.sin(S.az * DEG) * len); c.stroke();
    }
    c.fillStyle = '#eafff6'; c.font = '13px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillText('Azimuth ' + Math.round(S.az) + ' deg', 12, 22);
    c.fillStyle = 'rgba(234, 255, 246, 0.7)'; c.font = '11px system-ui, sans-serif';
    c.fillText('Pattern, dB relative to isotropic (azimuth plane)', 12, 40);
    c.textAlign = 'right';
    c.fillStyle = '#f87171'; c.fillText('reflector', SZ - 12, 22); c.fillStyle = '#ffffff'; c.fillText('driven', SZ - 12, 38); c.fillStyle = '#60a5fa'; c.fillText('directors', SZ - 12, 54);
  }

  function sLabel(m) {
    if (m < -54) return 'S0';
    if (m <= 0) return 'S' + Math.max(0.5, 9 + m / 6).toFixed(1);
    return 'S9+' + Math.round(m);
  }
  function updateHud() {
    var H = S.H, an = S.an;
    setText('hud-leg', (S.idx + 1) + '/' + N_HUNTS);
    setText('hud-score', String(S.score));
    setText('hud-best', String(Math.max(S.best, S.score)));
    setText('hud-lives', String(S.batteries));
    setText('hud-time', String(Math.max(0, Math.ceil(H.time - S.time))));
    setText('refl-read', S.p.lr.toFixed(3));
    setText('dirl-read', S.p.ld.toFixed(3));
    setText('spac-read', S.p.spacing.toFixed(3) + ' wl');
    setText('azi-read', Math.round(S.az) + ' deg');
    setText('dir-n-read', String(S.p.nd));
    if (parseFloat(sl.az.value) !== Math.round(S.az * 2) / 2) sl.az.value = S.az;
    setText('s-read', sLabel(S.meter));
    setStyle('s-fill', 'width', clamp((S.meter + 60) / 80, 0, 1) * 100 + '%');
    setText('gain-read', an.peak.toFixed(1) + ' dB');
    setStyle('gain-fill', 'width', clamp(an.peak / 14, 0, 1) * 100 + '%');
    setText('fb-read', an.fb.toFixed(1) + ' dB');
    setStyle('fb-fill', 'width', clamp(an.fb / 30, 0, 1) * 100 + '%');
    setText('bw-read', Math.round(an.beamwidth) + ' deg');
    setStyle('bw-fill', 'width', clamp((180 - an.beamwidth) / 180, 0, 1) * 100 + '%');
    setText('stn-read', String(S.left));
    setStyle('stn-fill', 'width', S.left / STATIONS * 100 + '%');
    var n = 0; for (var i = 0; i < S.stations.length; i++) if (S.stations[i].bearing !== null) n++;
    setText('brg-read', String(n));
    setStyle('brg-fill', 'width', n / STATIONS * 100 + '%');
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
    } else acc = 0;
    drawCity(); drawPolar(); updateHud();
  }

  /* ------------------------------------------------------------------ *
   *  Input
   * ------------------------------------------------------------------ */
  function openHelp() { if (S.state === 'playing') pauseGame(); $('help-modal').classList.remove('hidden'); $('help-done').focus({ preventScroll: true }); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (S.state === 'paused') resumeGame(); }

  window.addEventListener('keydown', function (e) {
    var helpOpen = !$('help-modal').classList.contains('hidden');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (helpOpen) { if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); closeHelp(); } return; }
    if (e.key === 'Shift') { keys.shift = true; return; }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); return; }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); return; }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (S.state === 'playing') logBearing(); else if (overlayAction) overlayAction();
      return;
    }
    if (e.key === 'Enter') {
      if (S.state === 'playing') e.preventDefault();
      if (S.state === 'playing') { if (!e.repeat && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) declare(); }
      else if (overlayAction && document.activeElement && document.activeElement.tagName !== 'BUTTON') overlayAction();
      return;
    }
    if (e.key === 'm' || e.key === 'M') { setMuted(!audio.muted); return; }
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

  function pointer(cv, e) {
    var r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * SZ, (e.clientY - r.top) / r.height * SZ];
  }
  cityCv.addEventListener('pointerdown', function (e) {
    var p = pointer(cityCv, e);
    placeStation(p[0] / PXK, (SZ - p[1]) / PXK);
  });
  var dragging = false;
  function aim(e) {
    var p = pointer(polCv, e), dx = p[0] - 280, dy = p[1] - 285;
    if (dx * dx + dy * dy < 16) return;
    S.az = ((Math.atan2(dx, -dy) / DEG) + 360) % 360;
  }
  polCv.addEventListener('pointerdown', function (e) { dragging = true; try { polCv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } aim(e); });
  polCv.addEventListener('pointermove', function (e) { if (dragging) aim(e); });
  polCv.addEventListener('pointerup', function () { dragging = false; });
  polCv.addEventListener('pointercancel', function () { dragging = false; });

  sl.lr.addEventListener('input', function () { S.p.lr = parseFloat(sl.lr.value); refreshPattern(); });
  sl.ld.addEventListener('input', function () { S.p.ld = parseFloat(sl.ld.value); refreshPattern(); });
  sl.sp.addEventListener('input', function () { S.p.spacing = parseFloat(sl.sp.value); refreshPattern(); });
  sl.az.addEventListener('input', function () { S.az = parseFloat(sl.az.value); });
  Object.keys(sl).forEach(function (k) { sl[k].addEventListener('keydown', function (e) { if (e.key.indexOf('Arrow') === 0 && k !== 'az') e.preventDefault(); }); });
  $('dir-minus').addEventListener('click', function () { S.p.nd = Math.max(1, S.p.nd - 1); refreshPattern(); });
  $('dir-plus').addEventListener('click', function () { S.p.nd = Math.min(4, S.p.nd + 1); refreshPattern(); });
  $('log-btn').addEventListener('click', logBearing);
  $('declare-btn').addEventListener('click', declare);
  $('sound-btn').addEventListener('click', function () { setMuted(!audio.muted); });
  $('ov-primary').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-help').addEventListener('click', openHelp);
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-done').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', function () { if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame(); });
  $('restart-btn').addEventListener('click', newRun);

  function boot() {
    loadBest();
    initHunt(0);
    S.state = 'menu';
    showOverlay('Yagi Antenna',
      'Tune a Yagi-Uda antenna, sweep it around the compass, listen to the beacon chirps and triangulate a hidden transmitter across the city.',
      'Press H any time for the full rules.', 'Start hunting', function () { newRun(); });
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  var sdk = window.ArcadeVerse;
  if (sdk) {
    if (sdk.onPause) sdk.onPause(function () { pauseGame(); });
    if (sdk.onTeardown) {
      sdk.onTeardown(function () {
        stopped = true; cancelAnimationFrame(rafId);
        if (audio.ctx && audio.ctx.state !== 'closed') audio.ctx.close().catch(function () { /* ignore */ });
      });
    }
  }
  boot();
})();
