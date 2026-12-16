/* Solar Sail - radiation-pressure tacking and heliocentric orbit raising.
   Units: AU and years, so the Sun's GM is 4 pi^2. The sail pitch angle alpha is measured from the
   Sun-sail line to the sail normal; positive alpha pushes prograde. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------- engine */
  var MU = 4 * Math.PI * Math.PI, TAU = 2 * Math.PI, DEG = Math.PI / 180;
  var BEST_ALPHA = Math.atan(1 / Math.SQRT2);      // 35.26 deg: peak tangential thrust, cos^2 sin
  var PLANETS = { Mercury: 0.387, Venus: 0.723, Earth: 1.0, Mars: 1.524, Ceres: 2.767, Jupiter: 5.203 };
  var COLORS = { Mercury: '#b9b4ae', Venus: '#f0c987', Earth: '#5ea6ff', Mars: '#e2674a', Ceres: '#c9c0a3', Jupiter: '#e5b88a' };

  var MISSIONS = [
    { from: 'Earth', to: 'Venus', beta: 0.12, qmax: 9, name: 'Morning Star', brief: 'Tack inward with a retrograde pitch and meet Venus.' },
    { from: 'Earth', to: 'Mars', beta: 0.12, qmax: 9, name: 'Red Spiral', brief: 'Pitch prograde to spiral outward to Mars.' },
    { from: 'Earth', to: 'Mercury', beta: 0.14, qmax: 6.0, name: 'Inner Fire', brief: 'A deep dive. Keep the sail tilted away from the Sun so it does not overheat.' },
    { from: 'Venus', to: 'Earth', beta: 0.10, qmax: 9, name: 'Homeward', brief: 'Raise your orbit from Venus back to Earth.' },
    { from: 'Mars', to: 'Earth', beta: 0.09, qmax: 9, name: 'Return Leg', brief: 'A slow sail inward from Mars. The lightness number is small.' },
    { from: 'Earth', to: 'Mars', beta: 0.06, qmax: 9, name: 'Heavy Sail', brief: 'A heavier craft and a much lower lightness number. Plan the long spiral.' },
    { from: 'Venus', to: 'Mars', beta: 0.11, qmax: 9, name: 'Double Reach', brief: 'Start at Venus and cross past Earth to Mars.' },
    { from: 'Earth', to: 'Ceres', beta: 0.15, qmax: 9, name: 'Belt Runner', brief: 'Out beyond Mars to the asteroid belt. The flux falls with the square of distance.' },
    { from: 'Mars', to: 'Mercury', beta: 0.12, qmax: 5.8, name: 'Long Plunge', brief: 'From Mars all the way to Mercury. Mind the heat on arrival.' },
    { from: 'Mercury', to: 'Earth', beta: 0.14, qmax: 6.0, name: 'Hot Departure', brief: 'Climb out of the inner system from Mercury. Start with the sail tilted.' },
    { from: 'Earth', to: 'Jupiter', beta: 0.3, qmax: 9, name: 'Giant Reach', brief: 'A fast, light sail out to Jupiter. Use time warp.' },
    { from: 'Earth', to: 'Venus', beta: 0.05, qmax: 9, name: 'Slow Descent', brief: 'The smallest lightness number yet: a very slow tack to Venus.' }
  ];

  function norm(x, y) { return Math.hypot(x, y); }
  function planetAngle(m, t) { return m.phase + TAU * t / Math.pow(PLANETS[m.to], 1.5); }
  function planetPos(m, t, name) {
    var a = PLANETS[name || m.to], ang = (name && name !== m.to) ? TAU * t / Math.pow(a, 1.5) : planetAngle(m, t);
    return { x: a * Math.cos(ang), y: a * Math.sin(ang), vx: -a * Math.sin(ang) * TAU / Math.pow(a, 1.5), vy: a * Math.cos(ang) * TAU / Math.pow(a, 1.5) };
  }

  function accel(x, y, alpha, beta, furl) {
    var r2 = x * x + y * y, r = Math.sqrt(r2), rx = x / r, ry = y / r, tx = -ry, ty = rx;
    var ax = -MU * rx / r2, ay = -MU * ry / r2;
    if (!furl) {
      var c = Math.cos(alpha), k = beta * MU * c * c / r2, nx = c * rx + Math.sin(alpha) * tx, ny = c * ry + Math.sin(alpha) * ty;
      ax += k * nx; ay += k * ny;
    }
    return [ax, ay];
  }
  function rk4(s, alpha, beta, furl, dt) {
    var x = s.x, y = s.y, vx = s.vx, vy = s.vy;
    var a1 = accel(x, y, alpha, beta, furl);
    var x2 = x + vx * dt / 2, y2 = y + vy * dt / 2, v2x = vx + a1[0] * dt / 2, v2y = vy + a1[1] * dt / 2;
    var a2 = accel(x2, y2, alpha, beta, furl);
    var x3 = x + v2x * dt / 2, y3 = y + v2y * dt / 2, v3x = vx + a2[0] * dt / 2, v3y = vy + a2[1] * dt / 2;
    var a3 = accel(x3, y3, alpha, beta, furl);
    var x4 = x + v3x * dt, y4 = y + v3y * dt, v4x = vx + a3[0] * dt, v4y = vy + a3[1] * dt;
    var a4 = accel(x4, y4, alpha, beta, furl);
    s.x += dt * (vx + 2 * v2x + 2 * v3x + v4x) / 6; s.y += dt * (vy + 2 * v2y + 2 * v3y + v4y) / 6;
    s.vx += dt * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]) / 6; s.vy += dt * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]) / 6;
  }

  function createSim(m) {
    var a = PLANETS[m.from], v = Math.sqrt(MU / a);
    return { m: m, t: 0, x: a, y: 0, vx: 0, vy: v, alpha: 0, furl: false, heat: 0, damage: 0, beta: m.beta, status: 'play', reason: '',
      hold: 0, bestD: 9, bestV: 9, maxHeat: 0 };
  }
  function relative(s) {
    var p = planetPos(s.m, s.t);
    return { d: norm(s.x - p.x, s.y - p.y), v: norm(s.vx - p.vx, s.vy - p.vy), p: p };
  }
  function flux(s, alpha) { var r2 = s.x * s.x + s.y * s.y; return Math.abs(Math.cos(alpha)) / r2; }

  /* advance the sail by dt years with a fixed pitch */
  function step(s, alpha, furl, dt) {
    if (s.status !== 'play') { return; }
    var left = dt, m = s.m;
    s.alpha = alpha; s.furl = furl;
    while (left > 1e-9) {
      var r = norm(s.x, s.y), h = Math.min(left, 0.002, 0.01 * Math.pow(r, 1.5));
      rk4(s, alpha, s.beta, furl, h); s.t += h; left -= h;
      var q = furl ? 0 : flux(s, alpha), over = Math.max(0, q - m.qmax);
      s.heat = q / m.qmax; if (s.heat > s.maxHeat) { s.maxHeat = s.heat; }
      if (over > 0) { s.damage += over * h * 2.2; if (s.damage > 1) { s.damage = 1; s.status = 'lose'; s.reason = 'The sail overheated and delaminated'; return; } }
      s.beta = m.beta * (1 - 0.35 * s.damage);
      if (norm(s.x, s.y) < 0.18) { s.status = 'lose'; s.reason = 'The sail fell into the Sun'; return; }
      if (norm(s.x, s.y) > 12) { s.status = 'lose'; s.reason = 'The sail left the inner solar system'; return; }
      var rel = relative(s);
      if (rel.d < s.bestD) { s.bestD = rel.d; }
      if (rel.d <= m.capR && rel.v <= m.vTol) { s.hold += h; if (s.hold >= 0.04) { s.status = 'win'; s.reason = 'Rendezvous achieved'; return; } } else { s.hold = 0; }
      if (s.t >= m.limit) { s.status = 'lose'; s.reason = 'The mission window closed'; return; }
    }
  }

  /* reference pilot: hold the best tangential pitch until the sail reaches the target orbit */
  function referencePilot(m) {
    var s = createSim({ from: m.from, to: m.to, beta: m.beta, qmax: 99, capR: 0, vTol: 0, limit: 99, phase: 0 }), dir = PLANETS[m.to] > PLANETS[m.from] ? 1 : -1, guard = 0;
    var heatCap = m.qmax * 0.93;
    while (guard++ < 400000 && s.t < 30) {
      var r = norm(s.x, s.y), a = dir * BEST_ALPHA;
      if (flux(s, a) > heatCap) { a = dir * Math.acos(Math.min(1, heatCap * r * r)); if (isNaN(a)) { a = dir * 1.2; } if (Math.abs(a) < BEST_ALPHA) { a = dir * BEST_ALPHA; } }
      step(s, a, false, 0.002);
      var rr = norm(s.x, s.y);
      if ((dir > 0 && rr >= PLANETS[m.to]) || (dir < 0 && rr <= PLANETS[m.to])) { return { t: s.t, ang: Math.atan2(s.y, s.x), s: s }; }
    }
    return null;
  }

  function prepare(m) {
    if (m.ready) { return m; }
    var ref = referencePilot(m), n = TAU / Math.pow(PLANETS[m.to], 1.5);
    m.tRef = ref.t; m.phase = ref.ang - n * ref.t; m.limit = Math.ceil(ref.t * 1.9 * 10) / 10 + 0.4;
    m.capR = 0.09 * Math.max(1, Math.sqrt(PLANETS[m.to]));
    var p = planetPos(m, ref.t), vr = norm(ref.s.vx - p.vx, ref.s.vy - p.vy);
    m.vTol = Math.max(0.8, Math.ceil(vr * 1.6 * 10) / 10);
    m.ready = true; return m;
  }
  MISSIONS.forEach(prepare);

  function result(s) {
    var m = s.m, win = s.status === 'win', st = 0, ratio = s.t / m.tRef;
    if (win) { st = ratio <= 1.25 ? 3 : (ratio <= 1.6 ? 2 : 1); }
    return { win: win, t: s.t, tRef: m.tRef, bestD: s.bestD, maxHeat: s.maxHeat, stars: st, reason: s.reason,
      score: win ? Math.round(1000 * Math.max(0.1, 2 - ratio) * (1 - 0.4 * s.damage) + 300 * (1 - s.damage)) : Math.round(200 * Math.max(0, 1 - s.bestD / 1.5)) };
  }

  /* run the reference pilot through the real stepper to prove a mission is winnable */
  function runReference(i) {
    var m = MISSIONS[i], s = createSim(m), dir = PLANETS[m.to] > PLANETS[m.from] ? 1 : -1, guard = 0;
    while (s.status === 'play' && guard++ < 200000) {
      var a = dir * BEST_ALPHA, furl = false;
      if (s.t > m.tRef) { furl = true; }
      if (!furl && flux(s, a) > m.qmax * 0.93) { a = dir * Math.max(BEST_ALPHA, Math.acos(Math.min(1, m.qmax * 0.93 * Math.pow(norm(s.x, s.y), 2)))); }
      step(s, a, furl, 0.002);
    }
    return s;
  }

  root.SolarSail = { MISSIONS: MISSIONS, PLANETS: PLANETS, createSim: createSim, step: step, relative: relative, planetPos: planetPos, accel: accel, result: result,
    runReference: runReference, BEST_ALPHA: BEST_ALPHA, MU: MU, flux: flux };

  if (typeof document === 'undefined' || !document.getElementById('game-canvas')) { return; }

  /* ----------------------------------------------------------------------- UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d'), stage = $('stage');
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'solarSailProgressV1';
  var progress = { unlocked: 1, stars: [] };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var pr = JSON.parse(raw); if (pr && typeof pr.unlocked === 'number') { progress = { unlocked: clamp(pr.unlocked | 0, 1, MISSIONS.length), stars: Array.isArray(pr.stars) ? pr.stars : [] }; } }
  } catch (e) { progress = { unlocked: 1, stars: [] }; }
  function save() { try { window.localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ } }

  var W = 640, H = 400, DPR = 1, resizeTimer = 0, lastT = 0;
  var state = 'menu', cur = 0, sim = null, trail = [], cmd = 0, warpIdx = 1, bannerT = 0, helpPrev = 'play', lastWarn = '';
  var WARPS = [0.5, 1, 2, 4, 8], YEAR_SEC = 20;
  var held = { pitchUp: false, pitchDown: false };

  function resize() {
    var r = stage.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(280, Math.round(r.width)); H = Math.max(240, Math.round(r.height));
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function debounceResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 80); }
  window.addEventListener('resize', debounceResize);
  function setStatus(t) { $('status').textContent = t; }
  function showBanner(t, cls) { var b = $('banner'); b.textContent = t; b.className = 'banner ' + (cls || ''); bannerT = 2.2; }
  var STAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"></polygon></svg>';
  function starsHtml(k) { var h = '<span class="stars" aria-label="' + k + ' of 3 stars">'; for (var i = 0; i < 3; i++) { h += i < k ? STAR : STAR.replace('<svg ', '<svg class="off" '); } return h + '</span>'; }

  function overlay(title, desc, body, buttons, cls) {
    $('ov-title').textContent = title; $('ov-title').className = 'overlay-title ' + (cls || ''); $('ov-desc').textContent = desc; $('ov-body').innerHTML = body || '';
    var row = $('ov-btns'); row.innerHTML = '';
    buttons.forEach(function (b, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-secondary'); el.textContent = b.label;
      el.addEventListener('click', b.fn); row.appendChild(el); if (i === 0) { setTimeout(function () { el.focus(); }, 0); }
    });
    $('overlay').classList.remove('hidden');
  }
  function closeOverlay() { $('overlay').classList.add('hidden'); }

  function showMenu() {
    if (state === 'play') { state = 'paused'; }
    var h = '<div class="level-grid">';
    MISSIONS.forEach(function (m, i) {
      var open = i < progress.unlocked;
      h += '<button type="button" class="chip-btn" data-i="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Mission ' + (i + 1) + ', ' + m.from + ' to ' + m.to + (open ? '' : ', locked') + '">' + (i + 1) + '<small>' + m.from + ' to ' + m.to + '</small>' + starsHtml(progress.stars[i] || 0) + '</button>';
    });
    overlay('Sail missions', 'Rendezvous with the target planet to unlock the next mission.', h + '</div>', [{ label: 'Back to mission ' + (cur + 1), primary: true, fn: function () { if (state === 'paused' && sim && sim.status === 'play') { closeOverlay(); state = 'play'; lastT = performance.now(); } else { briefing(cur); } } }]);
    Array.prototype.forEach.call($('ov-body').querySelectorAll('.chip-btn'), function (b) { b.addEventListener('click', function () { briefing(+b.getAttribute('data-i')); }); });
  }

  function briefing(i) {
    cur = i; sim = createSim(MISSIONS[i]); trail = []; cmd = 0; state = 'brief'; var m = MISSIONS[i];
    var rows = '<div class="stat-list"><div class="stat-row"><span>Route</span><strong>' + m.from + ' to ' + m.to + '</strong></div><div class="stat-row"><span>Lightness number beta</span><strong>' + m.beta + '</strong></div>' +
      '<div class="stat-row"><span>Mission window</span><strong>' + m.limit.toFixed(1) + ' years</strong></div><div class="stat-row"><span>Capture</span><strong>within ' + m.capR.toFixed(2) + ' AU at under ' + m.vTol.toFixed(1) + ' AU/yr</strong></div>' +
      '<div class="stat-row"><span>Sail heat limit</span><strong>' + m.qmax.toFixed(1) + ' x Earth flux</strong></div></div>';
    overlay('Mission ' + (i + 1) + ': ' + m.name, m.brief, rows, [{ label: 'Launch', primary: true, fn: launch }, { label: 'Mission list', fn: showMenu }, { label: 'How to play', fn: openHelp }]);
    setStatus('Mission ' + (i + 1) + ' briefing.'); sync();
  }
  function launch() { sim = createSim(MISSIONS[cur]); trail = []; cmd = 0; closeOverlay(); state = 'play'; lastWarn = ''; alphaNow = 0; $('pitch').value = 0; setStatus('Launched. Pitch the sail with A and D or the slider.'); lastT = performance.now(); sync(); }

  function openHelp() { helpPrev = state; if (state === 'play') { state = 'paused'; } $('help-modal').classList.remove('hidden'); $('help-ok').focus(); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (helpPrev === 'play' && state === 'paused') { state = 'play'; lastT = performance.now(); } }
  function togglePause() {
    if (state === 'play') { state = 'paused'; overlay('Paused', 'Time is frozen.', '', [{ label: 'Resume', primary: true, fn: togglePause }, { label: 'Mission list', fn: showMenu }]); }
    else if (state === 'paused' && !$('overlay').classList.contains('hidden')) { closeOverlay(); state = 'play'; lastT = performance.now(); }
  }

  function onEnd() {
    state = 'result'; var res = result(sim), idx = cur, m = sim.m;
    var rows = '<div class="stat-list"><div class="stat-row"><span>Flight time</span><strong>' + res.t.toFixed(2) + ' yr (reference ' + res.tRef.toFixed(2) + ')</strong></div>' +
      '<div class="stat-row"><span>Closest approach</span><strong>' + res.bestD.toFixed(3) + ' AU</strong></div><div class="stat-row"><span>Peak sail heat</span><strong>' + Math.round(res.maxHeat * 100) + '% of limit</strong></div>' +
      '<div class="stat-row"><span>Score</span><strong>' + res.score + '</strong></div>' + (res.win ? '<div class="stat-row"><span>Rating</span>' + starsHtml(res.stars) + '</div>' : '') + '</div>';
    var btns = [];
    if (res.win) {
      progress.stars[idx] = Math.max(progress.stars[idx] || 0, res.stars); progress.unlocked = Math.max(progress.unlocked, Math.min(MISSIONS.length, idx + 2)); save();
      if (idx + 1 < MISSIONS.length) { btns.push({ label: 'Next mission', primary: true, fn: function () { briefing(idx + 1); } }); }
      btns.push({ label: 'Fly again', primary: !btns.length, fn: function () { briefing(idx); } });
    } else { btns.push({ label: 'Try again', primary: true, fn: function () { briefing(idx); } }); }
    btns.push({ label: 'Mission list', fn: showMenu });
    overlay(res.win ? 'Rendezvous' : 'Mission lost', res.reason + '. ' + m.name + '.', rows, btns, res.win ? 'good' : 'bad');
    setStatus((res.win ? 'Rendezvous. ' : 'Mission lost. ') + res.reason + '.');
  }

  /* ---- input */
  function setPitch(deg) { cmd = clamp(deg, -85, 85) * DEG; $('pitch').value = Math.round(cmd / DEG); }
  function setWarp(d) { warpIdx = clamp(warpIdx + d, 0, WARPS.length - 1); sync(); }
  var PRESET = { Digit1: BEST_ALPHA / DEG, Digit2: -BEST_ALPHA / DEG, Digit3: 0 };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) { return; }
    var modal = !$('help-modal').classList.contains('hidden');
    if (e.code === 'Escape') { if (modal) { closeHelp(); } else if (state === 'play' || state === 'paused') { togglePause(); } return; }
    if (modal) { return; }
    var onRange = document.activeElement === $('pitch');
    if (state === 'play') {
      if ((e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') && !onRange) { e.preventDefault(); held[(e.code === 'ArrowRight' || e.code === 'KeyD') ? 'pitchUp' : 'pitchDown'] = true; return; }
      if (PRESET[e.code] !== undefined) { setPitch(PRESET[e.code]); return; }
      if (e.repeat) { return; }
      if (e.code === 'KeyF') { sim.furl = !sim.furl; sync(); return; }
      if (e.code === 'BracketRight' || e.code === 'Period') { setWarp(1); return; }
      if (e.code === 'BracketLeft' || e.code === 'Comma') { setWarp(-1); return; }
      if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
    }
    if (e.repeat) { return; }
    if (e.code === 'KeyP') { togglePause(); } else if (e.code === 'KeyR') { if (state !== 'menu') { briefing(cur); } } else if (e.code === 'KeyH') { openHelp(); } else if (e.code === 'KeyL') { showMenu(); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { held.pitchDown = false; } if (e.code === 'ArrowRight' || e.code === 'KeyD') { held.pitchUp = false; }
  });
  window.addEventListener('blur', function () { held.pitchUp = held.pitchDown = false; });
  $('pitch').addEventListener('input', function () { cmd = (+$('pitch').value) * DEG; });
  Array.prototype.forEach.call(document.querySelectorAll('.pad-btn'), function (b) {
    var k = b.getAttribute('data-key');
    function down(e) {
      e.preventDefault(); b.classList.add('on'); if (state !== 'play') { return; }
      if (k === 'pitchUp' || k === 'pitchDown') { held[k] = true; } else if (k === 'raise') { setPitch(BEST_ALPHA / DEG); } else if (k === 'lower') { setPitch(-BEST_ALPHA / DEG); }
      else if (k === 'face') { setPitch(0); } else if (k === 'furl') { sim.furl = !sim.furl; sync(); } else if (k === 'warpUp') { setWarp(1); } else if (k === 'warpDown') { setWarp(-1); }
    }
    function up(e) { if (e) { e.preventDefault(); } b.classList.remove('on'); if (held[k] !== undefined) { held[k] = false; } }
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp); $('help-ok').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', togglePause); $('restart-btn').addEventListener('click', function () { if (state !== 'menu') { briefing(cur); } }); $('menu-btn').addEventListener('click', showMenu);

  /* ---- drawing */
  function viewScale() { var m = sim.m, maxR = Math.max(PLANETS[m.from], PLANETS[m.to], 1.05) * 1.18; return Math.min(W, H) / 2 / maxR; }
  function sx(x, sc) { return W / 2 + x * sc; }
  function sy(y, sc) { return H / 2 - y * sc; }
  function hash(n) { var h = (n * 374761393) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function predict(s, n, h) {
    var c = { x: s.x, y: s.y, vx: s.vx, vy: s.vy }, pts = [[c.x, c.y]], a = cmd;
    for (var i = 0; i < n; i++) { rk4(c, a, s.beta, s.furl, h); pts.push([c.x, c.y]); if (norm(c.x, c.y) < 0.15) { break; } }
    return pts;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 70; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.2 + hash(i + 9) * 0.5) + ')'; ctx.fillRect(hash(i) * W, hash(i + 300) * H, 1.5, 1.5); }
    if (!sim) { return; }
    var m = sim.m, sc = viewScale(), name;
    var g = ctx.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, 40); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.3, 'rgba(250,204,21,0.9)'); g.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W / 2, H / 2, 40, 0, TAU); ctx.fill();
    ctx.lineWidth = 1;
    for (name in PLANETS) {
      if (PLANETS[name] * sc > Math.min(W, H) / 2 + 4) { continue; }
      var hot = name === m.to || name === m.from;
      ctx.strokeStyle = hot ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.arc(W / 2, H / 2, PLANETS[name] * sc, 0, TAU); ctx.stroke();
      var pp = planetPos(m, sim.t, name), px = sx(pp.x, sc), py = sy(pp.y, sc);
      ctx.fillStyle = COLORS[name]; ctx.beginPath(); ctx.arc(px, py, name === m.to ? 6 : 4, 0, TAU); ctx.fill();
      ctx.fillStyle = hot ? '#fff' : 'rgba(255,255,255,0.55)'; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(name, px + 8, py - 6);
    }
    var tp = planetPos(m, sim.t);
    ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx(tp.x, sc), sy(tp.y, sc), Math.max(8, m.capR * sc), 0, TAU); ctx.stroke();
    ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(74,222,128,0.6)'; ctx.beginPath();
    for (var k = 0; k <= 20; k++) { var fp = planetPos(m, sim.t + k * 0.05); if (k === 0) { ctx.moveTo(sx(fp.x, sc), sy(fp.y, sc)); } else { ctx.lineTo(sx(fp.x, sc), sy(fp.y, sc)); } }
    ctx.stroke(); ctx.setLineDash([]);
    if (state === 'play' || state === 'paused') {
      var pts = predict(sim, 160, 0.004); ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(96,165,250,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath();
      pts.forEach(function (p, j) { if (j === 0) { ctx.moveTo(sx(p[0], sc), sy(p[1], sc)); } else { ctx.lineTo(sx(p[0], sc), sy(p[1], sc)); } }); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.strokeStyle = 'rgba(250,204,21,0.55)'; ctx.lineWidth = 2; ctx.beginPath();
    trail.forEach(function (p, j) { if (j === 0) { ctx.moveTo(sx(p[0], sc), sy(p[1], sc)); } else { ctx.lineTo(sx(p[0], sc), sy(p[1], sc)); } }); ctx.stroke();
    drawSail(sc);
  }

  function drawSail(sc) {
    var s = sim, x = sx(s.x, sc), y = sy(s.y, sc), r = norm(s.x, s.y), rx = s.x / r, ry = s.y / r, a = s.alpha;
    var nx = Math.cos(a) * rx + Math.sin(a) * -ry, ny = Math.cos(a) * ry + Math.sin(a) * rx;
    ctx.save(); ctx.translate(x, y);
    var ang = Math.atan2(-ny, nx);
    ctx.rotate(ang);
    ctx.fillStyle = s.furl ? 'rgba(200,200,220,0.35)' : (s.damage > 0.5 ? '#f87171' : '#e8f1ff'); ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1.5;
    ctx.fillRect(-1.5, -13, 3, 26); ctx.strokeRect(-1.5, -13, 3, 26);
    ctx.restore();
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill();
    if (!s.furl) {
      var th = norm(s.x, s.y); var acc = accel(s.x, s.y, a, s.beta, false), g0 = accel(s.x, s.y, 0, 0, true), tx = (acc[0] - g0[0]), ty = (acc[1] - g0[1]), tm = norm(tx, ty);
      if (tm > 0 && th > 0) { var L = 14 + Math.min(26, tm / (MU / (th * th)) * 80); ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + tx / tm * L, y - ty / tm * L); ctx.stroke(); }
    }
  }

  function sync() {
    if (!sim) { return; }
    var m = sim.m; $('hud-mission').textContent = (cur + 1) + '/' + MISSIONS.length;
    $('hud-warp').textContent = WARPS[warpIdx] + 'x'; $('furl-btn').setAttribute('aria-pressed', sim.furl ? 'true' : 'false'); $('furl-btn').classList.toggle('on', !!sim.furl);
    $('hud-route').textContent = m.from + ' to ' + m.to;
  }
  function updateHud() {
    if (!sim) { return; }
    var m = sim.m, rel = relative(sim), r = norm(sim.x, sim.y), deg = Math.round(sim.alpha / DEG);
    $('hud-time').textContent = sim.t.toFixed(2) + '/' + m.limit.toFixed(1);
    $('hud-r').textContent = r.toFixed(3); $('hud-d').textContent = rel.d.toFixed(3); $('hud-v').textContent = rel.v.toFixed(2);
    $('card-d').className = 'hud-card' + (rel.d <= m.capR ? ' good' : ''); $('card-v').className = 'hud-card' + (rel.v <= m.vTol ? ' good' : '');
    $('hud-alpha').textContent = (sim.furl ? 'furled' : (deg > 0 ? '+' : '') + deg + ' deg');
    $('hud-heat').textContent = Math.round(sim.heat * 100) + '%'; $('bar-heat').style.width = clamp(sim.heat, 0, 1) * 100 + '%';
    $('card-heat').className = 'hud-card' + (sim.heat > 1 ? ' bad' : (sim.heat > 0.85 ? ' warn' : ''));
    $('pitch-val').textContent = Math.round(cmd / DEG) + ' deg';
  }
  function warnings() {
    var s = sim, w = '';
    if (s.heat > 1) { w = 'Sail overheating: pitch away from the Sun'; } else if (norm(s.x, s.y) < 0.28) { w = 'Close to the Sun'; }
    if (w && w !== lastWarn) { showBanner(w, 'warn'); } lastWarn = w;
  }

  var alphaNow = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
    if (state === 'play' && sim) {
      if (held.pitchUp) { setPitch(cmd / DEG + 50 * dt); } if (held.pitchDown) { setPitch(cmd / DEG - 50 * dt); }
      var rate = 70 * DEG * dt, d = cmd - alphaNow; alphaNow += clamp(d, -rate, rate); if (reduced) { alphaNow = cmd; }
      var yrs = dt * WARPS[warpIdx] / YEAR_SEC;
      step(sim, alphaNow, sim.furl, yrs);
      var lp = trail[trail.length - 1]; if (!lp || Math.hypot(lp[0] - sim.x, lp[1] - sim.y) > 0.012) { trail.push([sim.x, sim.y]); if (trail.length > 900) { trail.shift(); } }
      warnings();
      if (sim.status !== 'play') { onEnd(); }
    }
    if (bannerT > 0) { bannerT -= dt; $('banner').classList.remove('hidden'); if (bannerT <= 0) { $('banner').classList.add('hidden'); } }
    updateHud(); draw(); requestAnimationFrame(frame);
  }

  resize(); briefing(0); showMenu();
  requestAnimationFrame(function (t) { lastT = t; frame(t); });
}(typeof window !== 'undefined' ? window : globalThis));
