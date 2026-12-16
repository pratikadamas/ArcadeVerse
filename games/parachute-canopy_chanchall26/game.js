/* Parachute Canopy - staged opening shock, wind-shear layers and a toggle flare.
   Plan view: x runs east, y runs north. Headings are compass bearings in radians. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ physics */
  var G0 = 9.81;
  var K_BODY = G0 / (55 * 55);      // freefall drag: terminal speed 55 m/s
  var K_REEF = G0 / (16 * 16);      // reefed canopy: terminal speed 16 m/s
  var K_FULL = G0 / (5.2 * 5.2);    // full canopy: terminal speed 5.2 m/s
  var TAU_REEF = 1.1;               // inflation lag, reefed stage (s)
  var TAU_FULL = 0.7;               // inflation lag, full stage (s)
  var AAD_ALT = 220;                // automatic activation altitude (m)
  var STEP = 1 / 120;
  var DEG = Math.PI / 180;

  function L(top, dir, spd) { return { top: top, dir: dir, spd: spd }; }
  var INF = 99999;

  var MISSIONS = [
    { name: 'Training Field', brief: 'Light breeze, wide ring. Learn the two-stage opening and the flare.',
      jumpAlt: 1200, off: [250, 200], winds: [L(INF, 90, 2)], zoneR: 70, turb: 0.2, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 40 },
    { name: 'Orchard Strip', brief: 'A low breeze from the north under a steady easterly.',
      jumpAlt: 1300, off: [450, 320], winds: [L(150, 0, 3), L(INF, 90, 4)], zoneR: 60, turb: 0.4, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 120 },
    { name: 'Cross-Valley', brief: 'Three layers. The wind veers as you descend.',
      jumpAlt: 1400, off: [550, 30], winds: [L(120, 270, 3), L(350, 20, 5), L(INF, 90, 6)], zoneR: 55, turb: 0.5, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 200 },
    { name: 'Low Opening', brief: 'A short jump. You have little altitude to waste before opening.',
      jumpAlt: 800, off: [350, 120], winds: [L(100, 180, 3), L(INF, 250, 5)], zoneR: 55, turb: 0.4, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 300 },
    { name: 'Harbor Gusts', brief: 'Gusty air and a stiff layer at the middle altitudes.',
      jumpAlt: 1500, off: [650, 250], winds: [L(100, 90, 4), L(300, 180, 6), L(INF, 270, 6)], zoneR: 48, turb: 1.0, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 10 },
    { name: 'Ridge Shear', brief: 'A violent shear between 80 and 450 m. Watch the ground track.',
      jumpAlt: 1600, off: [700, 60], winds: [L(80, 0, 2), L(200, 90, 7), L(450, 180, 5), L(INF, 270, 8)], zoneR: 45, turb: 0.8, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 90 },
    { name: 'Heavy Load', brief: 'A cargo canopy: faster and sinks harder, and it tolerates less shock.',
      jumpAlt: 1400, off: [600, 300], winds: [L(150, 45, 4), L(INF, 225, 5)], zoneR: 42, turb: 0.6, gDamage: 5.5, gFail: 8.5, u0: 14, w0: 5.5, head: 200 },
    { name: 'Pocket Field', brief: 'Small field, gusty crosswinds near the ground.',
      jumpAlt: 1500, off: [500, 180], winds: [L(120, 270, 5), L(300, 0, 7), L(INF, 90, 8)], zoneR: 36, turb: 1.2, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 330 },
    { name: 'Squall Line', brief: 'Four shear layers and rough air. Plan every leg.',
      jumpAlt: 1700, off: [800, 100], winds: [L(60, 200, 6), L(200, 290, 9), L(500, 20, 7), L(INF, 110, 9)], zoneR: 34, turb: 1.6, gDamage: 6.5, gFail: 10, u0: 12, w0: 4.5, head: 150 },
    { name: 'Rooftop Pad', brief: 'A tight pad and a fragile canopy rating.',
      jumpAlt: 1100, off: [450, 330], winds: [L(100, 90, 3), L(260, 0, 8), L(INF, 270, 6)], zoneR: 28, turb: 0.9, gDamage: 5, gFail: 8, u0: 12, w0: 4.5, head: 60 },
    { name: 'Mesa Top', brief: 'Heavy canopy, strong layered wind and a long walk from the exit point.',
      jumpAlt: 1800, off: [900, 150], winds: [L(90, 315, 7), L(250, 45, 8), L(600, 135, 7), L(INF, 225, 10)], zoneR: 26, turb: 1.5, gDamage: 5.5, gFail: 8.5, u0: 14, w0: 5.5, head: 270 },
    { name: 'Needle Landing', brief: 'The smallest ring, the roughest air and a delicate canopy.',
      jumpAlt: 1600, off: [750, 260], winds: [L(70, 160, 5), L(180, 250, 8), L(400, 340, 8), L(INF, 70, 10)], zoneR: 22, turb: 1.8, gDamage: 5, gFail: 8, u0: 12, w0: 4.5, head: 180 }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function layerIndex(m, alt) {
    for (var i = 0; i < m.winds.length; i++) { if (alt < m.winds[i].top) return i; }
    return m.winds.length - 1;
  }
  function windAt(m, alt, t) {
    var lay = m.winds[layerIndex(m, alt)];
    var gust = m.turb * (Math.sin(t * 1.7 + alt * 0.05) + 0.6 * Math.sin(t * 0.63 + 2.1));
    var spd = Math.max(0, lay.spd + gust);
    return { x: Math.sin(lay.dir * DEG) * spd, y: Math.cos(lay.dir * DEG) * spd, spd: spd, dir: lay.dir };
  }

  function createSim(m) {
    var b = m.off[1] * DEG;
    return {
      m: m, t: 0, phase: 'fall', stage: 0, aad: false,
      x: Math.sin(b) * m.off[0], y: Math.cos(b) * m.off[0], alt: m.jumpAlt,
      vz: 0, hx: 0, hy: 0, kc: 0, n: 1, peak: 1,
      psi: m.head * DEG, u: 0, w: 0, bL: 0, bR: 0, damaged: false,
      deployAlt: null, openAlt: null, result: null, msg: '', trail: []
    };
  }

  function deploy(s) {
    if (s.phase !== 'fall') { return false; }
    if (s.stage === 0) { s.stage = 1; s.deployAlt = s.alt; s.msg = 'Stage 1: reefed canopy'; return true; }
    if (s.stage === 1) { s.stage = 2; s.msg = 'Stage 2: reefing lines released'; return true; }
    return false;
  }

  function finish(s, kind, text) {
    var m = s.m, dist = Math.hypot(s.x, s.y);
    var gs = 0;
    var ts = 0;
    if (s.phase === 'fly') {
      var wd = windAt(m, 0, s.t);
      gs = Math.hypot(Math.sin(s.psi) * s.u + wd.x, Math.cos(s.psi) * s.u + wd.y);
      ts = Math.hypot(Math.max(0, s.w), 0.15 * gs);
    } else { ts = Math.max(0, s.vz); }
    var res = { kind: kind, text: text, dist: dist, touch: ts, sink: Math.max(0, s.phase === 'fly' ? s.w : s.vz), gs: gs, peak: s.peak,
      deployAlt: s.deployAlt, damaged: s.damaged, ok: false, score: 0, stars: 0, acc: 0, soft: 0, gentle: 0 };
    if (kind === 'land') {
      res.acc = dist < 0.25 * m.zoneR ? 500 : (dist < 0.5 * m.zoneR ? 350 : (dist <= m.zoneR ? 200 : 50));
      if (ts <= 3.2) { res.soft = 300; res.text = 'Stand-up landing'; }
      else if (ts <= 5) { res.soft = 150; res.text = 'Firm landing'; }
      else if (ts <= 7.5) { res.soft = 30; res.text = 'Hard landing, you rolled it out'; }
      else { res.kind = 'crash'; res.text = 'Hard impact, the touchdown was too fast'; }
      if (res.kind === 'land') {
        res.gentle = s.peak <= 4 ? 150 : (!s.damaged ? 60 : 0);
        res.score = res.acc + res.soft + res.gentle;
        res.ok = dist <= m.zoneR;
        if (!res.ok) { res.text += ', but outside the outer ring'; }
        res.stars = res.ok ? (res.score >= 850 ? 3 : (res.score >= 650 ? 2 : 1)) : 0;
      }
    }
    s.phase = 'done';
    s.result = res;
    return res;
  }

  function step(s, inp, dt) {
    if (s.phase === 'done') { return; }
    var m = s.m;
    s.t += dt;
    var wd = windAt(m, s.alt, s.t);

    if (s.phase === 'fall') {
      if (s.alt < AAD_ALT && s.stage < 2) { s.stage = 2; s.aad = true; if (s.deployAlt === null) { s.deployAlt = s.alt; } s.msg = 'Automatic device fired the full canopy'; }
      var kt = s.stage === 0 ? 0 : (s.stage === 1 ? K_REEF : K_FULL);
      var tau = s.stage === 2 ? TAU_FULL : TAU_REEF;
      if (s.stage > 0) { s.kc += (kt - s.kc) * (1 - Math.exp(-dt / tau)); }
      var k = K_BODY + s.kc;
      s.vz += (G0 - k * s.vz * s.vz) * dt;
      s.n = k * s.vz * s.vz / G0;
      if (s.stage > 0 && s.n > s.peak) { s.peak = s.n; }
      var trk = s.stage === 0 ? 11 : 0;
      var tx = (inp.steer || 0) * trk;
      var ty = (inp.brake ? 0.6 : 0) * trk;
      s.hx += (wd.x + tx - s.hx) * (1 - Math.exp(-dt / 2.4));
      s.hy += (wd.y + ty - s.hy) * (1 - Math.exp(-dt / 2.4));
      s.x += s.hx * dt; s.y += s.hy * dt; s.alt -= s.vz * dt;
      if (s.stage > 0 && s.peak > m.gFail) { finish(s, 'fail', 'Canopy failure: the opening shock tore the lines'); return; }
      if (s.stage === 2 && s.kc > 0.9 * K_FULL && s.vz < 8) {
        s.phase = 'fly'; s.openAlt = s.alt;
        s.u = 0.35 * m.u0; s.w = s.vz; s.bL = 0; s.bR = 0;
        if (s.peak > m.gDamage) { s.damaged = true; s.msg = 'Canopy damaged by the opening shock'; } else { s.msg = 'Canopy open, steer to the target'; }
      }
      if (s.alt <= 0) { s.alt = 0; finish(s, 'crash', s.stage === 0 ? 'No canopy: you hit the ground in freefall' : 'The canopy was not open in time'); }
      return;
    }

    /* canopy flight */
    var u0 = m.u0 * (s.damaged ? 0.88 : 1), w0 = m.w0 * (s.damaged ? 1.2 : 1);
    var rate = 1.3 * dt;
    var tL = Math.max(inp.steer < 0 ? 0.85 : 0, inp.brake ? 0.45 : 0, inp.flare ? 0.75 : 0);
    var tR = Math.max(inp.steer > 0 ? 0.85 : 0, inp.brake ? 0.45 : 0, inp.flare ? 0.75 : 0);
    s.bL += clamp(tL - s.bL, -rate * 1.6, rate);
    s.bR += clamp(tR - s.bR, -rate * 1.6, rate);
    var b = (s.bL + s.bR) / 2;
    var turn = s.bR - s.bL;
    s.psi += turn * 48 * DEG * (s.u / u0) * dt;
    var uss = u0 * (1 - 0.5 * b);
    s.u += (uss - s.u) * (1 - Math.exp(-dt / 1.8));
    var cl = b < 0.8 ? 1 + 1.6 * b : 2.28 * (1 - clamp((b - 0.8) / 0.2, 0, 1) * 0.65);
    var lf = (s.u / u0) * (s.u / u0) * cl;
    var weq = clamp(w0 + 7 * (1 - lf) + 2 * Math.abs(turn), -1.2, 12);
    s.w += (weq - s.w) * (1 - Math.exp(-dt / 0.5));
    s.n = 1 + Math.max(0, (weq - s.w)) * 0.02;
    var vx = Math.sin(s.psi) * s.u + wd.x, vy = Math.cos(s.psi) * s.u + wd.y;
    s.x += vx * dt; s.y += vy * dt; s.alt -= s.w * dt;
    s.gs = Math.hypot(vx, vy);
    if (s.alt <= 0) { s.alt = 0; finish(s, 'land', ''); }
  }

  /* A simple pilot used to prove each drop-zone can be cleared. */
  function autopilot(s, cfg) {
    var m = s.m, inp = { steer: 0, brake: false, flare: false, deploy: false };
    cfg = cfg || {};
    if (s.phase === 'fall') {
      var openAt = cfg.openAlt || Math.min(m.jumpAlt - 250, 950);
      if (s.stage === 0 && s.alt < openAt) { inp.deploy = true; }
      if (s.stage === 1 && s.vz < 19) { inp.deploy = true; }
      if (s.stage === 0) { inp.steer = 0; }
      return inp;
    }
    if (s.phase !== 'fly') { return inp; }
    var wd = windAt(m, s.alt, s.t);
    var u = s.u > 0.6 * m.u0 ? m.u0 : s.u;
    var dist = Math.hypot(s.x, s.y);
    var tx = -s.x / (dist || 1), ty = -s.y / (dist || 1);
    var ax = tx * u - wd.x * 0.9, ay = ty * u - wd.y * 0.9;
    var want = Math.atan2(ax, ay);
    var spiral = dist < (cfg.spiralR || 40) && s.alt > (cfg.flareAlt || 5) + 40;
    if (spiral) { inp.steer = 1; } else {
      var d = want - s.psi;
      while (d > Math.PI) { d -= 2 * Math.PI; }
      while (d < -Math.PI) { d += 2 * Math.PI; }
      inp.steer = Math.abs(d) < 0.04 ? 0 : (d > 0 ? 1 : -1);
    }
    if (s.alt < (cfg.flareAlt || 5)) { inp.flare = true; inp.steer = 0; }
    return inp;
  }

  function runAuto(idx, cfg) {
    var s = createSim(MISSIONS[idx]), guard = 0;
    while (s.phase !== 'done' && guard++ < 400000) {
      var inp = autopilot(s, cfg);
      if (inp.deploy) { deploy(s); }
      step(s, inp, STEP);
    }
    return s.result;
  }

  root.ParachuteCanopy = { MISSIONS: MISSIONS, createSim: createSim, step: step, deploy: deploy, windAt: windAt, layerIndex: layerIndex,
    autopilot: autopilot, runAuto: runAuto, STEP: STEP, AAD_ALT: AAD_ALT };

  if (typeof document === 'undefined' || !document.getElementById('game-canvas')) { return; }

  /* ----------------------------------------------------------------------- UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var stage = $('stage');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'parachuteCanopyProgressV1';
  var progress = { unlocked: 1, stars: [] };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var p = JSON.parse(raw); if (p && typeof p.unlocked === 'number') { progress = { unlocked: clamp(p.unlocked | 0, 1, MISSIONS.length), stars: Array.isArray(p.stars) ? p.stars : [] }; } }
  } catch (e) { progress = { unlocked: 1, stars: [] }; }
  function save() { try { window.localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ } }

  var W = 640, H = 400, DPR = 1;
  var state = 'menu', cur = 0, sim = null, held = { left: false, right: false, brake: false, flare: false };
  var cam = { x: 0, y: 0, s: 0.3 };
  var bannerT = 0, lastT = 0, resizeTimer = 0;

  function resize() {
    var r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(280, Math.round(r.width)); H = Math.max(220, Math.round(r.height));
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function debounceResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 80); }
  window.addEventListener('resize', debounceResize);

  function setStatus(t) { $('status').textContent = t; }
  function showBanner(t, cls) {
    var b = $('banner'); b.textContent = t; b.className = 'banner ' + (cls || ''); bannerT = 2.6;
  }
  var STAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"></polygon></svg>';
  function starsHtml(n) { var h = '<span class="stars" aria-label="' + n + ' of 3 stars">'; for (var i = 0; i < 3; i++) { h += i < n ? STAR : STAR.replace('<svg ', '<svg class="off" '); } return h + '</span>'; }

  function overlay(title, desc, bodyHtml, buttons, cls) {
    $('ov-title').textContent = title; $('ov-title').className = 'overlay-title ' + (cls || '');
    $('ov-desc').textContent = desc; $('ov-body').innerHTML = bodyHtml || '';
    var row = $('ov-btns'); row.innerHTML = '';
    buttons.forEach(function (b, i) {
      var el = document.createElement('button'); el.type = 'button';
      el.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-secondary'); el.textContent = b.label;
      el.addEventListener('click', b.fn); row.appendChild(el); if (i === 0) { setTimeout(function () { el.focus(); }, 0); }
    });
    $('overlay').classList.remove('hidden');
  }
  function closeOverlay() { $('overlay').classList.add('hidden'); }

  function showMenu() {
    state = 'menu';
    var h = '<div class="level-grid">';
    MISSIONS.forEach(function (m, i) {
      var open = i < progress.unlocked;
      h += '<button type="button" class="chip-btn" data-i="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Drop-zone ' + (i + 1) + ', ' + m.name + (open ? '' : ', locked') + '">' + (i + 1) + '<small>' + m.name + '</small>' + starsHtml(progress.stars[i] || 0) + '</button>';
    });
    overlay('Choose a drop-zone', 'Clear a zone to unlock the next one. Twelve zones, each with its own wind layers.', h + '</div>', [{ label: 'Resume zone ' + (cur + 1), primary: true, fn: function () { briefing(cur); } }]);
    Array.prototype.forEach.call($('ov-body').querySelectorAll('.chip-btn'), function (b) {
      b.addEventListener('click', function () { briefing(+b.getAttribute('data-i')); });
    });
  }

  function briefing(i) {
    cur = i; sim = createSim(MISSIONS[i]); state = 'brief'; updateHud(); fitCamera(true);
    var m = MISSIONS[i];
    var rows = '<div class="stat-list"><div class="stat-row"><span>Exit altitude</span><strong>' + m.jumpAlt + ' m</strong></div>' +
      '<div class="stat-row"><span>Outer ring radius</span><strong>' + m.zoneR + ' m</strong></div>' +
      '<div class="stat-row"><span>Exit point to target</span><strong>' + m.off[0] + ' m</strong></div>' +
      '<div class="stat-row"><span>Wind layers</span><strong>' + m.winds.length + '</strong></div>' +
      '<div class="stat-row"><span>Canopy damaged / fails at</span><strong>' + m.gDamage + ' / ' + m.gFail + ' g</strong></div></div>';
    overlay('Zone ' + (i + 1) + ': ' + m.name, m.brief, rows, [
      { label: 'Jump', primary: true, fn: startJump }, { label: 'Zone list', fn: showMenu }, { label: 'How to play', fn: openHelp }]);
    setStatus('Zone ' + (i + 1) + ' briefing.');
  }

  function startJump() {
    sim = createSim(MISSIONS[cur]); closeOverlay(); state = 'play'; bannerT = 0; $('banner').classList.add('hidden');
    cam.s = 0.2; fitCamera(true); setStatus('Freefall. Press Space for stage 1 when you are ready to open.'); $('action-btn').textContent = 'Deploy';
  }

  function openHelp() { $('help-modal').classList.remove('hidden'); $('help-ok').focus(); helpPrev = state; if (state === 'play') { state = 'paused'; } }
  var helpPrev = 'play';
  function closeHelp() { $('help-modal').classList.add('hidden'); if (helpPrev === 'play' && state === 'paused') { state = 'play'; lastT = performance.now(); } }

  function togglePause() {
    if (state === 'play') { state = 'paused'; overlay('Paused', 'The jump is on hold.', '', [{ label: 'Resume', primary: true, fn: togglePause }, { label: 'Zone list', fn: showMenu }]); }
    else if (state === 'paused') { closeOverlay(); state = 'play'; lastT = performance.now(); }
  }

  function onResult(res) {
    state = 'result';
    var m = sim.m, idx = cur, cls = res.kind === 'land' && res.ok ? 'good' : 'bad';
    var title = res.kind === 'land' ? (res.ok ? 'Zone cleared' : 'Missed the zone') : (res.kind === 'fail' ? 'Canopy failure' : 'Crash');
    var rows = '<div class="stat-list"><div class="stat-row"><span>Result</span><strong>' + res.text + '</strong></div>';
    if (res.kind === 'land') {
      rows += '<div class="stat-row"><span>Distance to centre</span><strong>' + res.dist.toFixed(1) + ' m</strong></div>' +
        '<div class="stat-row"><span>Touchdown speed</span><strong>' + res.touch.toFixed(1) + ' m/s</strong></div>' +
        '<div class="stat-row"><span>Peak opening shock</span><strong>' + res.peak.toFixed(1) + ' g</strong></div>' +
        '<div class="stat-row"><span>Accuracy / softness / gentle opening</span><strong>' + res.acc + ' / ' + res.soft + ' / ' + res.gentle + '</strong></div>' +
        '<div class="stat-row"><span>Score</span><strong>' + res.score + '</strong></div><div class="stat-row"><span>Rating</span>' + starsHtml(res.stars) + '</div>';
    } else { rows += '<div class="stat-row"><span>Peak opening shock</span><strong>' + res.peak.toFixed(1) + ' g</strong></div>'; }
    rows += '</div>';
    var btns = [];
    if (res.ok) {
      progress.stars[idx] = Math.max(progress.stars[idx] || 0, res.stars);
      progress.unlocked = Math.max(progress.unlocked, Math.min(MISSIONS.length, idx + 2)); save();
      if (idx + 1 < MISSIONS.length) { btns.push({ label: 'Next zone', primary: true, fn: function () { briefing(idx + 1); } }); }
      btns.push({ label: 'Jump again', primary: btns.length === 0, fn: function () { briefing(idx); } });
    } else { btns.push({ label: 'Try again', primary: true, fn: function () { briefing(idx); } }); }
    btns.push({ label: 'Zone list', fn: showMenu });
    overlay(title, m.name, rows, btns, cls);
    setStatus(title + '. ' + res.text + '.');
    updateHud();
  }

  /* ---- input */
  var KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'brake', KeyW: 'brake', ArrowDown: 'flare', KeyS: 'flare' };
  function doAction() {
    if (state !== 'play' || !sim) { return; }
    if (sim.phase === 'fall') {
      if (deploy(sim)) { setStatus(sim.msg + '.'); showBanner(sim.stage === 1 ? 'Stage 1: reefed' : 'Stage 2: full canopy', 'good'); }
      $('action-btn').textContent = sim.stage === 0 ? 'Deploy' : (sim.stage === 1 ? 'Release' : 'Opening');
    }
  }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) { return; }
    var modalOpen = !$('help-modal').classList.contains('hidden');
    if (e.code === 'Escape') { if (modalOpen) { closeHelp(); } else if (state === 'play' || state === 'paused') { togglePause(); } return; }
    if (modalOpen) { return; }
    if (state === 'play') {
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { if (sim.phase === 'fall') { doAction(); } } held.flare = held.flare || sim.phase === 'fly'; return; }
      if (KEYMAP[e.code]) { e.preventDefault(); held[KEYMAP[e.code]] = true; return; }
    }
    if (e.repeat) { return; }
    if (e.code === 'KeyP') { togglePause(); } else if (e.code === 'KeyR') { if (state !== 'menu') { briefing(cur); } } else if (e.code === 'KeyH') { openHelp(); } else if (e.code === 'KeyL') { showMenu(); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space') { held.flare = false; }
    if (KEYMAP[e.code]) { held[KEYMAP[e.code]] = false; }
  });
  window.addEventListener('blur', function () { held.left = held.right = held.brake = held.flare = false; });

  Array.prototype.forEach.call(document.querySelectorAll('.pad-btn'), function (b) {
    var k = b.getAttribute('data-key');
    function down(e) { e.preventDefault(); b.classList.add('on'); if (k === 'action') { if (state === 'play' && sim.phase === 'fall') { doAction(); } else { held.flare = true; } } else { held[k] = true; } }
    function up(e) { if (e) { e.preventDefault(); } b.classList.remove('on'); if (k === 'action') { held.flare = false; } else { held[k] = false; } }
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp); $('help-ok').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', togglePause);
  $('restart-btn').addEventListener('click', function () { if (state !== 'menu') { briefing(cur); } });
  $('menu-btn').addEventListener('click', function () { if (state === 'play') { state = 'paused'; } showMenu(); });

  /* ---- camera and drawing */
  function fitCamera(snap) {
    var dx = sim.x, dy = sim.y, d = Math.max(Math.abs(dx), Math.abs(dy));
    var mapW = W - ladderW(), mapH = H;
    var span = d * 2.5 + 120;
    var target = clamp(Math.min(mapW, mapH) / span, 0.12, 3.2);
    var tx = sim.x / 2, ty = sim.y / 2;
    if (snap || reduced) { cam.x = tx; cam.y = ty; cam.s = target; return; }
    cam.x += (tx - cam.x) * 0.1; cam.y += (ty - cam.y) * 0.1; cam.s += (target - cam.s) * 0.06;
  }
  function ladderW() { return W < 480 ? 96 : 150; }
  function toScreen(x, y) { var mw = W - ladderW(); return [mw / 2 + (x - cam.x) * cam.s, H / 2 - (y - cam.y) * cam.s]; }

  function draw() {
    var m = sim ? sim.m : MISSIONS[cur];
    var mw = W - ladderW();
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, mw, H); ctx.clip();
    ctx.fillStyle = '#16301f'; ctx.fillRect(0, 0, mw, H);
    var cell = cam.s > 0.9 ? 25 : (cam.s > 0.35 ? 100 : 250), sp = cell * cam.s;
    var o = toScreen(Math.floor((cam.x - mw / 2 / cam.s) / cell) * cell, Math.ceil((cam.y + H / 2 / cam.s) / cell) * cell);
    var ix0 = Math.floor((cam.x - mw / 2 / cam.s) / cell), iy0 = Math.ceil((cam.y + H / 2 / cam.s) / cell);
    for (var gx = 0; gx * sp < mw + sp; gx++) {
      for (var gy = 0; gy * sp < H + sp; gy++) {
        var hsh = ((ix0 + gx) * 73856093 ^ (iy0 - gy) * 19349663) >>> 0; var f = (hsh % 5);
        ctx.fillStyle = f === 0 ? '#1c3b25' : (f === 1 ? '#2a3d20' : (f === 2 ? '#24412a' : '#1a3622'));
        ctx.fillRect(o[0] + gx * sp, o[1] + gy * sp, sp + 0.5, sp + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (var l = 0; l * sp < mw + sp; l++) { ctx.beginPath(); ctx.moveTo(o[0] + l * sp, 0); ctx.lineTo(o[0] + l * sp, H); ctx.stroke(); }
    for (var q = 0; q * sp < H + sp; q++) { ctx.beginPath(); ctx.moveTo(0, o[1] + q * sp); ctx.lineTo(mw, o[1] + q * sp); ctx.stroke(); }

    var c = toScreen(0, 0);
    var rings = [[1, '#f87171', 'rgba(248,113,113,0.20)'], [0.5, '#fbbf24', 'rgba(251,191,36,0.28)'], [0.25, '#4ade80', 'rgba(74,222,128,0.40)']];
    ctx.lineWidth = 2;
    rings.forEach(function (r) {
      ctx.beginPath(); ctx.arc(c[0], c[1], Math.max(4, m.zoneR * r[0] * cam.s), 0, 6.2832);
      ctx.fillStyle = r[2];
      ctx.fill(); ctx.strokeStyle = r[1]; ctx.stroke();
    });
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c[0], c[1], 2.5, 0, 6.2832); ctx.fill();

    if (sim) {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5; ctx.beginPath();
      sim.trail.forEach(function (p, i) { var q2 = toScreen(p[0], p[1]); if (i === 0) { ctx.moveTo(q2[0], q2[1]); } else { ctx.lineTo(q2[0], q2[1]); } });
      ctx.stroke();
      var jp = toScreen(sim.x, sim.y);
      var dpx = Math.hypot(jp[0] - c[0], jp[1] - c[1]);
      if (dpx > 30) { ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(56,189,248,0.5)'; ctx.beginPath(); ctx.moveTo(jp[0], jp[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.setLineDash([]); }
      drawJumper(jp);
      var wnd = windAt(m, sim.alt, sim.t);
      drawWindArrow(mw - 40, 40, wnd);
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('N', 10, 18);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(14, 36); ctx.lineTo(14, 24); ctx.moveTo(10, 28); ctx.lineTo(14, 23); ctx.lineTo(18, 28); ctx.stroke();
    drawLadder(mw, m);
  }

  function drawWindArrow(x, y, w) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(w.x, w.y)); ctx.fillStyle = 'rgba(2,8,20,0.7)'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.2832); ctx.fill();
    var len = 8 + Math.min(w.spd, 12) * 1.3; ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = '#38bdf8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, len); ctx.lineTo(0, -len); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -len - 5); ctx.lineTo(-6, -len + 4); ctx.lineTo(6, -len + 4); ctx.fill();
    ctx.restore(); ctx.fillStyle = '#cfe9ff'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(w.spd.toFixed(1) + ' m/s', x, y + 40);
  }

  function drawJumper(p) {
    ctx.save(); ctx.translate(p[0], p[1]);
    if (sim.phase === 'fall' && sim.stage === 0) {
      ctx.fillStyle = '#fb923c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(9, -3); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.moveTo(-6, 9); ctx.lineTo(6, 9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.2832); ctx.fill();
    } else {
      var open = sim.phase === 'fly' ? 1 : clamp(sim.kc / K_FULL, 0.2, 1);
      var wpx = clamp(8 * cam.s * 3, 16, 44) * (sim.stage === 1 ? 0.55 : open);
      ctx.rotate(sim.phase === 'fly' ? sim.psi : 0);
      ctx.fillStyle = sim.damaged ? '#f87171' : '#fb923c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, -4, wpx, 8, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.moveTo(-wpx * 0.7, -2); ctx.lineTo(0, 9); ctx.lineTo(wpx * 0.7, -2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 9, 3, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  function altY(alt, top, h, maxA) { return top + h - Math.sqrt(clamp(alt / maxA, 0, 1)) * h; }
  function drawLadder(x0, m) {
    var lw = ladderW(), top = 14, h = H - 28, maxA = m.jumpAlt + 100;
    ctx.fillStyle = 'rgba(8,16,30,0.94)'; ctx.fillRect(x0, 0, lw, H);
    ctx.strokeStyle = 'rgba(56,189,248,0.3)'; ctx.beginPath(); ctx.moveTo(x0 + 0.5, 0); ctx.lineTo(x0 + 0.5, H); ctx.stroke();
    var prev = 0;
    m.winds.forEach(function (lay, i) {
      var t = Math.min(lay.top, maxA), y1 = altY(t, top, h, maxA), y2 = altY(prev, top, h, maxA);
      ctx.fillStyle = i % 2 ? 'rgba(56,189,248,0.10)' : 'rgba(56,189,248,0.18)'; ctx.fillRect(x0 + 34, y1, lw - 40, y2 - y1);
      var cy = (y1 + y2) / 2;
      if (y2 - y1 > 22) { drawSock(x0 + 62, cy, lay); }
      ctx.fillStyle = '#9fd8f5'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left';
      if (y2 - y1 > 14) { ctx.fillText(lay.spd + ' m/s', x0 + 36, Math.min(y2 - 3, cy + 22 > y2 ? y2 - 3 : cy + 22)); }
      if (lay.top < maxA) { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(x0 + 28, y1); ctx.lineTo(x0 + lw - 4, y1); ctx.stroke(); ctx.fillStyle = '#7f93ad'; ctx.textAlign = 'right'; ctx.fillText(lay.top + ' m', x0 + 30, y1 + 3); }
      prev = Math.min(lay.top, maxA);
    });
    ctx.fillStyle = '#7f93ad'; ctx.textAlign = 'right'; ctx.font = '600 10px system-ui, sans-serif'; ctx.fillText('0', x0 + 30, top + h);
    if (sim) {
      var jy = altY(sim.alt, top, h, maxA);
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.moveTo(x0 + 34, jy); ctx.lineTo(x0 + 22, jy - 6); ctx.lineTo(x0 + 22, jy + 6); ctx.fill();
      ctx.strokeStyle = '#fb923c'; ctx.beginPath(); ctx.moveTo(x0 + 34, jy); ctx.lineTo(x0 + lw - 4, jy); ctx.stroke();
      if (sim.phase === 'fall' && sim.stage < 2 && sim.alt > AAD_ALT) {
        var ay = altY(AAD_ALT, top, h, maxA); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#f87171'; ctx.beginPath(); ctx.moveTo(x0 + 34, ay); ctx.lineTo(x0 + lw - 4, ay); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#f87171'; ctx.textAlign = 'right'; ctx.fillText('auto', x0 + lw - 6, ay - 3);
      }
    }
  }

  function drawSock(x, y, lay) {
    var droop = clamp(1 - lay.spd / 9, 0, 1) * 1.25, len = 24;
    ctx.save(); ctx.translate(x - 18, y - 10); ctx.strokeStyle = '#cfe9ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.stroke();
    ctx.rotate(droop - 0.0); ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(len, -1.5); ctx.lineTo(len, 1.5); ctx.lineTo(0, 3); ctx.closePath(); ctx.fillStyle = '#fb923c'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(len * 0.35, -2.4, 4, 4.8); ctx.fillRect(len * 0.7, -1.8, 4, 3.6);
    ctx.restore();
    ctx.save(); ctx.translate(x + 28, y); ctx.rotate(lay.dir * DEG); ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(-4, -6); ctx.lineTo(4, -6); ctx.fill(); ctx.restore();
  }

  function updateHud() {
    var m = sim ? sim.m : MISSIONS[cur];
    $('hud-zone').textContent = (cur + 1) + '/' + MISSIONS.length;
    if (!sim) { return; }
    $('hud-alt').textContent = Math.max(0, Math.round(sim.alt));
    var sink = sim.phase === 'fly' ? sim.w : sim.vz;
    $('hud-sink').textContent = Math.max(0, sink).toFixed(1);
    var cs = $('card-sink'); cs.className = 'hud-card' + (sim.phase === 'fly' && sim.alt < 25 ? (sink > 5 ? ' bad' : (sink > 3.2 ? ' warn' : ' good')) : '');
    $('hud-g').textContent = sim.n.toFixed(1); $('hud-peak').textContent = sim.peak.toFixed(1);
    var mx = 12; $('gbar').style.setProperty('--soft', (m.gDamage / mx * 100) + '%'); $('gbar').style.setProperty('--hard', (m.gFail / mx * 100) + '%');
    $('gmask').style.setProperty('--now', clamp(sim.n / mx, 0, 1) * 100 + '%'); $('gpeak').style.setProperty('--peak', clamp(sim.peak / mx, 0, 1) * 100 + '%');
    $('hud-dist').textContent = Math.round(Math.hypot(sim.x, sim.y));
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
    if (state === 'play' && sim) {
      var warp = sim.phase === 'fly' ? 1 + 2 * clamp((sim.alt - 40) / 80, 0, 1) : (sim.stage === 0 ? (sim.alt > 500 ? 2.5 : 1.3) : 1);
      var left = dt * warp, inp = { steer: (held.right ? 1 : 0) - (held.left ? 1 : 0), brake: held.brake, flare: held.flare };
      while (left > 1e-6 && sim.phase !== 'done') {
        var d = Math.min(STEP, left); step(sim, inp, d); left -= d;
      }
      var lastP = sim.trail[sim.trail.length - 1];
      if (!lastP || Math.hypot(lastP[0] - sim.x, lastP[1] - sim.y) > 6) { sim.trail.push([sim.x, sim.y]); if (sim.trail.length > 240) { sim.trail.shift(); } }
      if (sim.msg) { setStatus(sim.msg + '.'); if (/damaged|Automatic/.test(sim.msg)) { showBanner(sim.msg, 'warn'); } else if (/Canopy open/.test(sim.msg)) { showBanner('Canopy open', 'good'); $('action-btn').textContent = 'Flare'; } sim.msg = ''; }
      if (sim.phase === 'fly' && sim.alt < 10 && sim.alt > 3 && !sim.flareHint) { sim.flareHint = true; showBanner('Flare now', 'warn'); }
      if (sim.phase === 'done') { onResult(sim.result); }
    }
    if (sim && (state === 'play' || state === 'brief' || state === 'result')) { fitCamera(false); }
    if (bannerT > 0) { bannerT -= dt; $('banner').classList.remove('hidden'); if (bannerT <= 0) { $('banner').classList.add('hidden'); } }
    updateHud(); draw();
    requestAnimationFrame(frame);
  }

  resize();
  briefing(0);
  showMenu();
  requestAnimationFrame(function (t) { lastT = t; frame(t); });
}(typeof window !== 'undefined' ? window : globalThis));
