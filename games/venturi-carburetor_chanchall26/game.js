(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Constants and flight table
   * ------------------------------------------------------------------ */
  var CW = 960, CH = 540;
  var STEP = 0.1;                  // nm between terrain samples
  var VIEW_NM = 14;                // nm across the screen
  var PXN = CW / VIEW_NM;
  var PLANE_X = CW * 0.28;
  var ALT_SPAN = 12000;            // ft across the screen height
  var PY = CH / ALT_SPAN;
  var PHI_K = 1.493;               // sets best power (F/A 1.12) at needle 0.78, sea level, full throttle
  var PHI_BEST = 1.12;
  var CHT_RED = 400;
  var LIVES = 3;
  var BEST_KEY = 'venturi_carb_best_v1';

  var NAMES = ['Meadow Gap', 'Pine Saddle', 'Cutbank Pass', 'Lost Creek Notch', 'Eagle Col', 'Ptarmigan Pass',
    'Hanging Valley', 'Windward Col', 'Granite Gate', 'Cirque Divide', 'Storm King Pass', 'Roof of the Range'];

  /* ------------------------------------------------------------------ *
   *  Pure engine and atmosphere model (exported for the harness)
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  function sigmaAt(alt) { return Math.exp(-alt / 28000); }
  function oatAt(alt) { return 22 - 3 * alt / 1000; }

  // Fuel-air ratio relative to the chemically correct mixture. Fuel is metered by the
  // jet needle (needle position and throttle), air by throttle opening and air density.
  function fuelAir(needle, thr, thrEff, sigma) {
    return PHI_K * needle * (0.45 + 0.55 * thr) / (thrEff * sigma + 0.04);
  }
  function mixEfficiency(phi) {
    if (phi < 0.5 || phi > 2.4) return 0;
    var e = phi < PHI_BEST ? 1 - 3.2 * Math.pow(PHI_BEST - phi, 2) : 1 - 1.6 * Math.pow(phi - PHI_BEST, 2);
    return clamp(e, 0, 1);
  }
  function airPower(thrEff, sigma) { return thrEff * Math.pow(sigma, 0.9); }
  function egtPeak(air) { return 1250 + 420 * air; }
  function egtFor(phi, air) {
    var pk = egtPeak(air);
    return phi >= 1 ? pk - 600 * (phi - 1) - 800 * Math.pow(phi - 1, 2) : pk - 4500 * Math.pow(1 - phi, 2);
  }
  function iceRisk(oat) { return clamp(1 - Math.abs(oat - 4) / 16, 0, 1); }
  function humidityAt(leg, alt) {
    return leg.hum * smooth(leg.moistLo - 400, leg.moistLo, alt) * (1 - smooth(leg.moistHi, leg.moistHi + 500, alt));
  }
  function iceRate(hum, oat, thr, heat) {
    return heat ? 0 : 0.045 * hum * iceRisk(oat) * (0.3 + 0.7 * (1 - thr));
  }

  function buildFlight(idx) {
    var len = 30 + 3.5 * idx;
    var A = 1500 + 400 * idx;
    var Hr = 2500 + 450 * idx;
    var n = Math.round(len / STEP) + 1, h = new Float32Array(n);
    var peaks = [
      { c: 0.30 * len, s: 0.07 * len, h: 0.55 * Hr },
      { c: 0.60 * len, s: 0.12 * len, h: Hr },
      { c: 0.84 * len, s: 0.08 * len, h: 0.6 * Hr }
    ];
    var ph = idx * 1.7 + 0.4;
    for (var k = 0; k < n; k++) {
      var x = k * STEP, z = A + 90 * Math.sin(x * 0.9 + ph) + 50 * Math.sin(x * 2.3 + ph * 2);
      for (var j = 0; j < peaks.length; j++) z += peaks[j].h * Math.exp(-0.5 * Math.pow((x - peaks[j].c) / peaks[j].s, 2));
      h[k] = z;
    }
    return {
      idx: idx, name: NAMES[idx], len: len, A: A, Hr: Hr, h: h, n: n,
      hum: Math.min(0.95, 0.2 + 0.07 * idx), moistLo: A + 200, moistHi: A + 0.55 * Hr + 500,
      tank: (len / 0.5) * 0.55 * 1.5, startAlt: A + 700
    };
  }
  function terrainAt(f, x) {
    var t = clamp(x / STEP, 0, f.n - 1), i = Math.floor(t);
    if (i >= f.n - 1) return f.h[f.n - 1];
    return f.h[i] * (1 - (t - i)) + f.h[i + 1] * (t - i);
  }

  window.VenturiCarb = Object.freeze({
    sigmaAt: sigmaAt, oatAt: oatAt, fuelAir: fuelAir, mixEfficiency: mixEfficiency, airPower: airPower,
    egtFor: egtFor, egtPeak: egtPeak, iceRate: iceRate, iceRisk: iceRisk, buildFlight: buildFlight, terrainAt: terrainAt
  });

  /* ------------------------------------------------------------------ *
   *  DOM and state
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var cv = $('sky'), ctx = cv.getContext('2d');
  var mapCv = $('map'), mctx = mapCv.getContext('2d');
  var thrSl = $('thr-slider'), mixSl = $('mix-slider'), pitSl = $('pit-slider');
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
    state: 'menu', idx: 0, f: null, score: 0, best: 0, lives: LIVES,
    x: 0, alt: 0, vs: 0, thr: 0.75, mix: 0.8, pit: 0, heat: false,
    ice: 0, egt: 1500, cht: 250, dmg: 0, fuel: 0, pw: 0, phi: 1, air: 0, sigma: 1, oat: 15, hum: 0,
    minAgl: 99999, tuned: 0, warn: '', spin: 0
  };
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

  function initFlight(idx) {
    var f = buildFlight(idx);
    S.idx = idx; S.f = f;
    S.x = 0; S.alt = f.startAlt; S.vs = 0;
    S.thr = 0.75; S.mix = 0.8; S.pit = 0.1; S.heat = false;
    S.ice = 0; S.egt = 1500; S.cht = 250; S.dmg = 0; S.fuel = f.tank;
    S.minAgl = 99999; S.tuned = 0; S.warn = '';
    syncSliders();
    engine(0.0001);
    S.egt = egtFor(S.phi, S.air);
  }
  function syncSliders() { thrSl.value = S.thr; mixSl.value = S.mix; pitSl.value = S.pit; }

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
  function briefFlight(idx) {
    initFlight(idx);
    S.state = 'brief';
    var f = S.f;
    showOverlay('Flight ' + (idx + 1) + ' of 12: ' + f.name,
      'Climb over the ridge and cross the pass. Keep the mixture right for the thin air and watch for ice in the cloud.',
      'Length ' + f.len.toFixed(0) + ' nm   Ridge ' + Math.round(f.A + f.Hr) + ' ft\nMoist layer ' + Math.round(f.moistLo) + ' to ' + Math.round(f.moistHi) +
      ' ft   Humidity ' + Math.round(f.hum * 100) + '%',
      'Take off', function () { S.state = 'playing'; hideOverlay(); setStatus('Airborne. Climb, and lean the mixture as the air thins.', ''); });
    setStatus('Flight ' + (idx + 1) + ' briefing.', '');
  }
  function newRun() { S.score = 0; S.lives = LIVES; briefFlight(0); }

  function failFlight(reason) {
    if (S.state !== 'playing') return;
    S.lives--;
    if (S.lives <= 0) {
      saveBest(); S.state = 'gameover';
      showOverlay('Airframes exhausted', reason + ' No airframes remain.', 'Final score ' + S.score + '\nBest ' + S.best, 'New run', newRun);
      setStatus(reason + ' Run over.', 'bad');
    } else {
      S.state = 'fail';
      showOverlay('Flight lost', reason, 'Airframes left ' + S.lives, 'Retry flight', function () { briefFlight(S.idx); });
      setStatus(reason, 'bad');
    }
  }
  function completeFlight() {
    var f = S.f;
    var bF = Math.round(S.fuel / f.tank * 300), bH = Math.round((100 - S.dmg) * 3), bC = Math.round(clamp(S.minAgl, 0, 1000) / 2);
    S.score = Math.round(S.score) + bF + bH + bC;
    saveBest();
    var stats = 'Fuel left ' + Math.round(S.fuel / f.tank * 100) + '% (+' + bF + ')\nEngine health ' + Math.round(100 - S.dmg) + '% (+' + bH + ')\nClosest terrain ' +
      Math.round(S.minAgl) + ' ft (+' + bC + ')\nScore ' + S.score;
    if (S.idx >= 11) {
      S.state = 'win';
      showOverlay('All twelve passes flown', 'The bush route is open. Every ridge cleared with the engine still running.', stats + '\nBest ' + S.best, 'Fly again', newRun);
      setStatus('Route complete.', 'good');
    } else {
      S.state = 'legdone';
      showOverlay('Flight ' + (S.idx + 1) + ' complete', f.name + ' is behind you.', stats, 'Next flight', function () { briefFlight(S.idx + 1); });
      setStatus('Pass cleared.', 'good');
    }
  }
  function pauseGame() {
    if (S.state !== 'playing') return;
    S.state = 'paused';
    showOverlay('Paused', 'The aircraft holds attitude and the engine is frozen.', '', 'Resume', resumeGame);
  }
  function resumeGame() { if (S.state === 'paused') { S.state = 'playing'; hideOverlay(); } }

  /* ------------------------------------------------------------------ *
   *  Simulation
   * ------------------------------------------------------------------ */
  function engine(dt) {
    var f = S.f;
    S.sigma = sigmaAt(S.alt) * (S.heat ? 0.88 : 1);
    S.oat = oatAt(S.alt);
    S.hum = humidityAt(f, S.alt);
    var thrEff = S.thr * (1 - 0.75 * S.ice);
    S.phi = fuelAir(S.mix, S.thr, Math.max(thrEff, 0.02), S.sigma);
    S.air = airPower(thrEff, S.sigma);
    S.pw = S.air * mixEfficiency(S.phi);
  }

  function step(dt) {
    var f = S.f;
    var rate = 0.35 * dt;
    if (keys.thrUp) S.thr += rate; if (keys.thrDown) S.thr -= rate;
    if (keys.richer) S.mix += rate * 0.7; if (keys.leaner) S.mix -= rate * 0.7;
    if (keys.climb) S.pit += rate * 1.2; if (keys.dive) S.pit -= rate * 1.2;
    S.thr = clamp(S.thr, 0, 1); S.mix = clamp(S.mix, 0, 1); S.pit = clamp(S.pit, -1, 1);

    // Ice
    if (S.heat) S.ice -= 0.15 * dt; else S.ice += iceRate(S.hum, S.oat, S.thr, false) * dt;
    S.ice = clamp(S.ice, 0, 1);

    engine(dt);

    // Temperatures
    var egtT = egtFor(S.phi, S.air);
    if (S.phi < 0.5 || S.phi > 2.4) egtT = 700;
    S.egt += (egtT - S.egt) * (1 - Math.exp(-dt / 1.5));
    var chtT = 190 + 150 * S.pw + 260 * Math.max(0, 1.1 - S.phi) * S.pw - 110 * Math.max(0, S.phi - 1.1);
    S.cht += (clamp(chtT, 150, 520) - S.cht) * (1 - Math.exp(-dt / 6));
    if (S.cht > CHT_RED) S.dmg += (S.cht - CHT_RED) * 0.05 * dt;
    if (S.phi < 0.88 && S.pw > 0.4 && S.phi >= 0.5) S.dmg += (0.88 - S.phi) * 12 * S.pw * dt;
    S.dmg = clamp(S.dmg, 0, 100);

    // Fuel
    S.fuel -= S.mix * (0.45 + 0.55 * S.thr) * dt;

    // Flight
    var climbMax = 190 * (S.pw - 0.28) / 0.72;
    var cmd = S.pit > 0 ? S.pit * 180 : S.pit * 150;
    var target = cmd > 0 ? Math.min(cmd, climbMax) : cmd;
    if (S.pw < 0.28) target = Math.min(target, -(0.28 - S.pw) * 120);
    S.vs += (target - S.vs) * (1 - Math.exp(-dt / 1.0));
    S.alt += S.vs * dt;
    S.x += (0.42 + 0.18 * S.pw) * dt;
    S.spin += dt * 40;

    var gnd = terrainAt(f, S.x), agl = S.alt - gnd;
    if (agl < S.minAgl) S.minAgl = agl;

    // Scoring while the engine is in the best-power band
    var below = egtPeak(S.air) - S.egt;
    var tuned = S.phi >= 1.02 && S.phi <= 1.17 && S.cht < 385 && S.pw > 0.45;
    S.score += tuned ? 10 * dt : 2 * dt;
    S.tuned = tuned ? 1 : 0;
    S.below = below;

    // Warnings
    var wk = '';
    if (agl < 300) wk = 'terrain';
    else if (S.cht > 385) wk = 'cht';
    else if (S.phi < 0.88 && S.pw > 0.4) wk = 'det';
    else if (S.ice > 0.35) wk = 'ice';
    else if (S.fuel < f.tank * 0.15) wk = 'fuel';
    else if (S.phi > 1.45) wk = 'rich';
    if (wk !== S.warn) {
      S.warn = wk;
      var msg = { terrain: ['Terrain close. Add power and climb.', 'warn'], cht: ['Head temperature high. Enrich the mixture or ease the throttle.', 'warn'],
        det: ['Lean at high power: detonation. Enrich now.', 'bad'], ice: ['Carburetor ice. Power is falling. Use carb heat.', 'warn'],
        fuel: ['Fuel low. Lean the mixture.', 'warn'], rich: ['Far too rich for this altitude. Lean the needle.', 'warn'] }[wk];
      if (msg) setStatus(msg[0], msg[1]);
    }

    if (agl <= 20) { failFlight('You hit the terrain.'); return; }
    if (S.dmg >= 100) { failFlight('The engine seized from heat damage.'); return; }
    if (S.fuel <= 0) { failFlight('The tank ran dry.'); return; }
    if (S.x >= f.len) completeFlight();
  }

  /* ------------------------------------------------------------------ *
   *  Rendering
   * ------------------------------------------------------------------ */
  function yOf(alt) { return CH * 0.5 - (alt - S.alt) * PY; }

  function draw() {
    var c = ctx, f = S.f, px, i;
    if (!f) return;
    var sky = c.createLinearGradient(0, 0, 0, CH);
    sky.addColorStop(0, '#1e3a8a'); sky.addColorStop(1, '#7dd3fc');
    c.fillStyle = sky; c.fillRect(0, 0, CW, CH);

    // Moist layer
    var yTop = yOf(f.moistHi), yBot = yOf(f.moistLo);
    var cl = c.createLinearGradient(0, yTop, 0, yBot);
    cl.addColorStop(0, 'rgba(255,255,255,0)'); cl.addColorStop(0.2, 'rgba(255,255,255,' + (0.18 + f.hum * 0.35).toFixed(2) + ')');
    cl.addColorStop(0.8, 'rgba(255,255,255,' + (0.18 + f.hum * 0.35).toFixed(2) + ')'); cl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = cl; c.fillRect(0, yTop, CW, yBot - yTop);
    c.fillStyle = 'rgba(255,255,255,0.25)';
    for (i = 0; i < 14; i++) {
      var cx = ((i * 173 + 40 - S.x * PXN * 0.6) % (CW + 200) + CW + 200) % (CW + 200) - 100;
      var cy = yTop + (yBot - yTop) * (0.25 + ((i * 37) % 50) / 80);
      c.beginPath(); c.ellipse(cx, cy, 60 + (i % 4) * 18, 14 + (i % 3) * 5, 0, 0, 6.283); c.fill();
    }
    c.fillStyle = 'rgba(15, 23, 42, 0.6)'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillText('moist layer', 8, yTop + 14 > 12 ? Math.max(14, yTop + 14) : 14);

    // Altitude guides
    c.textAlign = 'right'; c.font = '11px system-ui, sans-serif';
    for (var a = Math.ceil((S.alt - 6000) / 2000) * 2000; a < S.alt + 6000; a += 2000) {
      var gy = yOf(a);
      c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, gy); c.lineTo(CW, gy); c.stroke();
      c.fillStyle = 'rgba(15, 23, 42, 0.75)'; c.fillText(a + ' ft', CW - 6, gy - 3);
    }

    // Terrain
    var path = new Path2D();
    path.moveTo(0, CH + 10);
    for (px = 0; px <= CW; px += 3) path.lineTo(px, yOf(terrainAt(f, S.x + (px - PLANE_X) / PXN)));
    path.lineTo(CW, CH + 10); path.closePath();
    var rock = c.createLinearGradient(0, 0, 0, CH);
    rock.addColorStop(0, '#8b7d6b'); rock.addColorStop(1, '#2b2118');
    c.fillStyle = rock; c.fill(path);
    c.save(); c.beginPath(); c.rect(0, 0, CW, yOf(f.A + f.Hr * 0.7)); c.clip();
    c.fillStyle = 'rgba(248,250,252,0.92)'; c.fill(path); c.restore();
    c.strokeStyle = '#3f3225'; c.lineWidth = 2; c.stroke(path);

    // Far end marker
    var ex = PLANE_X + (f.len - S.x) * PXN;
    if (ex < CW + 20) {
      var ey = yOf(terrainAt(f, f.len));
      c.fillStyle = '#fff'; c.fillRect(ex - 1.5, ey - 30, 3, 30);
      c.fillStyle = '#fb923c'; c.fillRect(ex - 1.5, ey - 30, 16, 9);
    }

    // Aircraft
    var slopePx = (S.vs * PY) / ((0.42 + 0.18 * S.pw) * PXN);
    var ang = -clamp(Math.atan(slopePx), -0.5, 0.5);
    c.save(); c.translate(PLANE_X, CH * 0.5); c.rotate(ang);
    c.fillStyle = '#f8fafc'; c.beginPath(); c.ellipse(0, 0, 38, 9, 0, 0, 6.283); c.fill();
    c.fillStyle = '#dc2626'; c.fillRect(-12, -2, 30, 4);
    c.fillStyle = '#e2e8f0'; c.beginPath(); c.moveTo(-34, -2); c.lineTo(-44, -20); c.lineTo(-26, -2); c.closePath(); c.fill();
    c.fillRect(-42, 0, 14, 3);
    c.fillStyle = '#cbd5e1'; c.beginPath(); c.moveTo(-6, 6); c.lineTo(14, 6); c.lineTo(2, 20); c.lineTo(-8, 20); c.closePath(); c.fill();
    c.fillStyle = '#38bdf8'; c.beginPath(); c.ellipse(10, -4, 9, 4, 0, 0, 6.283); c.fill();
    c.fillStyle = 'rgba(30, 41, 59, 0.55)';
    if (reduceMotion) c.fillRect(38, -14, 3, 28);
    else { c.beginPath(); c.ellipse(39, 0, 4, 8 + 6 * Math.abs(Math.sin(S.spin)), 0, 0, 6.283); c.fill(); }
    if (S.ice > 0.25) { c.fillStyle = 'rgba(186, 230, 253, ' + (0.3 + S.ice * 0.6).toFixed(2) + ')'; c.beginPath(); c.ellipse(32, 0, 7, 8, 0, 0, 6.283); c.fill(); }
    if (S.heat) { c.fillStyle = '#fb923c'; c.beginPath(); c.arc(-34, 12, 3, 0, 6.283); c.fill(); }
    c.restore();

    drawMap();
  }

  function drawMap() {
    var c = mctx, f = S.f, W = 960, H = 64, pad = 10;
    c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H);
    var top = f.A + f.Hr + 1500, bot = f.A - 500;
    function mx(x) { return pad + clamp(x / f.len, 0, 1) * (W - 2 * pad); }
    function my(a) { return H - 4 - clamp((a - bot) / (top - bot), 0, 1) * (H - 8); }
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(pad, my(f.moistHi), W - 2 * pad, Math.max(1, my(f.moistLo) - my(f.moistHi)));
    c.fillStyle = '#6b5a47'; c.beginPath(); c.moveTo(mx(0), H);
    for (var k = 0; k < f.n; k += 2) c.lineTo(mx(k * STEP), my(f.h[k]));
    c.lineTo(mx(f.len), H); c.closePath(); c.fill();
    var px = mx(S.x);
    c.fillStyle = '#fb923c'; c.beginPath(); c.arc(px, my(S.alt), 5, 0, 6.283); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px, 0); c.lineTo(px, H); c.stroke();
  }

  function updateHud() {
    var f = S.f;
    setText('hud-leg', (S.idx + 1) + '/12');
    setText('hud-score', String(Math.round(S.score)));
    setText('hud-best', String(Math.max(S.best, Math.round(S.score))));
    setText('hud-lives', String(S.lives));
    setText('hud-togo', Math.max(0, f.len - S.x).toFixed(0) + ' nm');
    var gnd = terrainAt(f, S.x);
    setText('fd-alt', String(Math.round(S.alt)));
    setText('fd-agl', String(Math.round(S.alt - gnd)));
    setText('fd-oat', String(Math.round(S.oat)));
    setText('fd-vs', String(Math.round(S.vs)));
    setText('fd-sigma', sigmaAt(S.alt).toFixed(2));
    setText('fd-phi', S.phi.toFixed(2));
    setText('thr-read', Math.round(S.thr * 100) + '%');
    setText('mix-read', Math.round(S.mix * 100) + '%');
    setText('pit-read', (S.pit > 0 ? '+' : '') + S.pit.toFixed(2));
    if (parseFloat(thrSl.value) !== S.thr) thrSl.value = S.thr;
    if (parseFloat(mixSl.value) !== S.mix) mixSl.value = S.mix;
    if (parseFloat(pitSl.value) !== S.pit) pitSl.value = S.pit;
    $('heat-btn').setAttribute('aria-pressed', S.heat ? 'true' : 'false');
    setText('heat-label', S.heat ? 'Carb heat ON' : 'Carb heat OFF');
    setText('pw-read', Math.round(S.pw * 100) + '%');
    setStyle('pw-fill', 'width', clamp(S.pw, 0, 1) * 100 + '%');
    var peak = egtPeak(S.air);
    setText('egt-read', Math.round(S.egt) + ' F (' + (S.egt >= peak - 2 ? 'peak' : Math.round(S.egt - peak) + ' vs peak') + ')');
    setStyle('egt-fill', 'width', clamp((S.egt - 1000) / 800, 0, 1) * 100 + '%');
    setStyle('egt-peak', 'left', clamp((peak - 1000) / 800, 0, 1) * 100 + '%');
    setText('cht-read', Math.round(S.cht) + ' F');
    setStyle('cht-fill', 'width', clamp((S.cht - 150) / 300, 0, 1) * 100 + '%');
    setText('ice-read', Math.round(S.ice * 100) + '%');
    setStyle('ice-fill', 'width', S.ice * 100 + '%');
    setText('fuel-read', Math.max(0, Math.round(S.fuel / f.tank * 100)) + '%');
    setStyle('fuel-fill', 'width', clamp(S.fuel / f.tank, 0, 1) * 100 + '%');
    setText('dmg-read', Math.round(S.dmg) + '%');
    setStyle('dmg-fill', 'width', S.dmg + '%');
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
    draw();
    updateHud();
  }

  /* ------------------------------------------------------------------ *
   *  Input
   * ------------------------------------------------------------------ */
  var KEYMAP = { w: 'thrUp', W: 'thrUp', s: 'thrDown', S: 'thrDown', d: 'richer', D: 'richer', a: 'leaner', A: 'leaner', ArrowUp: 'climb', ArrowDown: 'dive' };
  function toggleHeat() { if (S.state === 'playing') { S.heat = !S.heat; setStatus(S.heat ? 'Carb heat on. Ice will melt; expect less power.' : 'Carb heat off.', ''); } }
  function openHelp() { if (S.state === 'playing') pauseGame(); $('help-modal').classList.remove('hidden'); $('help-done').focus({ preventScroll: true }); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (S.state === 'paused') resumeGame(); }

  window.addEventListener('keydown', function (e) {
    var helpOpen = !$('help-modal').classList.contains('hidden');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (helpOpen) { if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); closeHelp(); } return; }
    var m = KEYMAP[e.key];
    if (m) { keys[m] = true; e.preventDefault(); return; }
    if (e.key === 'c' || e.key === 'C') { if (!e.repeat) toggleHeat(); return; }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (S.state === 'playing') toggleHeat(); else if (overlayAction) overlayAction();
      return;
    }
    if (e.key === 'Enter') { if (S.state !== 'playing' && overlayAction && document.activeElement && document.activeElement.tagName !== 'BUTTON') overlayAction(); return; }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame();
    } else if (e.key === 'r' || e.key === 'R') newRun();
    else if (e.key === 'h' || e.key === 'H') openHelp();
  });
  window.addEventListener('keyup', function (e) { var m = KEYMAP[e.key]; if (m) keys[m] = false; });
  window.addEventListener('blur', function () { keys = {}; if (S.state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && S.state === 'playing') pauseGame(); });

  thrSl.addEventListener('input', function () { S.thr = clamp(parseFloat(thrSl.value) || 0, 0, 1); });
  mixSl.addEventListener('input', function () { S.mix = clamp(parseFloat(mixSl.value) || 0, 0, 1); });
  pitSl.addEventListener('input', function () { S.pit = clamp(parseFloat(pitSl.value) || 0, -1, 1); });
  $('heat-btn').addEventListener('click', function () { toggleHeat(); $('heat-btn').blur(); });
  $('ov-primary').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-help').addEventListener('click', openHelp);
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-done').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', function () { if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame(); });
  $('restart-btn').addEventListener('click', newRun);

  function boot() {
    loadBest();
    initFlight(0);
    S.state = 'menu';
    showOverlay('Venturi Carburetor',
      'Fly twelve mountain passes on a carbureted piston engine. Lean the mixture as the air thins, watch EGT and head temperature, and beat the carburetor ice.',
      'Press H any time for the full rules.', 'Start flying', function () { newRun(); });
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
