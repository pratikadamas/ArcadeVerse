(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Constants and leg table
   * ------------------------------------------------------------------ */
  var STEP = 0.05;                 // km between bathymetry samples
  var MAXV = 0.6;                  // ship speed limit, km/s
  var MAXP = 0.9;                  // drum payout limit, km/s
  var KN = 20;                     // km/s -> displayed knots
  var VIEW_BACK = 6.2;             // km shown astern of the ship
  var VIEW_AHEAD = 3.8;            // km shown ahead of the ship
  var DEPTH_MAX = 5.2;             // km
  var CW = 960, CH = 540, SURF = 62;
  var PXK = CW / (VIEW_BACK + VIEW_AHEAD);
  var PYK = (CH - SURF - 8) / DEPTH_MAX;   // re-fitted per leg in initLeg
  var viewDepth = DEPTH_MAX;
  var SLACK_MID = 0.05;            // target slack: 5 percent
  var KINK_SLACK = 0.20;           // slack above this piles into loops
  var STERN = 0.35;                // km from ship centre to the stern sheave
  var ZONE = 0.7;                  // repeater splice zone half-length, km
  var SPLICE_SPEED = 0.2;          // km/s (4 knots)
  var REELS = 3;
  var PASS_QUALITY = 55;
  var BEST_KEY = 'undersea_cable_best_v1';

  var LEGS = [
    { name: 'Shelf Landing',        len: 14, deep: 1.4, mounts: 0, trench: 0, rough: 0.02, reps: 1, hw: 0.070, seed: 3 },
    { name: 'Channel Approach',     len: 16, deep: 2.0, mounts: 1, trench: 0, rough: 0.03, reps: 1, hw: 0.065, seed: 5 },
    { name: 'Biscay Slope',         len: 18, deep: 2.5, mounts: 1, trench: 1, rough: 0.03, reps: 1, hw: 0.060, seed: 8 },
    { name: 'Iberian Plain',        len: 20, deep: 3.0, mounts: 1, trench: 1, rough: 0.04, reps: 2, hw: 0.058, seed: 13 },
    { name: 'Gorringe Bank',        len: 22, deep: 3.3, mounts: 2, trench: 0, rough: 0.05, reps: 2, hw: 0.055, seed: 21 },
    { name: 'Azores Rise',          len: 24, deep: 3.5, mounts: 2, trench: 1, rough: 0.05, reps: 2, hw: 0.052, seed: 34 },
    { name: 'Mid-Atlantic Gap',     len: 26, deep: 3.7, mounts: 3, trench: 1, rough: 0.06, reps: 2, hw: 0.048, seed: 55 },
    { name: 'Fracture Zone',        len: 28, deep: 3.8, mounts: 2, trench: 2, rough: 0.07, reps: 3, hw: 0.045, seed: 89 },
    { name: 'Abyssal Hills',        len: 30, deep: 4.0, mounts: 3, trench: 2, rough: 0.09, reps: 3, hw: 0.040, seed: 144 },
    { name: 'Grand Banks Trench',   len: 32, deep: 4.0, mounts: 2, trench: 3, rough: 0.09, reps: 3, hw: 0.036, seed: 233 },
    { name: 'Seamount Chain',       len: 36, deep: 4.1, mounts: 4, trench: 2, rough: 0.10, reps: 4, hw: 0.032, seed: 377 },
    { name: 'Landfall Approach',    len: 40, deep: 4.2, mounts: 4, trench: 3, rough: 0.11, reps: 4, hw: 0.030, seed: 610 }
  ];

  /* ------------------------------------------------------------------ *
   *  Pure physics helpers (exported for the harness)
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

  function buildLeg(idx) {
    var L = LEGS[idx];
    var rnd = mulberry32(L.seed * 97 + 13);
    var n = Math.round(L.len / STEP) + 1;
    var d = new Float32Array(n);
    var ramp = Math.max(0.2 * L.len, L.deep * 1.7);
    var ph = [rnd() * 6.283, rnd() * 6.283, rnd() * 6.283];
    var types = [], k, i;
    for (i = 0; i < L.mounts; i++) types.push('m');
    for (i = 0; i < L.trench; i++) types.push('t');
    for (i = types.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = types[i]; types[i] = types[j]; types[j] = tmp;
    }
    var count = types.length;
    var lo = ramp + 0.9, hi = L.len - ramp - 0.9;
    var slot = (hi - lo) / Math.max(1, count);
    var feats = [];
    for (k = 0; k < count; k++) {
      var c = lo + (k + 0.5) * slot + (rnd() - 0.5) * slot * 0.3;
      var sig = Math.min(slot / 4, 0.55 + rnd() * 0.4);
      var h = types[k] === 'm'
        ? (0.55 + rnd() * 0.45) * Math.min(L.deep * 0.55, 0.5 + 0.14 * idx)
        : (0.6 + rnd() * 0.4) * Math.min(1.0, 5.1 - L.deep);
      feats.push({ t: types[k], c: c, sig: sig, h: h });
    }
    var seabed = 0;
    for (k = 0; k < n; k++) {
      var x = k * STEP;
      var edge = Math.min(smooth(0, ramp, x), 1 - smooth(L.len - ramp, L.len, x));
      var z = 0.15 + (L.deep - 0.15) * edge;
      z += L.rough * edge * (Math.sin(x * 1.3 + ph[0]) + 0.6 * Math.sin(x * 3.1 + ph[1]) + 0.3 * Math.sin(x * 7 + ph[2]));
      for (i = 0; i < feats.length; i++) {
        var f = feats[i];
        var g = Math.exp(-0.5 * Math.pow((x - f.c) / f.sig, 2));
        z += f.t === 'm' ? -f.h * g : f.h * g;
      }
      d[k] = clamp(z, 0.08, DEPTH_MAX - 0.1);
      if (k > 0) seabed += Math.sqrt(STEP * STEP + Math.pow(d[k] - d[k - 1], 2));
    }
    var reps = [];
    for (i = 0; i < L.reps; i++) reps.push({ x: L.len * (i + 1) / (L.reps + 1), state: 'pending', progress: 0 });
    return {
      idx: idx, L: L, d: d, n: n, reps: reps, seabedLen: seabed,
      drum: seabed * 1.10 + 0.8, tLimit: L.len / 0.2 + 14
    };
  }

  function depthAt(leg, x) {
    var f = clamp(x / STEP, 0, leg.n - 1);
    var i = Math.floor(f);
    if (i >= leg.n - 1) return leg.d[leg.n - 1];
    var t = f - i;
    return leg.d[i] * (1 - t) + leg.d[i + 1] * t;
  }

  function slopeFactor(leg, x) {
    var s = (depthAt(leg, x + 0.1) - depthAt(leg, x - 0.1)) / 0.2;
    return { slope: s, g: Math.sqrt(1 + s * s) };
  }

  // Slack ratio: cable laid per metre of seabed, minus one.
  function slackFor(payout, speed, g) {
    return clamp(payout / Math.max(speed * g, 0.05) - 1, -0.6, 1.5);
  }

  function catHeight(u, a) { return a * (Math.cosh(u / a) - 1); }
  function catLag(d, a) { return a * Math.acosh(1 + d / a); }

  // Does the catenary from the touchdown at xt to the stern at xs cut into the seabed?
  // Returns the x of the deepest intrusion (a crest the cable rests on) or null.
  function crestContact(leg, xs, xt, a) {
    var zt = depthAt(leg, xt), U = xs - xt, hEnd = catHeight(U, a);
    if (hEnd <= 1e-6) return null;
    var worst = 0.02, at = null;
    for (var k = 1; k < 30; k++) {
      var x = xt + U * k / 30;
      var zc = zt - (zt / hEnd) * catHeight(x - xt, a);
      var gap = zc - depthAt(leg, x);
      if (gap > worst) { worst = gap; at = x; }
    }
    return at;
  }

  // Touchdown-point solver: the stern is at depth 0, the cable hangs as a catenary with
  // horizontal-tension parameter a (km). Scan astern for the first point where the
  // catenary lag matches the distance, refine it, then rest the cable on any crest it cuts.
  function solveTouchdown(leg, xs, a, fallback) {
    var prevX = xs;
    for (var u = STEP; u <= 14; u += STEP) {
      var xt = xs - u;
      var f = u - catLag(depthAt(leg, xt), a);
      if (f >= 0) {
        var lo = xt, hi = prevX;
        for (var it = 0; it < 22; it++) {
          var mid = (lo + hi) / 2;
          if ((xs - mid) - catLag(depthAt(leg, mid), a) >= 0) lo = mid; else hi = mid;
        }
        var root = (lo + hi) / 2;
        var crest = crestContact(leg, xs, root, a);
        return crest === null ? root : crest;
      }
      prevX = xt;
    }
    return fallback;
  }

  window.UnderseaCable = Object.freeze({
    LEGS: LEGS, buildLeg: buildLeg, depthAt: depthAt, slopeFactor: slopeFactor, slackFor: slackFor,
    catLag: catLag, solveTouchdown: solveTouchdown
  });

  /* ------------------------------------------------------------------ *
   *  DOM
   * ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  var cv = $('sea'), ctx = cv.getContext('2d');
  var mapCv = $('map'), mctx = mapCv.getContext('2d');
  var speedSl = $('speed-slider'), paySl = $('pay-slider');
  var reduceMotion = false;
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotion = mq.matches;
    var onMq = function (e) { reduceMotion = e.matches; };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
  }

  var hudCache = {};
  function setText(id, v) {
    if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; }
  }
  function setStyle(id, prop, v) {
    var key = id + prop;
    if (hudCache[key] !== v) { hudCache[key] = v; $(id).style[prop] = v; }
  }

  /* ------------------------------------------------------------------ *
   *  Game state
   * ------------------------------------------------------------------ */
  var S = {
    state: 'menu', prevState: 'menu', legIdx: 0, score: 0, best: 0, reels: REELS, leg: null,
    xs: 0, xt: 0, v: 0, vT: 0.3, p: 0, pT: 0.315, T: 18, kink: 0, drum: 0, time: 0,
    laid: null, lastCell: -1, good: 0, near: 0, total: 0, streak: 0, overload: 0,
    slack: 0.05, g: 1, slope: 0, holding: false, a: 1, warnKey: '', tick: 0, legScore: 0
  };
  var keys = {};
  var overlayAction = null;
  var rafId = 0, last = 0, acc = 0, stopped = false;

  function loadBest() {
    try {
      var raw = localStorage.getItem(BEST_KEY);
      if (raw) { var v = JSON.parse(raw); if (typeof v === 'number' && v > 0) S.best = v; }
    } catch (e) { S.best = 0; }
  }
  function saveBest() {
    if (S.score > S.best) {
      S.best = S.score;
      try { localStorage.setItem(BEST_KEY, JSON.stringify(S.best)); } catch (e) { /* storage unavailable */ }
    }
  }

  function setStatus(text, cls) {
    var el = $('status-line');
    el.textContent = text;
    el.className = 'status-line' + (cls ? ' ' + cls : '');
  }

  function initLeg(idx) {
    var leg = buildLeg(idx);
    var maxD = 0;
    for (var q = 0; q < leg.n; q++) if (leg.d[q] > maxD) maxD = leg.d[q];
    viewDepth = Math.max(2.0, maxD + 0.5);
    PYK = (CH - SURF - 8) / viewDepth;
    S.legIdx = idx; S.leg = leg;
    S.xs = 0.5; S.xt = 0;
    S.v = 0.3; S.vT = 0.3; S.p = 0.315; S.pT = 0.315;
    S.T = 18; S.kink = 0; S.drum = leg.drum; S.time = 0;
    S.laid = new Float32Array(leg.n); S.laid.fill(NaN);
    S.lastCell = -1; S.good = 0; S.near = 0; S.total = 0; S.streak = 0; S.overload = 0;
    S.slack = 0.05; S.g = 1; S.slope = 0; S.holding = false; S.warnKey = ''; S.legScore = 0;
    speedSl.value = S.vT; paySl.value = S.pT;
    layCell(0);
    S.lastCell = 0;
  }

  /* ------------------------------------------------------------------ *
   *  Overlay and flow
   * ------------------------------------------------------------------ */
  function showOverlay(title, text, stats, label, action) {
    $('ov-title').textContent = title;
    $('ov-text').textContent = text;
    $('ov-stats').textContent = stats || '';
    $('ov-primary').textContent = label;
    overlayAction = action;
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
    var L = S.leg.L;
    showOverlay(
      'Leg ' + (idx + 1) + ' of ' + LEGS.length + ': ' + L.name,
      'Lay ' + L.len + ' km of cable. Watch the seabed ahead and keep slack inside the green window.',
      'Max depth ' + L.deep.toFixed(1) + ' km   Repeaters ' + L.reps + '\nSlack window ' +
        Math.round((SLACK_MID - L.hw) * 100) + ' to ' + Math.round((SLACK_MID + L.hw) * 100) +
        ' percent   Time ' + Math.round(S.leg.tLimit) + ' s',
      'Begin leg',
      function () { S.state = 'playing'; hideOverlay(); setStatus('Cable is paying out. Match the drum to the ship.', ''); }
    );
    setStatus('Leg ' + (idx + 1) + ' briefing.', '');
  }

  function newRun() {
    S.score = 0; S.reels = REELS; S.legIdx = 0;
    briefLeg(0);
  }

  function failLeg(reason) {
    if (S.state !== 'playing') return;
    S.reels--;
    S.holding = false;
    if (S.reels <= 0) {
      saveBest();
      S.state = 'gameover';
      showOverlay('Cable lost', reason + ' No spare reels remain.', 'Final score ' + S.score + '\nBest ' + S.best, 'New run', newRun);
      setStatus(reason + ' Run over.', 'bad');
    } else {
      S.state = 'fail';
      showOverlay('Leg failed', reason, 'Spare reels left ' + S.reels, 'Retry leg', function () { briefLeg(S.legIdx); });
      setStatus(reason, 'bad');
    }
  }

  function completeLeg() {
    var leg = S.leg;
    var quality = S.total > 0 ? (S.good / S.total) * 100 : 0;
    if (quality < PASS_QUALITY) {
      failLeg('Leg rejected: only ' + Math.round(quality) + ' percent of the cable was laid inside the slack window (55 needed).');
      return;
    }
    var doneReps = 0, i;
    for (i = 0; i < leg.reps.length; i++) if (leg.reps[i].state === 'done') doneReps++;
    var timeLeft = Math.max(0, leg.tLimit - S.time);
    var bQ = Math.round(quality * 10), bT = Math.round(timeLeft * 5), bC = Math.round(Math.max(0, S.drum) * 50);
    S.score += bQ + bT + bC;
    saveBest();
    var stats = 'Quality ' + Math.round(quality) + ' percent (+' + bQ + ')\nRepeaters ' + doneReps + ' of ' + leg.reps.length +
      '\nTime left ' + Math.round(timeLeft) + ' s (+' + bT + ')\nSpare cable ' + Math.max(0, S.drum).toFixed(1) + ' km (+' + bC + ')\nScore ' + S.score;
    if (S.legIdx >= LEGS.length - 1) {
      S.state = 'win';
      showOverlay('Transoceanic link complete', 'All twelve legs are laid and tested. The telegraph line is live.', stats + '\nBest ' + S.best, 'Lay again', newRun);
      setStatus('Link complete.', 'good');
    } else {
      S.state = 'legdone';
      showOverlay('Leg ' + (S.legIdx + 1) + ' accepted', LEGS[S.legIdx].name + ' is down.', stats, 'Next leg', function () { briefLeg(S.legIdx + 1); });
      setStatus('Leg accepted.', 'good');
    }
  }

  function pauseGame() {
    if (S.state !== 'playing') return;
    S.state = 'paused';
    S.holding = false;
    showOverlay('Paused', 'The ship holds course. Cable tension is frozen.', '', 'Resume', resumeGame);
  }
  function resumeGame() {
    if (S.state !== 'paused') return;
    S.state = 'playing';
    hideOverlay();
  }

  /* ------------------------------------------------------------------ *
   *  Simulation
   * ------------------------------------------------------------------ */
  function layCell(k) {
    var hw = S.leg.L.hw;
    var dev = Math.abs(S.slack - SLACK_MID);
    S.laid[k] = S.slack;
    S.total++;
    if (dev <= hw) {
      S.good++; S.streak++;
      var pts = Math.round(4 * (1 + Math.min(2, S.streak / 80)));
      S.score += pts; S.legScore += pts;
    } else {
      S.streak = 0;
      if (dev <= hw * 2) { S.near++; S.score += 1; S.legScore += 1; }
    }
  }

  function step(dt) {
    var leg = S.leg, L = leg.L, i;
    S.time += dt;

    // Keyboard held adjustments
    var rate = 0.15 * dt;
    if (keys.up) S.vT += rate;
    if (keys.down) S.vT -= rate;
    if (keys.right) S.pT += rate;
    if (keys.left) S.pT -= rate;
    S.vT = clamp(S.vT, 0, MAXV);
    S.pT = clamp(S.pT, 0, MAXP);

    // Ship has inertia, the drum responds faster
    S.v += clamp(S.vT - S.v, -0.18 * dt, 0.14 * dt);
    S.p += clamp(S.pT - S.p, -0.5 * dt, 0.5 * dt);
    S.xs += S.v * dt;
    S.drum -= S.p * dt;

    // Touchdown point from the catenary
    S.a = 0.5 + 0.03 * S.T;
    var target = solveTouchdown(leg, S.xs - STERN, S.a, S.xt);
    target = clamp(target, 0, S.xs - STERN);
    S.xt += (target - S.xt) * (1 - Math.exp(-dt / 0.35));
    if (S.xt < 0) S.xt = 0;
    var sf = slopeFactor(leg, S.xt);
    S.g = sf.g; S.slope = sf.slope;

    if (S.v > 0.03) S.slack = slackFor(S.p, S.v, S.g);

    // Cells laid under the touchdown point
    var cell = Math.min(leg.n - 1, Math.floor(S.xt / STEP + 1e-6));
    while (S.lastCell < cell) { S.lastCell++; layCell(S.lastCell); }

    // Tension
    var vg = S.v * S.g;
    var deficit = (vg - S.p) / Math.max(vg, 0.3);
    var teq = 20 + 12 * (depthAt(leg, S.xt) / 5) + 22 * Math.pow(S.v / MAXV, 2) + 300 * clamp(deficit, -0.25, 0.5);
    teq = clamp(teq, 5, 160);
    S.T += (teq - S.T) * (1 - Math.exp(-dt / 0.6));
    if (S.T > 100) S.overload += dt; else S.overload = Math.max(0, S.overload - dt * 0.5);

    // Coiling
    var excess = Math.max(0, S.p - vg * (1 + KINK_SLACK));
    if (excess > 0) S.kink += excess * 220 * dt; else S.kink -= 3 * dt;
    S.kink = clamp(S.kink, 0, 100);

    // Repeaters
    var inZoneIdx = -1;
    for (i = 0; i < leg.reps.length; i++) {
      var r = leg.reps[i];
      if (r.state !== 'pending') continue;
      var inZone = S.xs >= r.x - ZONE && S.xs <= r.x + ZONE;
      if (inZone) {
        inZoneIdx = i;
        if (S.holding && S.v <= SPLICE_SPEED && S.T < 85) r.progress += dt / 1.8;
        else r.progress = Math.max(0, r.progress - dt / 1.2);
        if (r.progress >= 1) {
          r.state = 'done'; r.progress = 1;
          S.score += 150; S.legScore += 150;
          setStatus('Repeater ' + (i + 1) + ' spliced and over the stern.', 'good');
        }
      } else if (S.xs > r.x + ZONE) {
        r.state = 'missed';
        S.score = Math.max(0, S.score - 100);
        S.total += 25;
        setStatus('Repeater ' + (i + 1) + ' missed. Unrepeatered span costs quality.', 'bad');
      }
    }
    S.zoneRep = inZoneIdx;

    // Warnings
    var wk = '';
    if (S.T > 80) wk = 'tension';
    else if (S.kink > 45) wk = 'kink';
    else if (S.drum < leg.drum * 0.12 && S.lastCell < leg.n * 0.8) wk = 'drum';
    else if (inZoneIdx >= 0 && S.v > SPLICE_SPEED) wk = 'zone';
    else if (inZoneIdx >= 0) wk = 'splice';
    if (wk !== S.warnKey) {
      S.warnKey = wk;
      if (wk === 'tension') setStatus('Tension is critical. Pay out more cable or slow the ship.', 'warn');
      else if (wk === 'kink') setStatus('Cable is coiling on the seabed. Cut the payout.', 'warn');
      else if (wk === 'drum') setStatus('Drum is nearly empty. You are paying out too much.', 'warn');
      else if (wk === 'zone') setStatus('Repeater zone. Slow to 4 knots, then hold Space.', 'warn');
      else if (wk === 'splice') setStatus('Hold Space to splice the repeater.', '');
    }

    // End conditions
    if (S.T > 118 || S.overload > 0.5) { failLeg('The cable snapped under tension.'); return; }
    if (S.kink >= 100) { failLeg('The cable kinked and hockled on the seabed.'); return; }
    if (S.drum <= 0) { failLeg('The drum ran dry before landfall.'); return; }
    if (S.time > leg.tLimit) { failLeg('Weather closed in. The leg ran out of time.'); return; }
    if (S.xt >= L.len - STEP) { completeLeg(); }
  }

  /* ------------------------------------------------------------------ *
   *  Rendering
   * ------------------------------------------------------------------ */
  var camX = 0;
  function sx(x) { return (x - camX) * PXK; }
  function sy(z) { return SURF + z * PYK; }

  function slackColor(s, hw) {
    var dev = Math.abs(s - SLACK_MID);
    if (dev <= hw) return '#a3e635';
    if (s < SLACK_MID) return dev <= hw * 2 ? '#fbbf24' : '#fb923c';
    return dev <= hw * 2 ? '#fbbf24' : '#f87171';
  }

  function draw() {
    var c = ctx, leg = S.leg, i, px;
    if (!leg) return;
    camX = S.xs - VIEW_BACK;
    var t = performance.now() / 1000;
    var wave = reduceMotion ? 0 : 1;

    // Sky and water
    var sky = c.createLinearGradient(0, 0, 0, SURF);
    sky.addColorStop(0, '#0b1d33'); sky.addColorStop(1, '#16405f');
    c.fillStyle = sky; c.fillRect(0, 0, CW, SURF);
    var water = c.createLinearGradient(0, SURF, 0, CH);
    water.addColorStop(0, '#0e5f87'); water.addColorStop(0.45, '#083552'); water.addColorStop(1, '#020c18');
    c.fillStyle = water; c.fillRect(0, SURF, CW, CH - SURF);

    // Depth guides
    c.font = '11px system-ui, sans-serif'; c.textAlign = 'right';
    for (i = 1; i <= Math.floor(viewDepth); i++) {
      var gy = sy(i);
      c.strokeStyle = 'rgba(148, 197, 230, 0.12)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, gy); c.lineTo(CW, gy); c.stroke();
      c.fillStyle = 'rgba(186, 225, 250, 0.6)';
      c.fillText(i + ' km', CW - 6, gy - 3);
    }

    // Seabed
    var bed = c.createLinearGradient(0, SURF, 0, CH);
    bed.addColorStop(0, '#6b5a3c'); bed.addColorStop(1, '#2a2218');
    c.fillStyle = bed;
    c.beginPath(); c.moveTo(0, CH);
    for (px = 0; px <= CW; px += 3) c.lineTo(px, sy(depthAt(leg, camX + px / PXK)));
    c.lineTo(CW, CH); c.closePath(); c.fill();
    c.strokeStyle = '#a89468'; c.lineWidth = 2;
    c.beginPath();
    for (px = 0; px <= CW; px += 3) {
      var yy = sy(depthAt(leg, camX + px / PXK));
      if (px === 0) c.moveTo(px, yy); else c.lineTo(px, yy);
    }
    c.stroke();

    // Landing stations
    var landings = [[0, 'Landing'], [leg.L.len, 'Landfall']];
    for (i = 0; i < 2; i++) {
      var lx = sx(landings[i][0]);
      if (lx > -40 && lx < CW + 40) {
        var ly = sy(depthAt(leg, landings[i][0]));
        c.fillStyle = '#e2e8f0'; c.fillRect(lx - 1.5, ly - 22, 3, 22);
        c.fillStyle = '#38bdf8'; c.fillRect(lx - 1.5, ly - 22, 14, 8);
        c.fillStyle = '#e2e8f0'; c.textAlign = 'left'; c.fillText(landings[i][1], lx + 4, ly - 26);
      }
    }

    // Laid cable on the seabed
    var k0 = Math.max(0, Math.floor(camX / STEP)), k1 = Math.min(S.lastCell, Math.ceil((camX + CW / PXK) / STEP));
    c.lineWidth = 3; c.lineCap = 'round';
    for (var k = Math.max(1, k0); k <= k1; k++) {
      var s0 = S.laid[k];
      if (s0 !== s0) continue;
      var a0 = k - 1, ax = a0 * STEP, bx = k * STEP;
      var wob = Math.sin(k * 1.1) * clamp(s0, 0, 0.5) * 16;
      var lift = s0 < 0 ? Math.min(10, -s0 * 60) : 0;
      c.strokeStyle = slackColor(s0, leg.L.hw);
      c.beginPath();
      c.moveTo(sx(ax), sy(depthAt(leg, ax)) - 2 - lift - Math.sin(a0 * 1.1) * clamp(s0, 0, 0.5) * 16);
      c.lineTo(sx(bx), sy(depthAt(leg, bx)) - 2 - lift - wob);
      c.stroke();
    }

    // Surface
    c.strokeStyle = 'rgba(190, 230, 255, 0.7)'; c.lineWidth = 2;
    c.beginPath();
    for (px = 0; px <= CW; px += 8) {
      var wy = SURF + wave * Math.sin(px * 0.045 + t * 2.2) * 2;
      if (px === 0) c.moveTo(px, wy); else c.lineTo(px, wy);
    }
    c.stroke();

    // Repeater zones
    for (i = 0; i < leg.reps.length; i++) {
      var r = leg.reps[i];
      var zx0 = sx(r.x - ZONE), zx1 = sx(r.x + ZONE);
      if (zx1 < -20 || zx0 > CW + 20) continue;
      var col = r.state === 'done' ? '163, 230, 53' : (r.state === 'missed' ? '248, 113, 113' : '251, 191, 36');
      c.fillStyle = 'rgba(' + col + ', 0.22)'; c.fillRect(zx0, SURF - 10, zx1 - zx0, 24);
      c.strokeStyle = 'rgba(' + col + ', 0.9)'; c.lineWidth = 1.5; c.strokeRect(zx0, SURF - 10, zx1 - zx0, 24);
      var mx = sx(r.x);
      c.fillStyle = 'rgb(' + col + ')';
      c.beginPath(); c.moveTo(mx, SURF - 34); c.lineTo(mx + 9, SURF - 24); c.lineTo(mx, SURF - 14); c.lineTo(mx - 9, SURF - 24); c.closePath(); c.fill();
      c.fillStyle = '#021019'; c.textAlign = 'center'; c.font = 'bold 10px system-ui, sans-serif';
      c.fillText('R' + (i + 1), mx, SURF - 21);
      if (r.state === 'pending' && r.progress > 0) {
        c.fillStyle = 'rgba(0, 0, 0, 0.5)'; c.fillRect(mx - 24, SURF - 46, 48, 7);
        c.fillStyle = '#fbbf24'; c.fillRect(mx - 24, SURF - 46, 48 * r.progress, 7);
      }
    }

    // Suspended cable
    var xStern = S.xs - STERN;
    var zt = depthAt(leg, S.xt), U = xStern - S.xt;
    var hEnd = catHeight(Math.max(U, 0.001), S.a);
    var tens = clamp(S.T / 100, 0, 1);
    c.strokeStyle = tens > 0.8 ? '#f87171' : (tens > 0.55 ? '#fbbf24' : '#e0f2fe');
    c.lineWidth = 3;
    c.beginPath();
    for (i = 0; i <= 40; i++) {
      var uu = U * i / 40;
      var zc = zt - (zt / Math.max(hEnd, 1e-6)) * catHeight(uu, S.a);
      var cxp = sx(S.xt + uu), cyp = sy(zc);
      if (i === 0) c.moveTo(cxp, cyp); else c.lineTo(cxp, cyp);
    }
    c.stroke();

    // Touchdown point
    c.fillStyle = '#fff'; c.beginPath(); c.arc(sx(S.xt), sy(zt) - 2, 5, 0, 6.283); c.fill();
    c.strokeStyle = '#38bdf8'; c.lineWidth = 2; c.beginPath(); c.arc(sx(S.xt), sy(zt) - 2, 9, 0, 6.283); c.stroke();

    // Ship
    var shx = sx(S.xs), bob = wave * Math.sin(t * 1.8) * 2;
    var shy = SURF - 4 + bob;
    c.save(); c.translate(shx, shy);
    c.rotate(wave * Math.sin(t * 1.3) * 0.015);
    c.fillStyle = '#e2e8f0';
    c.beginPath(); c.moveTo(-40, -10); c.lineTo(46, -10); c.lineTo(36, 12); c.lineTo(-34, 12); c.closePath(); c.fill();
    c.fillStyle = '#1e3a5f'; c.fillRect(-38, 4, 74, 4);
    c.fillStyle = '#cbd5e1'; c.fillRect(8, -26, 22, 16);
    c.fillStyle = '#38bdf8'; c.fillRect(12, -22, 5, 5); c.fillRect(21, -22, 5, 5);
    c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(-24, -16, 8, 0, 6.283); c.fill();
    c.strokeStyle = '#78350f'; c.lineWidth = 2; c.beginPath(); c.arc(-24, -16, 8, 0, 6.283); c.stroke();
    c.strokeStyle = '#94a3b8'; c.lineWidth = 2; c.beginPath(); c.moveTo(-40, -10); c.lineTo(-48, -26); c.lineTo(-46, 6); c.stroke();
    c.restore();

    // Cable lead from the stern to the water
    c.strokeStyle = '#e0f2fe'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(shx - STERN * PXK, shy + 2); c.lineTo(shx - STERN * PXK, SURF + 2); c.stroke();

    drawMap();
  }

  function drawMap() {
    var c = mctx, leg = S.leg, W = 960, H = 64, pad = 10;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#031525'; c.fillRect(0, 0, W, H);
    var len = leg.L.len;
    function mxp(x) { return pad + clamp(x / len, 0, 1) * (W - 2 * pad); }
    function myp(z) { return 6 + (z / DEPTH_MAX) * (H - 12); }
    c.fillStyle = '#4a3d29';
    c.beginPath(); c.moveTo(mxp(0), H);
    for (var k = 0; k < leg.n; k += 2) c.lineTo(mxp(k * STEP), myp(leg.d[k]));
    c.lineTo(mxp(len), H); c.closePath(); c.fill();
    c.lineWidth = 3;
    for (var j = 1; j <= S.lastCell; j += 2) {
      var s = S.laid[j];
      if (s !== s) continue;
      c.strokeStyle = slackColor(s, leg.L.hw);
      c.beginPath(); c.moveTo(mxp((j - 1) * STEP), myp(leg.d[j - 1]) - 1); c.lineTo(mxp(j * STEP), myp(leg.d[j]) - 1); c.stroke();
    }
    for (var i = 0; i < leg.reps.length; i++) {
      var r = leg.reps[i], rx = mxp(r.x);
      c.fillStyle = r.state === 'done' ? '#a3e635' : (r.state === 'missed' ? '#f87171' : '#fbbf24');
      c.beginPath(); c.moveTo(rx, 2); c.lineTo(rx + 5, 8); c.lineTo(rx, 14); c.lineTo(rx - 5, 8); c.closePath(); c.fill();
    }
    var shx = mxp(S.xs);
    c.fillStyle = '#fff'; c.fillRect(shx - 2, 0, 4, 12);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(shx, 12); c.lineTo(shx, H); c.stroke();
  }

  function updateHud() {
    var leg = S.leg;
    setText('hud-leg', (S.legIdx + 1) + '/' + LEGS.length);
    setText('hud-score', String(S.score));
    setText('hud-best', String(Math.max(S.best, S.score)));
    setText('hud-reels', String(S.reels));
    setText('hud-time', String(Math.max(0, Math.ceil(leg.tLimit - S.time))));
    setText('speed-read', (S.v * KN).toFixed(1) + ' kn');
    setText('pay-read', (S.p * KN).toFixed(1) + ' kn');
    if (parseFloat(speedSl.value) !== S.vT) speedSl.value = S.vT;
    if (parseFloat(paySl.value) !== S.pT) paySl.value = S.pT;

    var tgt = clamp(S.v * S.g * (1 + SLACK_MID), 0, MAXP);
    setStyle('pay-tick', 'left', 'calc(8px + (100% - 16px) * ' + (tgt / MAXP).toFixed(4) + ')');

    var sl = S.slack, lowEdge = -0.2, span = 0.6, hw = leg.L.hw;
    setText('slack-read', S.v > 0.03 ? ((sl >= 0 ? '+' : '') + (sl * 100).toFixed(1) + '%') : '--');
    setStyle('slack-needle', 'left', (clamp((sl - lowEdge) / span, 0, 1) * 100).toFixed(1) + '%');
    setStyle('slack-win', 'left', (((SLACK_MID - hw) - lowEdge) / span * 100).toFixed(1) + '%');
    setStyle('slack-win', 'width', (2 * hw / span * 100).toFixed(1) + '%');
    setText('tension-read', Math.round(S.T) + ' / 100');
    setStyle('tension-fill', 'width', clamp(S.T, 0, 100).toFixed(1) + '%');
    setText('kink-read', Math.round(S.kink) + '%');
    setStyle('kink-fill', 'width', S.kink.toFixed(1) + '%');
    setText('drum-read', Math.max(0, S.drum).toFixed(1) + ' km');
    setStyle('drum-fill', 'width', clamp(S.drum / leg.drum, 0, 1) * 100 + '%');
    var zr = S.zoneRep >= 0 && S.zoneRep !== undefined ? leg.reps[S.zoneRep] : null;
    setText('splice-read', zr ? Math.round(zr.progress * 100) + '%' : 'no zone');
    setStyle('splice-fill', 'width', (zr ? zr.progress * 100 : 0).toFixed(1) + '%');
    var deg = Math.round(Math.atan(Math.abs(S.slope)) * 57.2958);
    setText('slope-read', deg < 2 ? 'flat' : (S.slope > 0 ? 'down ' : 'up ') + deg + ' deg');
    setStyle('slope-fill', 'width', clamp(deg / 60, 0, 1) * 100 + '%');
  }

  /* ------------------------------------------------------------------ *
   *  Loop
   * ------------------------------------------------------------------ */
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
  var KEYMAP = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowRight: 'right', d: 'right', D: 'right', ArrowLeft: 'left', a: 'left', A: 'left'
  };

  function openHelp() {
    if (S.state === 'playing') pauseGame();
    $('help-modal').classList.remove('hidden');
    $('help-done').focus({ preventScroll: true });
  }
  function closeHelp() {
    $('help-modal').classList.add('hidden');
    if (S.state === 'paused') resumeGame();
  }

  window.addEventListener('keydown', function (e) {
    var helpOpen = !$('help-modal').classList.contains('hidden');
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (helpOpen) {
      if (e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); closeHelp(); }
      return;
    }
    var m = KEYMAP[e.key];
    if (m) { keys[m] = true; e.preventDefault(); return; }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (S.state === 'playing') S.holding = true;
      else if (!e.repeat && overlayAction) overlayAction();
      return;
    }
    if (e.key === 'Enter') {
      if (S.state !== 'playing' && overlayAction && document.activeElement && document.activeElement.tagName !== 'BUTTON') overlayAction();
      return;
    }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame();
    } else if (e.key === 'r' || e.key === 'R') { newRun(); }
    else if (e.key === 'h' || e.key === 'H') { openHelp(); }
  });
  window.addEventListener('keyup', function (e) {
    var m = KEYMAP[e.key];
    if (m) keys[m] = false;
    if (e.key === ' ' || e.code === 'Space') S.holding = false;
  });
  window.addEventListener('blur', function () { keys = {}; S.holding = false; if (S.state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && S.state === 'playing') pauseGame(); });

  speedSl.addEventListener('input', function () { S.vT = clamp(parseFloat(speedSl.value) || 0, 0, MAXV); });
  paySl.addEventListener('input', function () { S.pT = clamp(parseFloat(paySl.value) || 0, 0, MAXP); });

  var spliceBtn = $('splice-btn');
  spliceBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (spliceBtn.setPointerCapture) { try { spliceBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    if (S.state === 'playing') { S.holding = true; spliceBtn.classList.add('held'); }
  });
  function releaseSplice() { S.holding = false; spliceBtn.classList.remove('held'); }
  spliceBtn.addEventListener('pointerup', releaseSplice);
  spliceBtn.addEventListener('pointercancel', releaseSplice);
  spliceBtn.addEventListener('lostpointercapture', releaseSplice);
  spliceBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  spliceBtn.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });

  $('ov-primary').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-help').addEventListener('click', openHelp);
  $('help-btn').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
  $('help-done').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', function () { if (S.state === 'playing') pauseGame(); else if (S.state === 'paused') resumeGame(); });
  $('restart-btn').addEventListener('click', newRun);

  /* ------------------------------------------------------------------ *
   *  Boot
   * ------------------------------------------------------------------ */
  function boot() {
    loadBest();
    initLeg(0);
    S.state = 'menu';
    showOverlay(
      'Undersea Cable',
      'Lay twelve transoceanic legs. Match the stern drum payout to ship speed and the seabed slope, splice the repeaters and keep tension under 100.',
      'Press H any time for the full rules.',
      'Start laying',
      function () { newRun(); }
    );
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
