/* Telescope Mirror - phase an 18-segment hexagonal mirror. Tip and tilt are read from a
   Shack-Hartmann spot grid; piston is tuned against the live point spread function. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------- engine */
  var TAU = 2 * Math.PI, SQ3 = Math.sqrt(3);
  var ENV_W = 0.26;          // width of a single segment's diffraction envelope (focal units)
  var TILT_GAIN = 0.22;      // focal shift per unit of tip or tilt error
  var UMAX = 0.9;            // half-width of the focal plane window
  var PSF_N = 65;

  var TARGETS = [
    { name: 'Vega', note: 'Tip and tilt only. Learn the spot grid.', tilt: 1.2, piston: 0, seeing: 0, strehl: 0.8, time: 150, stuck: 0, noise: 0.01 },
    { name: 'Arcturus', note: 'Small pistons join the tilts.', tilt: 1.6, piston: 0.35, seeing: 0, strehl: 0.8, time: 150, stuck: 0, noise: 0.01 },
    { name: 'Sirius', note: 'Larger tilts scatter the speckles further.', tilt: 2.2, piston: 0.5, seeing: 0, strehl: 0.82, time: 140, stuck: 0, noise: 0.015 },
    { name: 'Capella', note: 'The air starts to drift. Re-trim as you go.', tilt: 2.2, piston: 0.7, seeing: 0.03, strehl: 0.82, time: 140, stuck: 0, noise: 0.02 },
    { name: 'Rigel', note: 'Pistons up to a wave. Phase them one by one.', tilt: 2.4, piston: 1.0, seeing: 0.03, strehl: 0.84, time: 135, stuck: 0, noise: 0.02 },
    { name: 'Betelgeuse', note: 'A noisy sensor. Centre the spots on average.', tilt: 2.6, piston: 1.0, seeing: 0.04, strehl: 0.85, time: 130, stuck: 0, noise: 0.05 },
    { name: 'Procyon', note: 'One segment actuator is jammed.', tilt: 2.6, piston: 1.1, seeing: 0.04, strehl: 0.82, time: 130, stuck: 1, noise: 0.03 },
    { name: 'Altair', note: 'Stronger seeing. Work fast and hold.', tilt: 2.8, piston: 1.2, seeing: 0.07, strehl: 0.86, time: 125, stuck: 0, noise: 0.03 },
    { name: 'Deneb', note: 'Two jammed segments and a tighter target.', tilt: 2.8, piston: 1.3, seeing: 0.05, strehl: 0.8, time: 125, stuck: 2, noise: 0.03 },
    { name: 'Spica', note: 'High seeing and a sharp target.', tilt: 3.0, piston: 1.4, seeing: 0.09, strehl: 0.88, time: 120, stuck: 0, noise: 0.04 },
    { name: 'Antares', note: 'Large errors, noisy sensor, one jammed segment.', tilt: 3.2, piston: 1.5, seeing: 0.08, strehl: 0.86, time: 115, stuck: 1, noise: 0.06 },
    { name: 'Polaris', note: 'The hardest target: strong seeing, two jammed segments, near diffraction limit.', tilt: 3.4, piston: 1.6, seeing: 0.1, strehl: 0.86, time: 110, stuck: 2, noise: 0.06 }
  ];

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()); }

  /* 18 pointy-top hexagons (circumradius 1) in two rings around an empty centre, like a real segmented primary */
  var SEGS = (function () {
    var out = [];
    for (var q = -2; q <= 2; q++) {
      for (var r = -2; r <= 2; r++) {
        if (Math.abs(q + r) > 2 || (q === 0 && r === 0)) { continue; }
        out.push({ q: q, r: r, x: SQ3 * (q + r / 2), y: 1.5 * r });
      }
    }
    out.sort(function (a, b) { var ra = Math.hypot(a.x, a.y), rb = Math.hypot(b.x, b.y); return ra - rb || Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x); });
    out.forEach(function (s, i) { s.id = i; });
    return out;
  })();

  function createTarget(i) {
    var t = TARGETS[i], rand = rng(9301 * (i + 5) + 7), n = SEGS.length, k;
    var s = { i: i, def: t, ab: [], act: [], drift: [], stuck: [], t: 0, rand: rand, strehl: 0, hold: 0, status: 'play', reason: '', best: 0, moves: 0 };
    for (k = 0; k < n; k++) {
      s.ab.push({ p: (rand() * 2 - 1) * t.piston, tx: (rand() * 2 - 1) * t.tilt, ty: (rand() * 2 - 1) * t.tilt });
      s.act.push({ p: 0, tx: 0, ty: 0 }); s.drift.push({ p: 0, tx: 0, ty: 0 });
    }
    var pool = [], picks = [];
    for (k = 0; k < n; k++) { pool.push(k); }
    for (k = 0; k < t.stuck; k++) { var j = Math.floor(rand() * pool.length); picks.push(pool.splice(j, 1)[0]); }
    picks.forEach(function (id) { s.stuck[id] = { tx: (rand() - 0.5) * 0.7, ty: (rand() - 0.5) * 0.7 }; s.act[id].tx = s.stuck[id].tx; s.act[id].ty = s.stuck[id].ty; s.ab[id].tx = s.ab[id].tx * 0.2; s.ab[id].ty = s.ab[id].ty * 0.2; });
    return s;
  }
  function setAct(s, k, key, v) {
    if (s.stuck[k] && key !== 'p') { return false; }
    var lim = key === 'p' ? 3 : 4.5;
    s.act[k][key] = clamp(v, -lim, lim); return true;
  }
  function errOf(s, k) {
    var a = s.ab[k], d = s.drift[k], c = s.act[k];
    return { p: a.p + d.p - c.p, tx: a.tx + d.tx - c.tx, ty: a.ty + d.ty - c.ty };
  }
  function drift(s, dt) {
    var sg = s.def.seeing * Math.sqrt(dt);
    s.t += dt;
    for (var k = 0; k < SEGS.length; k++) {
      var d = s.drift[k];
      d.p += -0.15 * d.p * dt + sg * 0.5 * gauss(s.rand); d.tx += -0.15 * d.tx * dt + sg * gauss(s.rand); d.ty += -0.15 * d.ty * dt + sg * gauss(s.rand);
    }
  }

  /* focal-plane intensity: coherent sum of 18 shifted segment envelopes with pupil-position fringes and piston phase */
  function psf(s, N, out) {
    N = N || PSF_N;
    var n = SEGS.length, img = out || new Float32Array(N * N), er = [], k, ix, iy, peak = 0, ideal = n * n;
    for (k = 0; k < n; k++) { er.push(errOf(s, k)); }
    var inv2 = 1 / (2 * ENV_W * ENV_W), px = [], py = [], ph = [], su = [], sv = [];
    for (k = 0; k < n; k++) { px.push(TAU * SEGS[k].x); py.push(TAU * SEGS[k].y); ph.push(TAU * er[k].p); su.push(er[k].tx * TILT_GAIN); sv.push(er[k].ty * TILT_GAIN); }
    for (iy = 0; iy < N; iy++) {
      var v = (iy / (N - 1) * 2 - 1) * UMAX;
      for (ix = 0; ix < N; ix++) {
        var u = (ix / (N - 1) * 2 - 1) * UMAX, re = 0, im = 0;
        for (k = 0; k < n; k++) {
          var du = u - su[k], dv = v - sv[k], g = Math.exp(-(du * du + dv * dv) * inv2), a = px[k] * u + py[k] * v + ph[k];
          re += g * Math.cos(a); im += g * Math.sin(a);
        }
        var I = re * re + im * im; img[iy * N + ix] = I; if (I > peak) { peak = I; }
      }
    }
    return { img: img, peak: peak, strehl: Math.min(1, peak / ideal), N: N };
  }

  /* Shack-Hartmann lenslet grid: spot displacement is the local slope (tip and tilt) of whichever segment covers the lenslet */
  var SH_N = 13, SH_EXTENT = 4.6;
  function sensor(s, noise) {
    var spots = [], pitch = 2 * SH_EXTENT / SH_N, gx, gy;
    for (gy = 0; gy < SH_N; gy++) {
      for (gx = 0; gx < SH_N; gx++) {
        var cx = -SH_EXTENT + (gx + 0.5) * pitch, cy = -SH_EXTENT + (gy + 0.5) * pitch, seg = -1, best = 0.9, k;
        for (k = 0; k < SEGS.length; k++) { var dd = Math.hypot(cx - SEGS[k].x, cy - SEGS[k].y); if (dd < best) { best = dd; seg = k; } }
        if (seg < 0) { spots.push({ cx: cx, cy: cy, seg: -1, dx: 0, dy: 0 }); continue; }
        var e = errOf(s, seg), nz = noise === false ? 0 : s.def.noise;
        spots.push({ cx: cx, cy: cy, seg: seg, dx: e.tx + nz * gauss(s.rand), dy: e.ty + nz * gauss(s.rand) });
      }
    }
    return { spots: spots, pitch: pitch };
  }

  /* what the best setting can reach: null all correctable errors */
  function solveAll(s) {
    for (var k = 0; k < SEGS.length; k++) {
      setAct(s, k, 'p', s.ab[k].p + s.drift[k].p); setAct(s, k, 'tx', s.ab[k].tx + s.drift[k].tx); setAct(s, k, 'ty', s.ab[k].ty + s.drift[k].ty);
    }
  }
  function rms(s) { var a = 0, n = SEGS.length; for (var k = 0; k < n; k++) { var e = errOf(s, k); a += e.tx * e.tx + e.ty * e.ty; } return Math.sqrt(a / n); }
  function achievable(i) { var s = createTarget(i); solveAll(s); return psf(s).strehl; }
  function initial(i) { return psf(createTarget(i)).strehl; }

  root.TelescopeMirror = { TARGETS: TARGETS, SEGS: SEGS, createTarget: createTarget, setAct: setAct, errOf: errOf, drift: drift, psf: psf, sensor: sensor,
    solveAll: solveAll, achievable: achievable, initial: initial, rms: rms };

  if (typeof document === 'undefined' || !document.getElementById('psf-canvas')) { return; }

  /* ----------------------------------------------------------------------- UI */
  var $ = function (id) { return document.getElementById(id); };
  var STORE = 'telescopeMirrorProgressV1';
  var progress = { unlocked: 1, stars: [] };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var pr = JSON.parse(raw); if (pr && typeof pr.unlocked === 'number') { progress = { unlocked: clamp(pr.unlocked | 0, 1, TARGETS.length), stars: Array.isArray(pr.stars) ? pr.stars : [] }; } }
  } catch (e) { progress = { unlocked: 1, stars: [] }; }
  function save() { try { window.localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ } }

  var psfCv = $('psf-canvas'), psfCtx = psfCv.getContext('2d'), shCv = $('sh-canvas'), shCtx = shCv.getContext('2d');
  var state = 'menu', cur = 0, sim = null, sel = 0, lastT = 0, helpPrev = 'play', imgData = psfCtx.createImageData(PSF_N, PSF_N), frameN = 0, lastSensor = null, svgBuilt = false;
  var STAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"></polygon></svg>';
  function starsHtml(k) { var h = '<span class="stars" aria-label="' + k + ' of 3 stars">'; for (var i = 0; i < 3; i++) { h += i < k ? STAR : STAR.replace('<svg ', '<svg class="off" '); } return h + '</span>'; }
  function setStatus(t) { $('status').textContent = t; }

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
    TARGETS.forEach(function (t, i) {
      var open = i < progress.unlocked;
      h += '<button type="button" class="chip-btn" data-i="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Target ' + (i + 1) + ', ' + t.name + (open ? '' : ', locked') + '">' + (i + 1) + '<small>' + t.name + '</small>' + starsHtml(progress.stars[i] || 0) + '</button>';
    });
    overlay('Alignment targets', 'Reach the Strehl target and hold it to unlock the next star.', h + '</div>', [{ label: 'Back to target ' + (cur + 1), primary: true, fn: function () { if (state === 'paused' && sim && sim.status === 'play') { closeOverlay(); state = 'play'; lastT = performance.now(); } else { briefing(cur); } } }]);
    Array.prototype.forEach.call($('ov-body').querySelectorAll('.chip-btn'), function (b) { b.addEventListener('click', function () { briefing(+b.getAttribute('data-i')); }); });
  }

  function briefing(i) {
    cur = i; sim = createTarget(i); sel = firstFree(); state = 'brief'; var t = TARGETS[i];
    var rows = '<div class="stat-list"><div class="stat-row"><span>Strehl target</span><strong>' + Math.round(t.strehl * 100) + '%</strong></div><div class="stat-row"><span>Time allowed</span><strong>' + t.time + ' s</strong></div>' +
      '<div class="stat-row"><span>Atmospheric seeing</span><strong>' + (t.seeing === 0 ? 'calm' : (t.seeing < 0.06 ? 'moderate' : 'strong')) + '</strong></div><div class="stat-row"><span>Jammed segments</span><strong>' + t.stuck + '</strong></div>' +
      '<div class="stat-row"><span>Starting Strehl</span><strong>' + Math.round(psf(sim).strehl * 100) + '%</strong></div></div>';
    overlay('Target ' + (i + 1) + ': ' + t.name, t.note, rows, [{ label: 'Begin alignment', primary: true, fn: begin }, { label: 'Target list', fn: showMenu }, { label: 'How to play', fn: openHelp }]);
    setStatus('Target ' + (i + 1) + ' briefing.'); buildSvg(); refreshControls(); render(true);
  }
  function firstFree() { return 0; }
  function begin() { sim = createTarget(cur); sel = 0; closeOverlay(); state = 'play'; lastT = performance.now(); setStatus('Alignment started. Select a segment, centre its spots, then phase its piston.'); buildSvg(); refreshControls(); render(true); }

  function openHelp() { helpPrev = state; if (state === 'play') { state = 'paused'; } $('help-modal').classList.remove('hidden'); $('help-ok').focus(); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (helpPrev === 'play' && state === 'paused') { state = 'play'; lastT = performance.now(); } }
  function togglePause() {
    if (state === 'play') { state = 'paused'; overlay('Paused', 'The clock is stopped.', '', [{ label: 'Resume', primary: true, fn: togglePause }, { label: 'Target list', fn: showMenu }]); }
    else if (state === 'paused' && !$('overlay').classList.contains('hidden')) { closeOverlay(); state = 'play'; lastT = performance.now(); }
  }

  function onEnd() {
    state = 'result'; var t = TARGETS[cur], win = sim.status === 'win', idx = cur, left = Math.max(0, t.time - sim.t);
    var stars = win ? (left > t.time * 0.5 ? 3 : (left > t.time * 0.2 ? 2 : 1)) : 0, score = win ? Math.round(sim.best * 600 + left * 6) : Math.round(sim.best * 200);
    var rows = '<div class="stat-list"><div class="stat-row"><span>Best Strehl</span><strong>' + Math.round(sim.best * 100) + '%</strong></div><div class="stat-row"><span>Time used</span><strong>' + sim.t.toFixed(1) + ' s</strong></div>' +
      '<div class="stat-row"><span>Actuator moves</span><strong>' + sim.moves + '</strong></div><div class="stat-row"><span>Score</span><strong>' + score + '</strong></div>' + (win ? '<div class="stat-row"><span>Rating</span>' + starsHtml(stars) + '</div>' : '') + '</div>';
    var btns = [];
    if (win) {
      progress.stars[idx] = Math.max(progress.stars[idx] || 0, stars); progress.unlocked = Math.max(progress.unlocked, Math.min(TARGETS.length, idx + 2)); save();
      if (idx + 1 < TARGETS.length) { btns.push({ label: 'Next target', primary: true, fn: function () { briefing(idx + 1); } }); }
      btns.push({ label: 'Align again', primary: !btns.length, fn: function () { briefing(idx); } });
    } else { btns.push({ label: 'Try again', primary: true, fn: function () { briefing(idx); } }); }
    btns.push({ label: 'Target list', fn: showMenu });
    overlay(win ? 'Diffraction limited' : 'Out of time', win ? t.name + ' is in focus.' : 'The Strehl target was not held in time.', rows, btns, win ? 'good' : 'bad');
    setStatus(win ? 'Target in focus.' : 'Out of time.');
  }

  /* ---- mirror svg */
  var NS = 'http://www.w3.org/2000/svg';
  function hexPoints(cx, cy) { var p = []; for (var i = 0; i < 6; i++) { var a = Math.PI / 180 * (60 * i - 30); p.push((cx + Math.cos(a) * 0.96).toFixed(3) + ',' + (cy + Math.sin(a) * 0.96).toFixed(3)); } return p.join(' '); }
  function buildSvg() {
    var svg = $('mirror-svg'); while (svg.firstChild) { svg.removeChild(svg.firstChild); }
    svg.setAttribute('viewBox', '-4.4 -4.4 8.8 8.8');
    SEGS.forEach(function (sg, k) {
      var g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'seg' + (sim && sim.stuck[k] ? ' stuck' : '')); g.setAttribute('role', 'button'); g.setAttribute('tabindex', k === sel ? '0' : '-1'); g.setAttribute('data-k', k);
      g.setAttribute('aria-label', 'Mirror segment ' + (k + 1) + (sim && sim.stuck[k] ? ', tip and tilt actuators jammed' : ''));
      var poly = document.createElementNS(NS, 'polygon'); poly.setAttribute('points', hexPoints(sg.x, sg.y)); g.appendChild(poly);
      var tx = document.createElementNS(NS, 'text'); tx.setAttribute('x', sg.x); tx.setAttribute('y', sg.y); tx.textContent = k + 1; g.appendChild(tx);
      g.addEventListener('click', function () { select(k); });
      svg.appendChild(g);
    });
    updateSel();
  }
  function select(k) { sel = (k + SEGS.length) % SEGS.length; updateSel(); refreshControls(); }
  function updateSel() {
    Array.prototype.forEach.call($('mirror-svg').children, function (g, k) {
      var on = k === sel; g.classList.toggle('sel', on); g.setAttribute('tabindex', on ? '0' : '-1'); g.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---- controls */
  function refreshControls() {
    if (!sim) { return; }
    var a = sim.act[sel], stuck = !!sim.stuck[sel];
    $('r-p').value = a.p; $('r-tx').value = a.tx; $('r-ty').value = a.ty; $('r-tx').disabled = stuck; $('r-ty').disabled = stuck;
    $('v-p').textContent = a.p.toFixed(2); $('v-tx').textContent = a.tx.toFixed(2); $('v-ty').textContent = a.ty.toFixed(2);
    $('sel-name').textContent = 'Segment ' + (sel + 1) + (stuck ? ' (tip and tilt jammed)' : '');
  }
  function nudge(key, d) {
    if (state !== 'play') { return; }
    if (setAct(sim, sel, key, sim.act[sel][key] + d)) { sim.moves++; refreshControls(); }
  }
  ['p', 'tx', 'ty'].forEach(function (key) {
    $('r-' + key).addEventListener('input', function () { if (state === 'play') { setAct(sim, sel, key, +$('r-' + key).value); sim.moves++; refreshControls(); } else { refreshControls(); } });
  });
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) { return; }
    var modal = !$('help-modal').classList.contains('hidden');
    if (e.code === 'Escape') { if (modal) { closeHelp(); } else if (state === 'play' || state === 'paused') { togglePause(); } return; }
    if (modal) { return; }
    var inRange = document.activeElement && document.activeElement.type === 'range';
    if (state === 'play') {
      var st = e.shiftKey ? 0.03 : 0.15, pst = e.shiftKey ? 0.01 : 0.05;
      if (!inRange) {
        if (e.code === 'ArrowLeft') { e.preventDefault(); nudge('tx', -st); return; } if (e.code === 'ArrowRight') { e.preventDefault(); nudge('tx', st); return; }
        if (e.code === 'ArrowUp') { e.preventDefault(); nudge('ty', -st); return; } if (e.code === 'ArrowDown') { e.preventDefault(); nudge('ty', st); return; }
        if (e.code === 'KeyW') { nudge('p', pst); return; } if (e.code === 'KeyS') { nudge('p', -pst); return; }
      }
      if (e.code === 'Period' || e.code === 'BracketRight') { select(sel + 1); return; } if (e.code === 'Comma' || e.code === 'BracketLeft') { select(sel - 1); return; }
      if (e.code === 'KeyA' && !inRange) { nudge('tx', -st); return; } if (e.code === 'KeyD' && !inRange) { nudge('tx', st); return; }
      if (e.code === 'KeyQ') { nudge('ty', -st); return; } if (e.code === 'KeyE') { nudge('ty', st); return; }
      if (e.code === 'KeyZ') { zeroSel(); return; }
    }
    if (e.repeat) { return; }
    if (e.code === 'KeyP') { togglePause(); } else if (e.code === 'KeyR') { if (state !== 'menu') { briefing(cur); } } else if (e.code === 'KeyH') { openHelp(); } else if (e.code === 'KeyL') { showMenu(); }
  });
  function zeroSel() { if (state !== 'play') { return; } setAct(sim, sel, 'p', 0); setAct(sim, sel, 'tx', sim.stuck[sel] ? sim.act[sel].tx : 0); setAct(sim, sel, 'ty', sim.stuck[sel] ? sim.act[sel].ty : 0); refreshControls(); }
  $('prev-btn').addEventListener('click', function () { select(sel - 1); }); $('next-btn').addEventListener('click', function () { select(sel + 1); }); $('zero-btn').addEventListener('click', zeroSel);
  Array.prototype.forEach.call(document.querySelectorAll('[data-nudge]'), function (b) {
    b.addEventListener('click', function () { var p = b.getAttribute('data-nudge').split(','); nudge(p[0], +p[1]); });
  });
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp); $('help-ok').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', togglePause); $('restart-btn').addEventListener('click', function () { if (state !== 'menu') { briefing(cur); } }); $('menu-btn').addEventListener('click', showMenu);

  /* ---- drawing */
  function color(v) {
    v = Math.pow(clamp(v, 0, 1), 0.38);
    var r = clamp(v * 3 - 1.2, 0, 1), g = clamp(v * 2.4 - 0.35, 0, 1), b = clamp(0.25 + v * 1.4, 0, 1);
    return [r * 255, g * 255, b * 255];
  }
  function drawPsf(res) {
    var N = res.N, d = imgData.data, i, ideal = SEGS.length * SEGS.length;
    for (i = 0; i < N * N; i++) { var c = color(res.img[i] / ideal * 1.0), j = i * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; }
    psfCtx.putImageData(imgData, 0, 0);
    psfCtx.strokeStyle = 'rgba(255,255,255,0.35)'; psfCtx.lineWidth = 1; psfCtx.beginPath(); psfCtx.moveTo(N / 2, N / 2 - 5); psfCtx.lineTo(N / 2, N / 2 - 2); psfCtx.moveTo(N / 2, N / 2 + 2); psfCtx.lineTo(N / 2, N / 2 + 5);
    psfCtx.moveTo(N / 2 - 5, N / 2); psfCtx.lineTo(N / 2 - 2, N / 2); psfCtx.moveTo(N / 2 + 2, N / 2); psfCtx.lineTo(N / 2 + 5, N / 2); psfCtx.stroke();
  }
  function drawSensor() {
    var s = lastSensor = sensor(sim), W = shCv.width, H = shCv.height, cell = W / SH_N, gain = cell * 0.2;
    shCtx.clearRect(0, 0, W, H); shCtx.fillStyle = '#03050b'; shCtx.fillRect(0, 0, W, H);
    s.spots.forEach(function (sp, i) {
      var gx = i % SH_N, gy = (i / SH_N) | 0, x = (gx + 0.5) * cell, y = (gy + 0.5) * cell;
      if (sp.seg < 0) { shCtx.strokeStyle = 'rgba(255,255,255,0.05)'; shCtx.strokeRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2); return; }
      var on = sp.seg === sel;
      shCtx.strokeStyle = on ? 'rgba(125,211,252,0.7)' : 'rgba(255,255,255,0.16)'; shCtx.strokeRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2);
      shCtx.strokeStyle = 'rgba(255,255,255,0.4)'; shCtx.beginPath(); shCtx.moveTo(x - 3, y); shCtx.lineTo(x + 3, y); shCtx.moveTo(x, y - 3); shCtx.lineTo(x, y + 3); shCtx.stroke();
      var dx = clamp(sp.dx * gain, -cell * 0.48, cell * 0.48), dy = clamp(sp.dy * gain, -cell * 0.48, cell * 0.48);
      shCtx.fillStyle = on ? '#7dd3fc' : '#fbbf24'; shCtx.beginPath(); shCtx.arc(x + dx, y + dy, on ? 3.4 : 2.6, 0, TAU); shCtx.fill();
    });
  }
  function render(force) {
    if (!sim) { return; }
    var res = psf(sim); sim.strehl = res.strehl; if (res.strehl > sim.best) { sim.best = res.strehl; }
    drawPsf(res); if (force || frameN % 2 === 0) { drawSensor(); }
    var pct = Math.round(res.strehl * 100), t = TARGETS[cur];
    $('hud-strehl').textContent = pct + '%'; $('sbar').style.width = pct + '%'; $('stgt').style.left = t.strehl * 100 + '%';
    $('card-strehl').className = 'hud-card hl' + (res.strehl >= t.strehl ? ' good' : '');
    $('hud-target').textContent = (cur + 1) + '/' + TARGETS.length; $('hud-time').textContent = Math.max(0, t.time - sim.t).toFixed(0) + ' s';
    $('hud-goal').textContent = Math.round(t.strehl * 100) + '%'; $('hud-hold').textContent = Math.min(100, Math.round(sim.hold / 1.2 * 100)) + '%';
    $('hud-rms').textContent = rms(sim).toFixed(2);
  }
  function frame(now) {
    var dt = clamp((now - lastT) / 1000 || 0, 0, 0.1); lastT = now; frameN++;
    if (state === 'play' && sim) {
      drift(sim, dt);
      var res = psf(sim); sim.strehl = res.strehl;
      if (res.strehl >= TARGETS[cur].strehl) { sim.hold += dt; } else { sim.hold = Math.max(0, sim.hold - dt * 2); }
      if (sim.hold >= 1.2) { sim.status = 'win'; } else if (sim.t >= TARGETS[cur].time) { sim.status = 'lose'; }
      render(false); if (sim.status !== 'play') { render(true); onEnd(); }
    }
    requestAnimationFrame(frame);
  }

  briefing(0); showMenu();
  requestAnimationFrame(function (t) { lastT = t; frame(t); });
}(typeof window !== 'undefined' ? window : globalThis));
