(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Constants
   * ------------------------------------------------------------------ */
  var NC = 8;                                   // gas cells
  var XC = [];                                  // cell centres along the hull, aft -1 .. fore +1
  for (var q0 = 0; q0 < NC; q0++) XC.push(-0.875 + 0.25 * q0);
  var DX = 0.25;
  var LC = 0.15;                                // lift of one full cell at sea level
  var W_HULL = 0.52, FUEL0 = 0.12, TANK_CAP = 0.07;
  var SCALE_H = 28000;                          // density scale height, ft
  var M_LIM = 0.035;                             // bending moment limit
  var M_MAX_V = 60;                             // top speed, knots
  var NM_PER_S = 0.5 / 60;                      // nm per second per knot (time compressed)
  var MAST_H = 100, MAST_ZONE = 0.4;
  var N_LEGS = 12, SHIPS = 3;
  var BEST_KEY = 'zeppelin_trim_best_v1';

  var LEGS = [
    { name: 'Lakehurst Shuttle',  len: 24, squalls: 1, top: 1200, I: 0.45, wind: 8,  wFrom: 25,  payload: 0.13, imb: 0.02, leak: 0 },
    { name: 'Chesapeake Run',     len: 28, squalls: 1, top: 1400, I: 0.5,  wind: 10, wFrom: -30, payload: 0.13, imb: 0.04, leak: 0 },
    { name: 'Gulf Stream',        len: 32, squalls: 2, top: 1600, I: 0.55, wind: 12, wFrom: 35,  payload: 0.14, imb: 0.05, leak: 0.0003 },
    { name: 'Sargasso Calm',      len: 34, squalls: 2, top: 1800, I: 0.6,  wind: 12, wFrom: -40, payload: 0.14, imb: 0.06, leak: 0.0004 },
    { name: 'Azores Hop',         len: 38, squalls: 2, top: 2000, I: 0.65, wind: 15, wFrom: 30,  payload: 0.15, imb: 0.07, leak: 0.0005 },
    { name: 'Biscay Line',        len: 42, squalls: 3, top: 2200, I: 0.7,  wind: 17, wFrom: -35, payload: 0.15, imb: 0.08, leak: 0.0005 },
    { name: 'Channel Front',      len: 44, squalls: 3, top: 2500, I: 0.75, wind: 19, wFrom: 45,  payload: 0.16, imb: 0.09, leak: 0.0006 },
    { name: 'Hindenburg Reach',   len: 48, squalls: 3, top: 2800, I: 0.8,  wind: 21, wFrom: -45, payload: 0.17, imb: 0.1,  leak: 0.0007 },
    { name: 'Thunderhead Alley',  len: 50, squalls: 4, top: 3000, I: 0.85, wind: 23, wFrom: 50,  payload: 0.17, imb: 0.1,  leak: 0.0008 },
    { name: 'Roaring Forties',    len: 54, squalls: 4, top: 3200, I: 0.9,  wind: 25, wFrom: -50, payload: 0.18, imb: 0.11, leak: 0.0009 },
    { name: 'Cape Horn Gale',     len: 58, squalls: 5, top: 3400, I: 0.95, wind: 27, wFrom: 55,  payload: 0.19, imb: 0.12, leak: 0.001 },
    { name: 'Final Mooring',      len: 62, squalls: 5, top: 3500, I: 1.0,  wind: 28, wFrom: -55, payload: 0.19, imb: 0.12, leak: 0.001 }
  ];

  /* ------------------------------------------------------------------ *
   *  Pure physics (exported for the harness)
   * ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sigmaAt(alt) { return Math.exp(-Math.max(alt, 0) / SCALE_H); }
  function pressureHeight(m) { return -SCALE_H * Math.log(clamp(m, 0.05, 1)); }

  // Loads: arrays of cell lift and of weight assigned to each cell, then the pitching torque
  // and the self-equilibrated bending moment profile along the hull.
  function structure(lift, wgt, gust) {
    var q = [], i, sq = 0, sqx = 0, sxx = 0;
    for (i = 0; i < NC; i++) { q[i] = lift[i] - wgt[i] + (gust ? gust[i] : 0); sq += q[i]; sqx += q[i] * XC[i]; sxx += XC[i] * XC[i]; }
    var a = sq / NC, b = sqx / sxx, qq = [], v = 0, m = 0, mom = [], maxM = 0;
    for (i = 0; i < NC; i++) {
      qq[i] = q[i] - a - b * XC[i];
      v += qq[i]; m += v * DX; mom[i] = m;
      if (i < NC - 1 && Math.abs(m) > maxM) maxM = Math.abs(m);
    }
    return { net: qq, moment: mom, maxM: maxM };
  }
  function torque(lift, wgt) {
    var t = 0;
    for (var i = 0; i < NC; i++) t += (lift[i] - wgt[i]) * XC[i];
    return t;
  }
  // Mean cell lift at a given altitude when every cell holds m (auto valve at pressure height).
  function cellLift(m, alt, dT) { return LC * Math.min(m, sigmaAt(alt)) * (1 + 0.0033 * dT); }

  window.ZeppelinTrim = Object.freeze({
    LEGS: LEGS, XC: XC, sigmaAt: sigmaAt, pressureHeight: pressureHeight, structure: structure, torque: torque, cellLift: cellLift, M_LIM: M_LIM
  });

  /* ------------------------------------------------------------------ *
   *  DOM and state
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var skyCv = $('sky'), sctx = skyCv.getContext('2d');
  var hullCv = $('hull'), hctx = hullCv.getContext('2d');
  var sl = { thr: $('thr'), elev: $('elev'), rud: $('rud'), pump: $('pump') };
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
    state: 'menu', idx: 0, L: null, score: 0, best: 0, ships: SHIPS,
    x: 0, alt: 0, vs: 0, pitch: 0, pitchRate: 0, V: 0, psi: 0, m: [], dT: 12, fuel: 0, wF: 0, wA: 0, payload: 0,
    thr: 0.5, elev: 0, rud: 0, pump: 0, sel: 0, venting: false, dumping: false, rain: false,
    squalls: [], leakCell: 0, wind: 0, wFrom: 0, time: 0, tLimit: 0, dmg: 0, stress: 0, st: null, dock: 0, gust: [], tau: 0,
    inSq: 0, warn: '', minStress: 9, avgStress: 0, stressN: 0, ph: 0, drops: 0
  };
  var keys = {}, overlayAction = null, rafId = 0, last = 0, acc = 0, stopped = false;
  var cellBtns = [];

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

  function totalWeight() { return W_HULL + S.payload + S.fuel + S.wF + S.wA; }

  function initLeg(idx) {
    var L = LEGS[idx], rnd = mulberry32(idx * 977 + 31), i;
    S.idx = idx; S.L = L;
    S.x = 0; S.alt = MAST_H + 30; S.vs = 0; S.pitch = 0; S.pitchRate = 0; S.V = 0; S.psi = 0;
    S.thr = 0.45; S.elev = 0; S.rud = 0; S.pump = 0; S.sel = 0; S.dT = 22; S.dmg = 0; S.dock = 0;
    S.payload = L.payload; S.fuel = FUEL0; S.wF = TANK_CAP * 0.9; S.wA = TANK_CAP * 0.9;
    var w = totalWeight();
    var sign = rnd() < 0.5 ? -1 : 1, c = L.imb * sign, sag = L.imb * 1.5 * (rnd() < 0.5 ? -1 : 1);
    // Fill each cell to carry the weight above it, then add this leg's imbalance.
    var base = loads().wgt;
    S.m = [];
    for (i = 0; i < NC; i++) S.m.push(clamp(base[i] / (LC * 1.0726) * (1 + c * XC[i] / 0.875 + sag * (XC[i] * XC[i] / 0.38 - 1) + (rnd() - 0.5) * L.imb * 0.4), 0.3, 0.995));
    // Rebalance total lift so the ship is just a little light at the start.
    var sum = 0; for (i = 0; i < NC; i++) sum += S.m[i] * LC * 1.0726;
    var k = (w * 1.004) / sum; for (i = 0; i < NC; i++) S.m[i] = clamp(S.m[i] * k, 0.3, 0.995);
    S.squalls = [];
    for (i = 0; i < L.squalls; i++) {
      var slot = (L.len - 8) / L.squalls;
      S.squalls.push({ x: 4 + slot * (i + 0.5) + (rnd() - 0.5) * slot * 0.3, w: 2.2 + rnd() * 1.6, top: L.top * (0.85 + rnd() * 0.3), I: L.I * (0.85 + rnd() * 0.3) });
    }
    S.leakCell = Math.floor(rnd() * NC);
    S.wind = L.wind; S.wFrom = L.wFrom;
    S.time = 0; S.tLimit = L.len / 0.25 + 40;
    S.gust = []; for (i = 0; i < NC; i++) S.gust.push(0);
    S.warn = ''; S.stressSum = 0; S.stressN = 0; S.ph = 0;
    syncSliders();
    computeLoads();
  }
  function syncSliders() { sl.thr.value = S.thr; sl.elev.value = S.elev; sl.rud.value = S.rud; sl.pump.value = S.pump; }

  /* ------------------------------------------------------------------ *
   *  Loads
   * ------------------------------------------------------------------ */
  function loads() {
    var lift = [], wgt = [], i;
    for (i = 0; i < NC; i++) { lift.push(cellLift(S.m[i], S.alt, S.dT)); wgt.push(W_HULL / NC); }
    var k;
    for (k = 2; k <= 5; k++) { wgt[k] += S.payload * 0.25; wgt[k] += S.fuel * 0.25; }
    wgt[0] += S.wA; wgt[NC - 1] += S.wF;
    return { lift: lift, wgt: wgt };
  }
  function computeLoads() {
    var ld = loads();
    var tot = 0, wt = 0, i;
    for (i = 0; i < NC; i++) { tot += ld.lift[i]; wt += ld.wgt[i]; }
    S.B = (tot - wt) / wt;
    S.tau = torque(ld.lift, ld.wgt);
    S.st = structure(ld.lift, ld.wgt, S.gust);
    S.stress = S.st.maxM / M_LIM + Math.abs(S.pitch) / 50;
  }
  function squallAt(x, alt) {
    var best = 0;
    for (var i = 0; i < S.squalls.length; i++) {
      var q = S.squalls[i], d = Math.abs(x - q.x);
      if (d < q.w / 2 && alt < q.top) {
        var v = q.I * (1 - smooth(q.w * 0.25, q.w / 2, d)) * (1 - smooth(q.top - 150, q.top, alt));
        if (v > best) best = v;
      }
    }
    return best;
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
  function briefLeg(idx) {
    initLeg(idx);
    S.state = 'brief';
    var L = S.L;
    showOverlay('Leg ' + (idx + 1) + ' of ' + N_LEGS + ': ' + L.name,
      'Fly to the mooring mast, trim the ship against the squalls and moor into the wind.',
      'Distance ' + L.len + ' nm   Squalls ' + L.squalls + ' (tops about ' + Math.round(L.top) + ' ft)\nWind ' + L.wind + ' kn from ' + (L.wFrom >= 0 ? '+' : '') + L.wFrom +
      ' deg of the route\nPressure height ' + Math.round(pressureHeight(avgM())) + ' ft   Time ' + Math.round(S.tLimit) + ' s',
      'Cast off', function () { S.state = 'playing'; hideOverlay(); setStatus('Under way. Watch pitch and the hull load, and trim with the pump.', ''); });
    setStatus('Leg ' + (idx + 1) + ' briefing.', '');
  }
  function avgM() { var s = 0; for (var i = 0; i < NC; i++) s += S.m[i]; return s / NC; }
  function newRun() { S.score = 0; S.ships = SHIPS; briefLeg(0); }

  function failLeg(reason) {
    if (S.state !== 'playing') return;
    S.ships--; S.venting = false; S.dumping = false;
    if (S.ships <= 0) {
      saveBest(); S.state = 'gameover';
      showOverlay('Fleet lost', reason + ' No airships remain.', 'Final score ' + S.score + '\nBest ' + S.best, 'New run', newRun);
      setStatus(reason + ' Run over.', 'bad');
    } else {
      S.state = 'fail';
      showOverlay('Airship lost', reason, 'Airships left ' + S.ships, 'Retry leg', function () { briefLeg(S.idx); });
      setStatus(reason, 'bad');
    }
  }
  function mooredLeg() {
    var avgSt = S.stressN ? S.stressSum / S.stressN : 1;
    var bF = Math.round(S.fuel / FUEL0 * 300), bH = Math.round(avgM() * 200), bW = Math.round((S.wF + S.wA) / (2 * TANK_CAP) * 150), bS = Math.round(clamp(1 - avgSt, 0, 1) * 300);
    S.score += 600 + bF + bH + bW + bS;
    saveBest();
    var stats = 'Fuel +' + bF + '   Helium +' + bH + '   Water +' + bW + '\nHull stress average ' + Math.round(avgSt * 100) + '% (+' + bS + ')\nScore ' + S.score;
    if (S.idx >= N_LEGS - 1) {
      S.state = 'win';
      showOverlay('Transatlantic service complete', 'All twelve legs are flown and the ship is moored.', stats + '\nBest ' + S.best, 'Fly again', newRun);
      setStatus('Service complete.', 'good');
    } else {
      S.state = 'legdone';
      showOverlay('Moored: ' + S.L.name, 'The mooring lines are fast.', stats, 'Next leg', function () { briefLeg(S.idx + 1); });
      setStatus('Moored.', 'good');
    }
  }
  function pauseGame() {
    if (S.state !== 'playing') return;
    S.state = 'paused'; S.venting = false; S.dumping = false;
    showOverlay('Paused', 'The ship holds course. Gas, water and time are frozen.', '', 'Resume', resumeGame);
  }
  function resumeGame() { if (S.state === 'paused') { S.state = 'playing'; hideOverlay(); } }

  /* ------------------------------------------------------------------ *
   *  Simulation
   * ------------------------------------------------------------------ */
  function step(dt) {
    var L = S.L, i;
    S.time += dt;
    var rate = 0.4 * dt;
    if (keys.thrUp) S.thr += rate; if (keys.thrDown) S.thr -= rate;
    if (keys.elUp) S.elev += rate * 1.5; if (keys.elDown) S.elev -= rate * 1.5;
    if (keys.rudL) S.rud -= rate * 2; if (keys.rudR) S.rud += rate * 2;
    if (!keys.rudL && !keys.rudR && !sl.rud.matches(':active')) S.rud *= Math.exp(-dt / 1.2);
    S.pump = keys.pumpA ? -1 : (keys.pumpF ? 1 : (sl.pump.matches(':active') ? S.pump : (keys.pumpHold ? S.pump : S.pump * Math.exp(-dt / 0.2))));
    S.thr = clamp(S.thr, 0, 1); S.elev = clamp(S.elev, -1, 1); S.rud = clamp(S.rud, -1, 1); S.pump = clamp(S.pump, -1, 1);

    var sigma = sigmaAt(S.alt);
    var I = squallAt(S.x, S.alt);
    S.inSq = I;

    // Superheat follows the sun and collapses in squalls
    S.dT += (22 * (1 - 0.95 * I) - S.dT) * (1 - Math.exp(-dt / 12));

    // Gas: manual vent, leak, automatic pressure-height valve
    if (S.venting) S.m[S.sel] = Math.max(0.05, S.m[S.sel] - 0.035 * dt);
    if (L.leak > 0) S.m[S.leakCell] = Math.max(0.05, S.m[S.leakCell] - L.leak * dt);
    for (i = 0; i < NC; i++) if (S.m[i] > sigma) S.m[i] = sigma;

    // Water: pump, dump, rain
    var mv = S.pump * 0.012 * dt;           // positive moves water forward
    if (mv > 0) mv = Math.min(mv, S.wA, TANK_CAP - S.wF); else mv = -Math.min(-mv, S.wF, TANK_CAP - S.wA);
    S.wF += mv; S.wA -= mv;
    if (S.dumping) { S.wF = Math.max(0, S.wF - 0.012 * dt); S.wA = Math.max(0, S.wA - 0.012 * dt); }
    if (S.rain && I > 0.05) { var rw = I * 0.01 * dt; S.wF = Math.min(TANK_CAP, S.wF + rw); S.wA = Math.min(TANK_CAP, S.wA + rw); }

    // Fuel
    S.fuel = Math.max(0, S.fuel - 0.0002 * (0.4 + S.thr) * dt);

    // Gust loads in squalls
    for (i = 0; i < NC; i++) S.gust[i] += ((Math.random() - 0.5) * 0.006 * I - S.gust[i]) * (1 - Math.exp(-dt / 0.4));

    computeLoads();

    // Pitch: torque from lift and weight placement, elevator through airspeed, pendulum stability
    var vf = Math.pow(S.V / M_MAX_V, 2);
    var elevTerm = S.rain ? 0.95 : 1;
    S.pitchRate += (300 * S.tau + 14.4 * S.elev * vf * elevTerm - 3 * S.pitchRate - 1.2 * S.pitch) * dt;
    S.pitch += S.pitchRate * dt;
    S.pitch = clamp(S.pitch, -35, 35);

    // Vertical motion
    S.vs += (200 * S.B * 0.5 * 1 + 0.8 * vf * S.pitch - 0.5 * S.vs - I * 4 + (Math.random() - 0.5) * I * 2) * dt;
    S.alt += S.vs * dt;

    // Speed, heading and progress
    S.V += (S.thr * M_MAX_V * (S.rain ? 0.95 : 1) - S.V) * (1 - Math.exp(-dt / 3));
    S.psi += S.rud * 10 * (0.3 + S.V / M_MAX_V) * dt;
    S.psi = clamp(S.psi, -90, 90);
    var windNow = S.wind * (1 + 0.15 * Math.sin(S.time * 0.7));
    S.gs = S.V * Math.cos(S.psi * Math.PI / 180) - windNow * Math.cos(S.wFrom * Math.PI / 180);
    S.x += S.gs * NM_PER_S * dt;

    // Hull
    S.stressSum += Math.min(S.stress, 2) * dt; S.stressN += dt;
    if (S.stress > 1) S.dmg += (S.stress - 1) * 1.2 * dt; else S.dmg = Math.max(0, S.dmg - 0.02 * dt);

    // Mooring
    var inZone = Math.abs(S.x - L.len) <= MAST_ZONE;
    var hdgOk = Math.abs(S.psi - S.wFrom) <= 10;
    var altOk = Math.abs(S.alt - MAST_H) <= 40;
    var ok = inZone && hdgOk && altOk && Math.abs(S.vs) <= 4 && Math.abs(S.pitch) <= 5 && Math.abs(S.gs) <= 8;
    S.inZone = inZone;
    if (ok) S.dock += dt / 2; else S.dock = Math.max(0, S.dock - dt / 1.5);

    // Warnings
    var wk = '';
    if (S.stress > 1) wk = 'stress';
    else if (Math.abs(S.pitch) > 12) wk = 'pitch';
    else if (S.alt < 60 && !inZone) wk = 'low';
    else if (I > 0.3) wk = 'squall';
    else if (S.m[S.sel] >= sigma * 0.995 && S.alt > 300) wk = 'ceiling';
    else if (inZone) wk = 'moor';
    if (wk !== S.warn) {
      S.warn = wk;
      var msg = { stress: ['Hull load over the limit. Even out the cells or trim with the pump.', 'bad'], pitch: ['Large pitch angle. Trim with the pump or vent the heavy end.', 'warn'],
        low: ['Too low over the sea. Dump ballast or add speed and elevator.', 'warn'], squall: ['In a squall. Downdraft, gusts and the superheat is collapsing.', 'warn'],
        ceiling: ['At the pressure height. Climbing more vents helium for good.', 'warn'], moor: ['In the mooring zone. Point into the wind, hold 100 ft, level and slow.', ''] }[wk];
      if (msg) setStatus(msg[0], msg[1]);
    }

    if (S.dock >= 1) { mooredLeg(); return; }
    if (S.dmg >= 1) { failLeg('The hull girders broke.'); return; }
    if (S.alt <= 5 && !(inZone && S.alt > 0)) { failLeg('The ship touched the sea.'); return; }
    if (S.x > L.len + MAST_ZONE + 0.05) { failLeg('Overshot the mast.'); return; }
    if (S.x < -2) { failLeg('Blown back past the departure mast.'); return; }
    if (S.time > S.tLimit) failLeg('Out of time. The weather closed in.');
  }

  // Handle for the test harness: lets a script fly the real simulation step by step.
  window.ZeppelinSim = {
    S: S, keys: keys, step: step, initLeg: initLeg, computeLoads: computeLoads, loads: loads,
    LEGS: LEGS, TANK_CAP: TANK_CAP, FUEL0: FUEL0, MAST_H: MAST_H, MAST_ZONE: MAST_ZONE, M_MAX_V: M_MAX_V
  };

  /* ------------------------------------------------------------------ *
   *  Rendering
   * ------------------------------------------------------------------ */
  var CWID = 960, CHT = 400, PXN = 80, SHIP_X = 300, SURF_Y;
  var span = 1400;

  function drawSky() {
    var c = sctx, L = S.L, i;
    var toMast = L.len - S.x;
    var near = 1 - smooth(0.4, 2.0, Math.abs(toMast));
    span = 1500 * (1 - near) + 330 * near;
    var pyf = 300 / span, cy = 210;
    function Y(alt) { return cy - (alt - S.alt) * pyf; }
    function X(x) { return SHIP_X + (x - S.x) * PXN; }
    var sky = c.createLinearGradient(0, 0, 0, CHT);
    sky.addColorStop(0, '#1b3a63'); sky.addColorStop(1, '#8fb9d9');
    c.fillStyle = sky; c.fillRect(0, 0, CWID, CHT);
    var t = performance.now() / 1000;

    // Altitude guides
    var step = span > 800 ? 500 : 100;
    c.font = '11px system-ui, sans-serif'; c.textAlign = 'right';
    for (var a = Math.max(0, Math.ceil((S.alt - 1000) / step) * step); a < S.alt + 1100; a += step) {
      var gy = Y(a);
      if (gy < 0 || gy > CHT) continue;
      c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, gy); c.lineTo(CWID, gy); c.stroke();
      c.fillStyle = 'rgba(10, 20, 40, 0.7)'; c.fillText(a + ' ft', CWID - 6, gy - 3);
    }
    // Pressure height line
    var ph = pressureHeight(Math.max.apply(null, S.m));
    var py = Y(ph);
    if (py > 0 && py < CHT) {
      c.setLineDash([8, 6]); c.strokeStyle = 'rgba(251, 191, 36, 0.85)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, py); c.lineTo(CWID, py); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#fbbf24'; c.textAlign = 'left'; c.fillText('pressure height', 8, py - 4);
    }

    // Squalls
    for (i = 0; i < S.squalls.length; i++) {
      var q = S.squalls[i], x0 = X(q.x - q.w / 2), x1 = X(q.x + q.w / 2);
      if (x1 < -20 || x0 > CWID + 20) continue;
      var topY = Y(q.top), seaY = Y(0);
      var g = c.createLinearGradient(0, topY, 0, seaY);
      g.addColorStop(0, 'rgba(40, 50, 70, ' + (0.55 + q.I * 0.3).toFixed(2) + ')'); g.addColorStop(1, 'rgba(25, 35, 55, 0.5)');
      c.fillStyle = g; c.fillRect(x0, topY, x1 - x0, seaY - topY);
      c.fillStyle = 'rgba(55, 65, 85, 0.9)';
      for (var b = 0; b < 5; b++) { c.beginPath(); c.ellipse(x0 + (x1 - x0) * (b + 0.5) / 5, topY, (x1 - x0) / 8, 14, 0, 0, 6.283); c.fill(); }
      c.strokeStyle = 'rgba(190, 210, 235, 0.45)'; c.lineWidth = 1;
      var streak = reduceMotion ? 0 : (t * 120) % 24;
      for (var r = x0 + 6; r < x1 - 4; r += 14) {
        for (var yy = topY + 10 + streak; yy < seaY; yy += 24) { c.beginPath(); c.moveTo(r, yy); c.lineTo(r - 3, yy + 10); c.stroke(); }
      }
    }

    // Sea
    var seaTop = Y(0);
    if (seaTop < CHT) {
      c.fillStyle = '#0c3b5c'; c.beginPath(); c.moveTo(0, CHT);
      for (var px = 0; px <= CWID; px += 8) c.lineTo(px, seaTop + (reduceMotion ? 0 : Math.sin(px * 0.04 + t * 2) * 2));
      c.lineTo(CWID, CHT); c.closePath(); c.fill();
    }

    // Mast and mooring window
    var mx = X(L.len);
    if (mx > -50 && mx < CWID + 50) {
      var mTop = Y(MAST_H), mBase = Y(0);
      c.fillStyle = 'rgba(163, 230, 53, 0.14)'; c.fillRect(X(L.len - MAST_ZONE), Y(MAST_H + 40), 2 * MAST_ZONE * PXN, Y(MAST_H - 40) - Y(MAST_H + 40));
      c.strokeStyle = '#a3e635'; c.lineWidth = 1.5; c.strokeRect(X(L.len - MAST_ZONE), Y(MAST_H + 40), 2 * MAST_ZONE * PXN, Y(MAST_H - 40) - Y(MAST_H + 40));
      var th = Math.max(36, mBase - mTop);
      c.strokeStyle = '#d8dee9'; c.lineWidth = 4; c.beginPath(); c.moveTo(mx, mBase); c.lineTo(mx, mBase - th); c.stroke();
      c.fillStyle = '#d8dee9'; c.fillRect(mx - 6, mBase - th - 6, 12, 6);
      c.fillStyle = '#fff'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('mast', mx, mBase - th - 12);
    }
    var sx0 = X(0);
    if (sx0 > -50 && sx0 < CWID + 50) {
      var sb = Y(0); c.strokeStyle = '#94a3b8'; c.lineWidth = 4; c.beginPath(); c.moveTo(sx0, sb); c.lineTo(sx0, sb - Math.max(36, Y(0) - Y(MAST_H))); c.stroke();
    }

    // Airship
    var bob = reduceMotion ? 0 : Math.sin(t * 1.5) * 1.5;
    c.save(); c.translate(SHIP_X, cy + bob); c.rotate(-S.pitch * Math.PI / 180);
    var half = 130, hh = 28;
    // cells as slices
    c.save();
    c.beginPath(); c.ellipse(0, 0, half, hh, 0, 0, 6.283); c.clip();
    var sigma = sigmaAt(S.alt);
    for (i = 0; i < NC; i++) {
      var f = clamp(S.m[i] / sigma, 0, 1);
      c.fillStyle = 'rgb(' + Math.round(150 + 90 * (1 - f)) + ',' + Math.round(170 + 40 * f) + ',' + Math.round(200 - 40 * f) + ')';
      c.fillRect(-half + i * (2 * half / NC), -hh, 2 * half / NC + 1, 2 * hh);
      c.fillStyle = 'rgba(20, 30, 50, 0.35)'; c.fillRect(-half + i * (2 * half / NC), -hh, 2 * half / NC + 1, 2 * hh * (1 - f));
      if (i === S.sel) { c.strokeStyle = '#7dd3fc'; c.lineWidth = 3; c.strokeRect(-half + i * (2 * half / NC) + 1, -hh + 1, 2 * half / NC - 2, 2 * hh - 2); }
    }
    c.restore();
    c.strokeStyle = '#2b3a55'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, half, hh, 0, 0, 6.283); c.stroke();
    c.strokeStyle = 'rgba(43, 58, 85, 0.6)'; c.lineWidth = 1;
    for (i = 1; i < NC; i++) { var gx = -half + i * (2 * half / NC); c.beginPath(); c.moveTo(gx, -hh * 0.95); c.lineTo(gx, hh * 0.95); c.stroke(); }
    c.fillStyle = '#6b7a99'; c.beginPath(); c.moveTo(-half, 0); c.lineTo(-half - 26, -26); c.lineTo(-half - 10, 0); c.lineTo(-half - 26, 26); c.closePath(); c.fill();
    c.fillStyle = '#9aa7c2'; c.fillRect(-14, hh - 2, 40, 12);
    c.fillStyle = '#7dd3fc'; c.fillRect(-8, hh + 1, 6, 4); c.fillRect(2, hh + 1, 6, 4);
    // propeller
    c.fillStyle = 'rgba(30,40,60,0.6)';
    if (reduceMotion || S.V < 1) c.fillRect(-half - 3, hh - 14, 3, 20); else { c.beginPath(); c.ellipse(-half - 2, hh - 4, 3, 5 + 6 * Math.abs(Math.sin(t * 40)), 0, 0, 6.283); c.fill(); }
    if (S.venting) { c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; var vx = -half + S.sel * (2 * half / NC) + half / NC; c.beginPath(); c.moveTo(vx, -hh); c.lineTo(vx, -hh - 26); c.stroke(); }
    if (S.dumping) { c.fillStyle = 'rgba(96, 165, 250, 0.8)'; for (i = 0; i < 6; i++) { c.beginPath(); c.arc(-half + 14 + (i % 2) * 2 * (half - 14), hh + 14 + ((t * 120 + i * 20) % 50), 2.5, 0, 6.283); c.fill(); } }
    c.restore();

    // Compass: heading against the wind vane
    var cx0 = 880, cy0 = 70, r0 = 44;
    c.fillStyle = 'rgba(10, 20, 40, 0.65)'; c.beginPath(); c.arc(cx0, cy0, r0 + 6, 0, 6.283); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx0, cy0, r0, 0, 6.283); c.stroke();
    var wa = (S.wFrom - 90) * Math.PI / 180;
    c.fillStyle = 'rgba(163, 230, 53, 0.4)'; c.beginPath(); c.moveTo(cx0, cy0); c.arc(cx0, cy0, r0, wa - 10 * Math.PI / 180, wa + 10 * Math.PI / 180); c.closePath(); c.fill();
    var ha = (S.psi - 90) * Math.PI / 180;
    c.strokeStyle = '#fbbf24'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx0, cy0); c.lineTo(cx0 + Math.cos(ha) * r0, cy0 + Math.sin(ha) * r0); c.stroke();
    c.strokeStyle = '#7dd3fc'; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(cx0, cy0); c.lineTo(cx0, cy0 - r0); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#fff'; c.font = '10px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('route', cx0, cy0 - r0 - 8); c.fillText('heading / vane', cx0, cy0 + r0 + 16);
  }

  function drawHull() {
    var c = hctx, W = 960, H = 150, i, cw = W / NC;
    c.fillStyle = '#0a1426'; c.fillRect(0, 0, W, H);
    var st = S.st, sigma = sigmaAt(S.alt);
    var midY = 92;
    c.strokeStyle = 'rgba(224, 166, 79, 0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, midY); c.lineTo(W, midY); c.stroke();
    c.setLineDash([5, 4]); c.strokeStyle = 'rgba(248, 113, 113, 0.7)';
    c.beginPath(); c.moveTo(0, midY - 34); c.lineTo(W, midY - 34); c.moveTo(0, midY + 34); c.lineTo(W, midY + 34); c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgba(248, 113, 113, 0.8)'; c.font = '10px system-ui, sans-serif'; c.textAlign = 'right'; c.fillText('bending limit', W - 6, midY - 38);
    for (i = 0; i < NC; i++) {
      var x0 = i * cw, f = clamp(S.m[i] / sigma, 0, 1);
      c.fillStyle = 'rgba(125, 211, 252, 0.16)'; c.fillRect(x0 + 6, 8, cw - 12, 20);
      c.fillStyle = f > 0.98 ? '#fbbf24' : '#7dd3fc'; c.fillRect(x0 + 6, 8, (cw - 12) * f, 20);
      c.fillStyle = '#0a1426'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText((i + 1) + '  ' + Math.round(f * 100) + '%', x0 + cw / 2, 23);
      if (i === S.sel) { c.strokeStyle = '#7dd3fc'; c.lineWidth = 2; c.strokeRect(x0 + 4, 6, cw - 8, 24); }
      // net load arrow
      var q = st.net[i], len = clamp(q / 0.04, -1, 1) * 22;
      c.strokeStyle = q >= 0 ? '#a3e635' : '#fb923c'; c.fillStyle = c.strokeStyle; c.lineWidth = 3;
      var ax = x0 + cw / 2, ay = 54;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax, ay - len); c.stroke();
      c.beginPath(); c.moveTo(ax, ay - len); c.lineTo(ax - 5, ay - len + (len >= 0 ? 8 : -8)); c.lineTo(ax + 5, ay - len + (len >= 0 ? 8 : -8)); c.closePath(); c.fill();
    }
    // bending moment profile
    c.strokeStyle = S.stress > 1 ? '#f87171' : '#fde68a'; c.lineWidth = 3; c.beginPath();
    for (i = 0; i < NC; i++) {
      var mx = i * cw + cw, my = midY - clamp(st.moment[i] / M_LIM, -1.6, 1.6) * 34;
      if (i === NC - 1) { mx = W; my = midY; }
      if (i === 0) { c.moveTo(0, midY); }
      c.lineTo(mx, my);
    }
    c.stroke();
    c.fillStyle = 'rgba(241, 246, 255, 0.7)'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillText('aft', 6, 146); c.textAlign = 'right'; c.fillText('fore', W - 6, 146);
    c.textAlign = 'center'; c.fillText('cell fill (of pressure height) / net load per cell / bending moment', W / 2, 146);
  }

  function updateHud() {
    var L = S.L;
    setText('hud-leg', (S.idx + 1) + '/' + N_LEGS);
    setText('hud-score', String(S.score));
    setText('hud-best', String(Math.max(S.best, S.score)));
    setText('hud-lives', String(S.ships));
    setText('hud-togo', Math.max(0, L.len - S.x).toFixed(1) + ' nm');
    setText('thr-read', Math.round(S.thr * 100) + '%');
    setText('elev-read', S.elev.toFixed(2));
    setText('rud-read', S.rud.toFixed(2));
    setText('pump-read', S.pump.toFixed(2));
    var nm = { thr: S.thr, elev: S.elev, rud: S.rud, pump: S.pump };
    Object.keys(sl).forEach(function (k) { if (parseFloat(sl[k].value) !== nm[k]) sl[k].value = nm[k]; });
    var sigma = sigmaAt(S.alt);
    for (var i = 0; i < NC; i++) {
      var f = Math.round(clamp(S.m[i] / sigma, 0, 1) * 100);
      var b = cellBtns[i];
      if (b.last !== f) { b.last = f; b.btn.firstChild.textContent = (i + 1) + ' ' + f + '%'; b.bar.style.width = f + '%'; }
      b.btn.classList.toggle('sel', i === S.sel);
      b.btn.setAttribute('aria-pressed', i === S.sel ? 'true' : 'false');
    }
    setText('sel-read', 'cell ' + (S.sel + 1));
    var ph = pressureHeight(Math.max.apply(null, S.m));
    setText('alt-read', Math.round(S.alt) + ' ft / ' + Math.round(ph));
    setStyle('alt-fill', 'width', clamp(S.alt / 6000, 0, 1) * 100 + '%');
    setStyle('ph-mark', 'left', clamp(ph / 6000, 0, 1) * 100 + '%');
    setText('vs-read', S.vs.toFixed(1) + ' ft/s');
    setStyle('vs-fill', 'width', clamp(Math.abs(S.vs) / 20, 0, 1) * 100 + '%');
    setText('pitch-read', S.pitch.toFixed(1) + ' deg');
    setStyle('pitch-fill', 'width', clamp(Math.abs(S.pitch) / 20, 0, 1) * 100 + '%');
    setText('stress-read', Math.round(S.stress * 100) + '%');
    setStyle('stress-fill', 'width', clamp(S.stress, 0, 1.2) / 1.2 * 100 + '%');
    setText('heat-read', S.dT.toFixed(0) + ' K');
    setStyle('heat-fill', 'width', clamp(S.dT / 25, 0, 1) * 100 + '%');
    setText('fuel-read', Math.round(S.fuel / FUEL0 * 100) + '%');
    setStyle('fuel-fill', 'width', S.fuel / FUEL0 * 100 + '%');
    setText('water-read', Math.round(S.wF / TANK_CAP * 100) + '% / ' + Math.round(S.wA / TANK_CAP * 100) + '%');
    setStyle('water-fill', 'width', (S.wF + S.wA) / (2 * TANK_CAP) * 100 + '%');
    setText('wind-read', 'vane ' + L.wFrom + ' / hdg ' + Math.round(S.psi));
    setStyle('wind-fill', 'width', clamp(1 - Math.abs(S.psi - S.wFrom) / 60, 0, 1) * 100 + '%');
    setText('moor-read', S.inZone ? Math.round(clamp(S.dock, 0, 1) * 100) + '%' : 'no zone');
    setStyle('moor-fill', 'width', clamp(S.dock, 0, 1) * 100 + '%');
    $('rain-btn').setAttribute('aria-pressed', S.rain ? 'true' : 'false');
    $('rain-btn').classList.toggle('on', S.rain);
    setText('rain-btn', S.rain ? 'Rain catchers: open' : 'Rain catchers: closed');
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
    drawSky(); drawHull(); updateHud();
  }

  /* ------------------------------------------------------------------ *
   *  Input
   * ------------------------------------------------------------------ */
  function openHelp() { if (S.state === 'playing') pauseGame(); $('help-modal').classList.remove('hidden'); $('help-done').focus({ preventScroll: true }); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (S.state === 'paused') resumeGame(); }
  var KEYMAP = { w: 'thrUp', W: 'thrUp', s: 'thrDown', S: 'thrDown', ArrowUp: 'elUp', ArrowDown: 'elDown', a: 'rudL', A: 'rudL', d: 'rudR', D: 'rudR', q: 'pumpA', Q: 'pumpA', e: 'pumpF', E: 'pumpF' };

  window.addEventListener('keydown', function (e) {
    var helpOpen = !$('help-modal').classList.contains('hidden');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (helpOpen) { if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); closeHelp(); } return; }
    var m = KEYMAP[e.key];
    if (m) { keys[m] = true; e.preventDefault(); return; }
    if (e.key >= '1' && e.key <= '8') { S.sel = parseInt(e.key, 10) - 1; return; }
    if (e.key === 'v' || e.key === 'V') { if (S.state === 'playing') S.venting = true; return; }
    if (e.key === 'g' || e.key === 'G') { if (!e.repeat && S.state === 'playing') S.rain = !S.rain; return; }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (S.state === 'playing') S.dumping = true; else if (!e.repeat && overlayAction) overlayAction();
      return;
    }
    if (e.key === 'Enter') { if (S.state !== 'playing' && overlayAction && document.activeElement && document.activeElement.tagName !== 'BUTTON') overlayAction(); return; }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame();
    } else if (e.key === 'r' || e.key === 'R') newRun();
    else if (e.key === 'h' || e.key === 'H') openHelp();
  });
  window.addEventListener('keyup', function (e) {
    var m = KEYMAP[e.key];
    if (m) keys[m] = false;
    if (e.key === 'v' || e.key === 'V') S.venting = false;
    if (e.key === ' ' || e.code === 'Space') { S.dumping = false; if (S.state !== 'playing') e.preventDefault(); }
  });
  window.addEventListener('blur', function () { keys = {}; S.venting = false; S.dumping = false; if (S.state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && S.state === 'playing') pauseGame(); });

  sl.thr.addEventListener('input', function () { S.thr = parseFloat(sl.thr.value); });
  sl.elev.addEventListener('input', function () { S.elev = parseFloat(sl.elev.value); });
  sl.rud.addEventListener('input', function () { S.rud = parseFloat(sl.rud.value); });
  sl.pump.addEventListener('input', function () { S.pump = parseFloat(sl.pump.value); });
  Object.keys(sl).forEach(function (k) {
    sl[k].addEventListener('keydown', function (e) { if (e.key.indexOf('Arrow') === 0) e.preventDefault(); });
    sl[k].addEventListener('change', function () { if (k === 'pump' || k === 'rud') { S[k] = 0; sl[k].value = 0; } });
  });

  function holdButton(id, flag) {
    var b = $(id);
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (S.state === 'playing') { S[flag] = true; b.classList.add('held'); }
    });
    function up() { S[flag] = false; b.classList.remove('held'); }
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  holdButton('vent-btn', 'venting');
  holdButton('dump-btn', 'dumping');
  $('rain-btn').addEventListener('click', function () { if (S.state === 'playing') S.rain = !S.rain; $('rain-btn').blur(); });
  $('ov-primary').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-help').addEventListener('click', openHelp);
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-done').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', function () { if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame(); });
  $('restart-btn').addEventListener('click', newRun);

  function buildCells() {
    var host = $('cells');
    for (var i = 0; i < NC; i++) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'cell-btn';
      btn.setAttribute('aria-label', 'Select gas cell ' + (i + 1));
      var t = document.createElement('span'); t.textContent = (i + 1) + ' 100%';
      var bar = document.createElement('i'); bar.style.width = '100%';
      btn.appendChild(t); btn.appendChild(bar);
      (function (k) { btn.addEventListener('click', function () { S.sel = k; btn.blur(); }); })(i);
      host.appendChild(btn);
      cellBtns.push({ btn: btn, bar: bar, last: -1 });
    }
  }

  function boot() {
    loadBest();
    buildCells();
    initLeg(0);
    S.state = 'menu';
    showOverlay('Zeppelin Trim',
      'You are the flight engineer of a rigid airship. Balance eight helium cells and the water ballast, ride out squall lines and moor at the mast.',
      'Press H any time for the full rules.', 'Cast off', function () { newRun(); });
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
