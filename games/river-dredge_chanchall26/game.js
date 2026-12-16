/* River Dredge - a bucket-ladder gold dredge: swing on the stern spud-pole, feed the trommel,
   keep the pond up and keep the tailings stacker balanced. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------- engine */
  var GW = 44, GH = 28;
  var R = 9;                 // spud pole to ladder tip (cells)
  var HULL = 5.5;            // spud pole to bow (cells)
  var SWATH = 2.5;           // length of the digging end of the ladder
  var SWING = 0.9;           // free swing rate (rad/s)
  var SUB = 1 / 120;
  var T_WATER = 0, T_GRAVEL = 1, T_ROCK = 2, T_BOULDER = 3;

  var CLAIMS = [
    { name: 'Gravel Bar', brief: 'A straight, rich streak and a generous pond. Learn the swing and the step.', seam: { yc: 14, A: 0.0, lam: 20, ph: 0, slope: 0, hw: 3.4 }, ratio: 0.20, fuel: 126, seep: 0.5, rocks: 0, boulders: 0 },
    { name: 'Willow Bend', brief: 'The streak starts to wander. Follow it with the hull axis.', seam: { yc: 14, A: 3.0, lam: 26, ph: 0, slope: 0, hw: 3.2 }, ratio: 0.21, fuel: 120, seep: 0.55, rocks: 1, boulders: 2 },
    { name: 'Mule Creek', brief: 'Boulders slow the bucket line. Watch the water.', seam: { yc: 12, A: 3.5, lam: 22, ph: 1, slope: 0.1, hw: 3.0 }, ratio: 0.22, fuel: 120, seep: 0.65, rocks: 2, boulders: 6 },
    { name: 'Tin Cup Flat', brief: 'A narrow seam over a falling grade of bank.', seam: { yc: 16, A: 3.0, lam: 20, ph: 2, slope: -0.1, hw: 2.7 }, ratio: 0.24, fuel: 114, seep: 0.7, rocks: 2, boulders: 5 },
    { name: 'Oxbow', brief: 'A tight S-bend: swing the other way as it turns.', seam: { yc: 14, A: 4.0, lam: 20, ph: 0, slope: 0, hw: 2.7 }, ratio: 0.25, fuel: 114, seep: 0.7, rocks: 3, boulders: 6 },
    { name: 'Dry Gulch', brief: 'The pond leaks. Spend water carefully.', seam: { yc: 13, A: 4.0, lam: 22, ph: 3, slope: 0.12, hw: 2.6 }, ratio: 0.26, fuel: 114, seep: 1.0, rocks: 3, boulders: 6 },
    { name: 'Bonanza Bench', brief: 'Rich but thin. Every swing counts.', seam: { yc: 15, A: 4.0, lam: 20, ph: 1.5, slope: -0.12, hw: 2.3 }, ratio: 0.27, fuel: 109, seep: 0.8, rocks: 4, boulders: 7 },
    { name: 'Cinder Run', brief: 'Bedrock ribs pinch the channel.', seam: { yc: 14, A: 4.0, lam: 21, ph: 4, slope: 0, hw: 2.4 }, ratio: 0.28, fuel: 109, seep: 0.85, rocks: 6, boulders: 7 },
    { name: 'Eagle Ford', brief: 'A long reach with a wet pond and heavy gravel.', seam: { yc: 12, A: 4.0, lam: 20, ph: 2.5, slope: 0.2, hw: 2.4 }, ratio: 0.30, fuel: 105, seep: 0.9, rocks: 5, boulders: 9 },
    { name: 'Deadwood', brief: 'Cobbles everywhere and little fuel to waste.', seam: { yc: 16, A: 4.0, lam: 20, ph: 0.5, slope: -0.2, hw: 2.2 }, ratio: 0.31, fuel: 103, seep: 0.95, rocks: 6, boulders: 10 },
    { name: 'Lost Channel', brief: 'A buried channel with a sharp double bend.', seam: { yc: 14, A: 4.0, lam: 20, ph: 3.2, slope: 0, hw: 2.1 }, ratio: 0.32, fuel: 103, seep: 1.0, rocks: 7, boulders: 9 },
    { name: 'Motherlode', brief: 'The richest and tightest claim of the valley.', seam: { yc: 14, A: 4.0, lam: 20, ph: 1.2, slope: 0.1, hw: 2.0 }, ratio: 0.33, fuel: 101, seep: 1.1, rocks: 8, boulders: 10 }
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
  function idx(x, y) { return y * GW + x; }
  function seamY(c, x) { var s = c.seam; return s.yc + s.slope * (x - 14) + s.A * Math.sin(6.2832 * (x - 14) / s.lam + s.ph); }

  function createClaim(i) {
    var c = CLAIMS[i], rand = rng(311 * (i + 2) + 17), n = GW * GH, type = new Uint8Array(n), grade = new Float32Array(n), pile = new Uint8Array(n);
    var x, y, k, sx = 9.5, sy = 14.5;
    for (y = 0; y < GH; y++) {
      for (x = 0; x < GW; x++) {
        var d = Math.abs(y + 0.5 - seamY(c, x + 0.5)), g = 0.2 + rand() * 0.7;
        if (x >= 12) { g += 7.5 * Math.exp(-(d / c.seam.hw) * (d / c.seam.hw)) * (0.8 + rand() * 0.4); }
        type[idx(x, y)] = T_GRAVEL; grade[idx(x, y)] = Math.min(9.5, g);
        if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1) { type[idx(x, y)] = T_ROCK; grade[idx(x, y)] = 0; }
        if (Math.hypot(x + 0.5 - sx, y + 0.5 - sy) <= 7 && type[idx(x, y)] !== T_ROCK) { type[idx(x, y)] = T_WATER; grade[idx(x, y)] = 0; }
      }
    }
    function blob(cx, cy, rad, t) {
      for (var yy = Math.floor(cy - rad); yy <= Math.ceil(cy + rad); yy++) {
        for (var xx = Math.floor(cx - rad); xx <= Math.ceil(cx + rad); xx++) {
          if (xx < 1 || yy < 1 || xx > GW - 2 || yy > GH - 2) { continue; }
          if (Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) <= rad && type[idx(xx, yy)] === T_GRAVEL) { type[idx(xx, yy)] = t; if (t === T_ROCK) { grade[idx(xx, yy)] = 0; } else { grade[idx(xx, yy)] *= 0.4; } }
        }
      }
    }
    for (k = 0; k < c.rocks; k++) {
      var rx = 22 + rand() * 20, side = rand() < 0.5 ? -1 : 1, ry = seamY(c, rx) + side * (c.seam.hw + 2.2 + rand() * 2.5);
      blob(rx, clamp(ry, 3, GH - 4), 1.2 + rand() * 1.1, T_ROCK);
    }
    for (k = 0; k < c.boulders; k++) {
      var bx = 16 + rand() * 26;
      blob(bx, seamY(c, bx) + (rand() - 0.5) * c.seam.hw * 1.6, 1.0 + rand() * 0.9, T_BOULDER);
    }
    var total = 0;
    for (k = 0; k < n; k++) { if (type[k] === T_GRAVEL || type[k] === T_BOULDER) { total += grade[k] * 0.12; } }
    return { i: i, def: c, type: type, grade: grade, pile: pile, sx: sx, sy: sy, phi: 0, feed: 3, gate: 2, stack: 0, L: 62, fuel: c.fuel, fuel0: c.fuel,
      gold: 0, quota: Math.round(total * c.ratio), total: total, list: 0, bal: 0, budget: 0, time: 0, status: 'play', reason: '', dryT: 0, tiltT: 0,
      choke: false, rec: 1, recSum: 0, recN: 0, cut: 0, stepCd: 0, blocked: '', spill: false, lastDump: [0, 0], events: [] };
  }

  function blockedCell(s, cx, cy) {
    if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) { return true; }
    var id = idx(cx, cy);
    return s.type[id] !== T_WATER || s.pile[id] >= 3;
  }
  function hullClear(s, x, y, phi) {
    var cs = Math.cos(phi), sn = Math.sin(phi);
    for (var r = 0; r <= HULL + 0.01; r += 0.75) {
      if (blockedCell(s, Math.floor(x + cs * r), Math.floor(y + sn * r))) { return false; }
    }
    return blockedCell(s, Math.floor(x + cs * HULL), Math.floor(y + sn * HULL)) ? false : true;
  }
  function swathCells(s, x, y, phi) {
    var out = [], seen = {}, cs = Math.cos(phi), sn = Math.sin(phi);
    for (var r = R - SWATH; r <= R + 0.01; r += 0.5) {
      var px = x + cs * r, py = y + sn * r;
      for (var cy = Math.floor(py - 1.1); cy <= Math.floor(py + 1.1); cy++) {
        for (var cx = Math.floor(px - 1.1); cx <= Math.floor(px + 1.1); cx++) {
          if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) { out.push(-1); continue; }
          if (Math.hypot(cx + 0.5 - px, cy + 0.5 - py) > 1.1) { continue; }
          var id = idx(cx, cy);
          if (!seen[id]) { seen[id] = 1; out.push(id); }
        }
      }
    }
    return out;
  }

  function dumpPoint(s) {
    var cs = Math.cos(s.phi), sn = Math.sin(s.phi);
    var px = s.sx - cs * 5.5 - sn * s.stack * 4.5, py = s.sy - sn * 5.5 + cs * s.stack * 4.5;
    return [clamp(Math.floor(px), 1, GW - 2), clamp(Math.floor(py), 1, GH - 2)];
  }
  function topple(s, start) {
    var stack = [start], guard = 0;
    while (stack.length && guard++ < 400) {
      var id = stack.pop();
      if (s.pile[id] < 4) { continue; }
      s.pile[id] -= 4;
      var x = id % GW, y = (id / GW) | 0, nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
      for (var j = 0; j < 4; j++) {
        var nx = nb[j][0], ny = nb[j][1];
        if (nx < 1 || ny < 1 || nx > GW - 2 || ny > GH - 2) { continue; }
        var nid = idx(nx, ny); if (s.pile[nid] < 250) { s.pile[nid]++; } if (s.pile[nid] >= 4) { stack.push(nid); }
      }
      if (s.pile[id] >= 4) { stack.push(id); }
    }
  }
  function dumpTailings(s) {
    var d = dumpPoint(s), id = idx(d[0], d[1]); s.lastDump = d;
    if (s.pile[id] < 250) { s.pile[id]++; }
    if (s.pile[id] >= 4) { topple(s, id); }
    var mass = 0;
    for (var yy = d[1] - 3; yy <= d[1] + 3; yy++) { for (var xx = d[0] - 3; xx <= d[0] + 3; xx++) { if (xx >= 0 && yy >= 0 && xx < GW && yy < GH) { mass += s.pile[idx(xx, yy)]; } } }
    s.choke = mass >= 44;
    s.bal = clamp(s.bal + s.stack * 0.03, -1.2, 1.2);
  }

  function recovery(s) {
    var r = s.feed <= 3 ? 1 : (s.feed === 4 ? 0.85 : 0.65);
    if (s.L > 92) { r *= 0.85; }
    if (Math.abs(s.list) > 8) { r *= 0.8; }
    return r;
  }
  function capacity(s) {
    var cap = 1.2 + 0.9 * s.feed;
    cap *= clamp(s.L / 30, 0.15, 1);
    if (s.choke) { cap *= 0.2; }
    if (Math.abs(s.list) > 12) { cap *= 0.3; }
    return cap;
  }

  function trySwing(s, dir) {
    var rate = SWING * (Math.abs(s.list) > 6 ? 0.55 : 1);
    var np = s.phi + dir * rate * SUB;
    if (!hullClear(s, s.sx, s.sy, np)) { s.blocked = 'hull'; return false; }
    var cells = swathCells(s, s.sx, s.sy, np), work = 0, fresh = [], i;
    for (i = 0; i < cells.length; i++) {
      var id = cells[i];
      if (id < 0 || s.type[id] === T_ROCK) { s.blocked = 'bedrock'; return false; }
      if (s.type[id] === T_GRAVEL) { work += 1; fresh.push(id); } else if (s.type[id] === T_BOULDER) { work += 2.4; fresh.push(id); }
    }
    if (work > 0 && s.budget < 0) { s.blocked = 'digging'; return false; }
    s.budget -= work; s.blocked = '';
    var rec = recovery(s);
    for (i = 0; i < fresh.length; i++) {
      var f = fresh[i];
      s.gold += s.grade[f] * 0.12 * rec; s.type[f] = T_WATER; s.cut++; s.recSum += rec; s.recN++;
      dumpTailings(s);
    }
    s.phi = np;
    return true;
  }

  function stepSpud(s, sign) {
    if (s.stepCd > 0 || s.status !== 'play') { return false; }
    var nx = s.sx + Math.cos(s.phi) * sign, ny = s.sy + Math.sin(s.phi) * sign;
    if (!hullClear(s, nx, ny, s.phi) || blockedCell(s, Math.floor(nx), Math.floor(ny))) { s.blocked = 'step'; return false; }
    s.sx = nx; s.sy = ny; s.stepCd = 0.3; s.fuel -= 0.4; s.blocked = '';
    return true;
  }

  function tick(s, inp, dt) {
    if (s.status !== 'play') { return; }
    s.time += dt;
    s.stack = clamp(s.stack + (inp.boom || 0) * 1.4 * dt, -1, 1);
    s.stepCd = Math.max(0, s.stepCd - dt);
    var cap = capacity(s), n = Math.max(1, Math.round(dt / SUB)), sub = dt / n, dir = inp.swing || 0;
    s.rec = recovery(s);
    for (var k = 0; k < n; k++) {
      s.budget = Math.min(1.0, s.budget + cap * sub);
      if (dir) { trySwing(s, dir); }
    }
    s.bal -= s.bal * 0.12 * dt;
    s.list = 20 * clamp(s.bal, -1, 1);
    var use = 0.4 * s.feed, inflow = s.gate * 0.6, def = s.def;
    s.L += (inflow - use - def.seep) * dt;
    s.spill = s.L >= 100; s.L = clamp(s.L, 0, 100);
    s.fuel -= (0.3 + 0.1 * s.feed + 0.04 * s.gate) * dt;
    s.dryT = s.L < 6 ? s.dryT + dt : 0;
    s.tiltT = Math.abs(s.list) >= 18 ? s.tiltT + dt : 0;
    if (s.gold >= s.quota) { s.status = 'win'; s.reason = 'Quota filled'; }
    else if (s.fuel <= 0) { s.fuel = 0; s.status = 'lose'; s.reason = 'Out of fuel before the quota was filled'; }
    else if (s.dryT > 4) { s.status = 'lose'; s.reason = 'The pond ran dry and the dredge grounded'; }
    else if (s.tiltT > 2.5) { s.status = 'lose'; s.reason = 'The dredge listed too far and capsized'; }
  }

  function result(s) {
    var avgRec = s.recN ? s.recSum / s.recN : 1, fuelLeft = Math.max(0, s.fuel) / s.fuel0;
    var win = s.status === 'win', stars = 0;
    if (win) { stars = fuelLeft >= 0.4 ? 3 : (fuelLeft >= 0.15 ? 2 : 1); if (avgRec < 0.85) { stars = Math.max(1, stars - 1); } }
    return { win: win, gold: s.gold, quota: s.quota, fuelLeft: fuelLeft, avgRec: avgRec, stars: stars, cut: s.cut,
      score: win ? Math.round(s.gold * 10 + fuelLeft * 400 + avgRec * 200) : Math.round(s.gold * 5), reason: s.reason };
  }

  /* A simple dredge master used to prove each claim can be filled. */
  function bot(s, st) {
    var inp = { swing: 0, boom: 0, step: false };
    s.feed = 3;
    s.gate = s.L < 50 ? 4 : (s.L < 72 ? 3 : (s.L < 88 ? 2 : 0));
    if (!st.init) { st.init = true; st.dir = 1; st.axis = 0; st.sinceStep = 0; }
    var tx = Math.min(GW - 4, s.sx + 8), ty = seamY(s.def, tx), axis = clamp(Math.atan2(ty - s.sy, tx - s.sx), -1.1, 1.1);
    var half = st.half || 0.55, dev = s.phi - axis;
    if (dev > half) { st.dir = -1; } else if (dev < -half) { st.dir = 1; }
    if (s.blocked === 'bedrock' || s.blocked === 'hull') { st.dir = -st.dir; st.hits = (st.hits || 0) + 1; st.half = Math.max(0.25, 0.55 - 0.05 * Math.floor(st.hits / 4)); if (st.hits % 3 === 0) { stepSpud(s, 1); } }
    inp.swing = st.dir;
    if (st.prev !== undefined && st.prev * dev <= 0 && s.stepCd <= 0) { stepSpud(s, 1); }
    st.prev = dev;
    var target = s.bal > 0.25 ? -0.8 : (s.bal < -0.25 ? 0.8 : (Math.sin(s.time * 0.35) > 0 ? 0.5 : -0.5));
    inp.boom = clamp((target - s.stack) * 3, -1, 1);
    return inp;
  }
  function runBot(i, maxT) {
    var s = createClaim(i), st = {}, t = 0, dt = 1 / 30;
    while (s.status === 'play' && t < (maxT || 400)) { var inp = bot(s, st); tick(s, inp, dt); t += dt; }
    return { s: s, res: result(s), t: t };
  }

  root.RiverDredge = { CLAIMS: CLAIMS, createClaim: createClaim, tick: tick, stepSpud: stepSpud, result: result, swathCells: swathCells, hullClear: hullClear,
    dumpPoint: dumpPoint, runBot: runBot, GW: GW, GH: GH, R: R, HULL: HULL };

  if (typeof document === 'undefined' || !document.getElementById('game-canvas')) { return; }

  /* ----------------------------------------------------------------------- UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d'), stage = $('stage');
  var STORE = 'riverDredgeProgressV1';
  var progress = { unlocked: 1, stars: [] };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var pr = JSON.parse(raw); if (pr && typeof pr.unlocked === 'number') { progress = { unlocked: clamp(pr.unlocked | 0, 1, CLAIMS.length), stars: Array.isArray(pr.stars) ? pr.stars : [] }; } }
  } catch (e) { progress = { unlocked: 1, stars: [] }; }
  function save() { try { window.localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ } }

  var W = 640, H = 400, DPR = 1, cs = 14, ox = 0, oy = 0, resizeTimer = 0, lastT = 0;
  var state = 'menu', cur = 0, sim = null, assay = false, bannerT = 0, lastWarn = '';
  var held = { left: false, right: false, boomL: false, boomR: false };
  root.RiverDredge.peek = function () { return { sim: sim, state: state, cur: cur }; };

  function resize() {
    var r = stage.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(280, Math.round(r.width)); H = Math.max(200, Math.round(r.height));
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cs = Math.min(W / GW, H / GH); ox = (W - cs * GW) / 2; oy = (H - cs * GH) / 2;
  }
  function debounceResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 80); }
  window.addEventListener('resize', debounceResize);

  function setStatus(t) { $('status').textContent = t; }
  function showBanner(t, cls) { var b = $('banner'); b.textContent = t; b.className = 'banner ' + (cls || ''); b.classList.remove('hidden'); bannerT = 2.2; }
  var STAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"></polygon></svg>';
  function starsHtml(k) { var h = '<span class="stars" aria-label="' + k + ' of 3 stars">'; for (var i = 0; i < 3; i++) { h += i < k ? STAR : STAR.replace('<svg ', '<svg class="off" '); } return h + '</span>'; }

  var guardUntil = 0;
  function overlay(title, desc, body, buttons, cls) {
    var isResult = cls === 'good' || cls === 'bad';
    guardUntil = isResult ? performance.now() + 700 : 0;
    $('ov-title').textContent = title; $('ov-title').className = 'overlay-title ' + (cls || ''); $('ov-desc').textContent = desc; $('ov-body').innerHTML = body || '';
    var row = $('ov-btns'); row.innerHTML = '';
    buttons.forEach(function (b, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-secondary'); el.textContent = b.label;
      el.addEventListener('click', function (ev) { if (guardUntil && performance.now() < guardUntil && ev.detail === 0) { return; } b.fn(ev); }); row.appendChild(el);
      if (i === 0 && !isResult) { setTimeout(function () { el.focus(); }, 0); }
    });
    $('overlay').classList.remove('hidden');
    if (isResult) { var card = $('overlay').querySelector('.overlay-card'); card.setAttribute('tabindex', '-1'); setTimeout(function () { card.focus({ preventScroll: true }); $('overlay').scrollTop = 0; card.scrollTop = 0; }, 0); }
  }
  function closeOverlay() { $('overlay').classList.add('hidden'); }

  function showMenu() {
    if (state === 'play') { state = 'paused'; }
    var prev = state === 'paused' ? 'paused' : state;
    var h = '<div class="level-grid">';
    CLAIMS.forEach(function (c, i) {
      var open = i < progress.unlocked;
      h += '<button type="button" class="chip-btn" data-i="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Claim ' + (i + 1) + ', ' + c.name + (open ? '' : ', locked') + '">' + (i + 1) + '<small>' + c.name + '</small>' + starsHtml(progress.stars[i] || 0) + '</button>';
    });
    state = prev === 'paused' ? 'paused' : 'menu';
    overlay('Alluvial claims', 'Fill the gold quota to unlock the next claim.', h + '</div>', [{ label: 'Resume claim ' + (cur + 1), primary: true, fn: function () { if (sim && sim.status === 'play' && state === 'paused') { closeOverlay(); state = 'play'; lastT = performance.now(); } else { briefing(cur); } } }]);
    Array.prototype.forEach.call($('ov-body').querySelectorAll('.chip-btn'), function (b) { b.addEventListener('click', function () { briefing(+b.getAttribute('data-i')); }); });
  }

  function briefing(i) {
    cur = i; sim = createClaim(i); state = 'brief'; updateHud();
    var c = CLAIMS[i];
    var rows = '<div class="stat-list"><div class="stat-row"><span>Gold quota</span><strong>' + sim.quota + ' oz</strong></div><div class="stat-row"><span>Fuel</span><strong>' + c.fuel + ' units</strong></div>' +
      '<div class="stat-row"><span>Seepage</span><strong>' + (c.seep <= 0.6 ? 'low' : (c.seep <= 0.9 ? 'medium' : 'high')) + '</strong></div><div class="stat-row"><span>Bedrock / boulder patches</span><strong>' + c.rocks + ' / ' + c.boulders + '</strong></div></div>';
    overlay('Claim ' + (i + 1) + ': ' + c.name, c.brief, rows, [{ label: 'Start shift', primary: true, fn: start }, { label: 'Claim list', fn: showMenu }, { label: 'How to play', fn: openHelp }]);
    setStatus('Claim ' + (i + 1) + ' briefing.');
  }
  function start() { sim = createClaim(cur); closeOverlay(); state = 'play'; lastWarn = ''; setStatus('Shift started. Swing with A and D, step the spud with Space.'); lastT = performance.now(); }

  var helpPrev = 'play';
  function openHelp() { helpPrev = state; if (state === 'play') { state = 'paused'; } $('help-modal').classList.remove('hidden'); $('help-ok').focus(); }
  function closeHelp() { $('help-modal').classList.add('hidden'); if (helpPrev === 'play' && state === 'paused') { state = 'play'; lastT = performance.now(); } }
  function togglePause() {
    if (state === 'play') { state = 'paused'; overlay('Paused', 'The dredge is idling.', '', [{ label: 'Resume', primary: true, fn: togglePause }, { label: 'Claim list', fn: showMenu }]); }
    else if (state === 'paused' && !$('overlay').classList.contains('hidden')) { closeOverlay(); state = 'play'; lastT = performance.now(); }
  }

  function onEnd() {
    state = 'result';
    var res = result(sim), c = CLAIMS[cur], idx0 = cur;
    var rows = '<div class="stat-list"><div class="stat-row"><span>Gold recovered</span><strong>' + res.gold.toFixed(1) + ' / ' + res.quota + ' oz</strong></div>' +
      '<div class="stat-row"><span>Fuel left</span><strong>' + Math.round(res.fuelLeft * 100) + '%</strong></div><div class="stat-row"><span>Average trommel recovery</span><strong>' + Math.round(res.avgRec * 100) + '%</strong></div>' +
      '<div class="stat-row"><span>Cells excavated</span><strong>' + res.cut + '</strong></div><div class="stat-row"><span>Score</span><strong>' + res.score + '</strong></div>' + (res.win ? '<div class="stat-row"><span>Rating</span>' + starsHtml(res.stars) + '</div>' : '') + '</div>';
    var btns = [];
    if (res.win) {
      progress.stars[idx0] = Math.max(progress.stars[idx0] || 0, res.stars); progress.unlocked = Math.max(progress.unlocked, Math.min(CLAIMS.length, idx0 + 2)); save();
      if (idx0 + 1 < CLAIMS.length) { btns.push({ label: 'Next claim', primary: true, fn: function () { briefing(idx0 + 1); } }); }
      btns.push({ label: 'Work it again', primary: !btns.length, fn: function () { briefing(idx0); } });
    } else { btns.push({ label: 'Try again', primary: true, fn: function () { briefing(idx0); } }); }
    btns.push({ label: 'Claim list', fn: showMenu });
    overlay(res.win ? 'Quota filled' : 'Shift lost', res.reason + '. ' + c.name + '.', rows, btns, res.win ? 'good' : 'bad');
    setStatus((res.win ? 'Claim ' + (idx0 + 1) + ' cleared. ' : 'Shift lost. ') + res.reason + '.');
  }

  /* ---- input */
  var KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyQ: 'boomL', KeyE: 'boomR' };
  function feedStep(d) { if (sim && state === 'play') { sim.feed = clamp(sim.feed + d, 1, 5); } }
  function gateStep(d) { if (sim && state === 'play') { sim.gate = clamp(sim.gate + d, 0, 4); } }
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) { return; }
    var modal = !$('help-modal').classList.contains('hidden');
    if (e.code === 'Escape') { if (modal) { closeHelp(); } else if (state === 'play' || state === 'paused') { togglePause(); } return; }
    if (modal) { return; }
    if (state === 'result' && e.code === 'Space') { e.preventDefault(); return; }
    if (state === 'play') {
      if (KEYS[e.code]) { e.preventDefault(); held[KEYS[e.code]] = true; return; }
      if (e.code === 'Space') { e.preventDefault(); stepSpud(sim, 1); return; }
      if (e.repeat) { return; }
      if (e.code === 'KeyB') { stepSpud(sim, -1); return; }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); feedStep(1); return; }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); feedStep(-1); return; }
      if (e.code === 'KeyX') { gateStep(1); return; }
      if (e.code === 'KeyZ') { gateStep(-1); return; }
      if (e.code === 'KeyV') { assay = !assay; return; }
    }
    if (e.repeat) { return; }
    if (e.code === 'KeyP') { togglePause(); } else if (e.code === 'KeyR') { if (state !== 'menu') { briefing(cur); } } else if (e.code === 'KeyH') { openHelp(); } else if (e.code === 'KeyL') { showMenu(); }
  });
  window.addEventListener('keyup', function (e) { if (KEYS[e.code]) { held[KEYS[e.code]] = false; } if (state === 'result' && e.code === 'Space') { e.preventDefault(); } });
  window.addEventListener('blur', function () { held.left = held.right = held.boomL = held.boomR = false; });

  Array.prototype.forEach.call(document.querySelectorAll('.pad-btn'), function (b) {
    var k = b.getAttribute('data-key');
    function down(e) {
      e.preventDefault(); b.classList.add('on'); if (state !== 'play') { return; }
      if (k === 'step') { stepSpud(sim, 1); } else if (k === 'back') { stepSpud(sim, -1); } else if (k === 'feedUp') { feedStep(1); } else if (k === 'feedDown') { feedStep(-1); }
      else if (k === 'gateUp') { gateStep(1); } else if (k === 'gateDown') { gateStep(-1); } else if (k === 'assay') { assay = !assay; } else { held[k] = true; }
    }
    function up(e) { if (e) { e.preventDefault(); } b.classList.remove('on'); if (held[k] !== undefined) { held[k] = false; } }
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp); $('help-ok').addEventListener('click', closeHelp);
  $('pause-btn').addEventListener('click', togglePause); $('restart-btn').addEventListener('click', function () { if (state !== 'menu') { briefing(cur); } });
  $('menu-btn').addEventListener('click', showMenu);

  /* ---- drawing */
  function hash(x, y) { var h = (x * 374761393 + y * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; }
  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#10140f'; ctx.fillRect(0, 0, W, H);
    if (!sim) { return; }
    var x, y, L = sim.L;
    for (y = 0; y < GH; y++) {
      for (x = 0; x < GW; x++) {
        var id = idx(x, y), t = sim.type[id], px = ox + x * cs, py = oy + y * cs, hh = hash(x, y);
        if (t === T_WATER) {
          ctx.fillStyle = L < 30 ? '#3d6b57' : (hh % 7 === 0 ? '#2b6a8f' : '#245f82');
          ctx.fillRect(px, py, cs + 0.6, cs + 0.6);
        } else if (t === T_ROCK) {
          ctx.fillStyle = (hh % 3 === 0) ? '#2d2d33' : '#26262b'; ctx.fillRect(px, py, cs + 0.6, cs + 0.6);
        } else {
          ctx.fillStyle = t === T_BOULDER ? '#7b7468' : (hh % 5 === 0 ? '#6d5a41' : '#66543c'); ctx.fillRect(px, py, cs + 0.6, cs + 0.6);
          var g = sim.grade[id];
          if (assay) { ctx.fillStyle = 'rgba(255,' + Math.round(210 - g * 12) + ',20,' + Math.min(0.9, g / 9) + ')'; ctx.fillRect(px, py, cs + 0.6, cs + 0.6); }
          else if (g >= 2.5) {
            ctx.fillStyle = '#f2c94c'; var nd = Math.min(4, Math.floor(g / 2.2));
            for (var d = 0; d < nd; d++) { var hx = hash(x + d * 7, y + d * 13); ctx.fillRect(px + (hx % 100) / 100 * (cs - 2) + 0.5, py + ((hx >> 8) % 100) / 100 * (cs - 2) + 0.5, Math.max(1.4, cs * 0.14), Math.max(1.4, cs * 0.14)); }
          }
          if (t === T_BOULDER) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.3, 0, 6.2832); ctx.fill(); }
        }
        var pl = sim.pile[id];
        if (pl > 0 && t !== T_ROCK) {
          ctx.fillStyle = pl >= 3 ? '#8a8578' : 'rgba(138,133,120,' + (0.25 + pl * 0.2) + ')'; ctx.fillRect(px, py, cs + 0.6, cs + 0.6);
          if (pl >= 3) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + cs * 0.3, py + cs * 0.3, cs * 0.18, cs * 0.18); ctx.fillRect(px + cs * 0.6, py + cs * 0.55, cs * 0.18, cs * 0.18); }
        }
      }
    }
    drawDredge();
  }

  function drawDredge() {
    var s = sim, px = ox + s.sx * cs, py = oy + s.sy * cs, ph = s.phi;
    var d = s.lastDump || [0, 0], dp = dumpPoint(s);
    ctx.save(); ctx.translate(px, py); ctx.rotate(ph);
    var tilt = Math.abs(s.list) > 12 ? '#f87171' : (Math.abs(s.list) > 6 ? '#fbbf24' : '#e9e3cf');
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-0.4 * cs + 2, -1.3 * cs + 3, (HULL + 0.9) * cs, 2.6 * cs);
    ctx.fillStyle = tilt; ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1.5; ctx.fillRect(-0.4 * cs, -1.3 * cs, (HULL + 0.9) * cs, 2.6 * cs); ctx.strokeRect(-0.4 * cs, -1.3 * cs, (HULL + 0.9) * cs, 2.6 * cs);
    ctx.fillStyle = '#6b7280'; ctx.fillRect(1.6 * cs, -0.9 * cs, 2.6 * cs, 1.8 * cs);
    ctx.fillStyle = '#374151'; ctx.beginPath(); ctx.arc(2.9 * cs, 0, 0.5 * cs, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#2f2f2f'; ctx.lineWidth = Math.max(2, cs * 0.35); ctx.beginPath(); ctx.moveTo(HULL * cs, 0); ctx.lineTo(R * cs, 0); ctx.stroke();
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = Math.max(1, cs * 0.15); ctx.setLineDash([cs * 0.4, cs * 0.4]); ctx.beginPath(); ctx.moveTo(HULL * cs, 0); ctx.lineTo(R * cs, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(233,200,80,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(R * cs, 0, 1.1 * cs, 0, 6.2832); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(px, py, Math.max(3, cs * 0.45), 0, 6.2832); ctx.fill(); ctx.strokeStyle = '#e8be50'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#c9c9d4'; ctx.lineWidth = Math.max(2, cs * 0.3); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox + (dp[0] + 0.5) * cs, oy + (dp[1] + 0.5) * cs); ctx.stroke();
    ctx.fillStyle = '#e8be50'; ctx.beginPath(); ctx.arc(ox + (dp[0] + 0.5) * cs, oy + (dp[1] + 0.5) * cs, Math.max(2.5, cs * 0.35), 0, 6.2832); ctx.fill();
    if (d[0]) { /* last dump cell remembered for tests */ }
  }

  function updateHud() {
    var s = sim; $('hud-claim').textContent = (cur + 1) + '/' + CLAIMS.length;
    if (!s) { return; }
    $('hud-gold').textContent = s.gold.toFixed(1) + '/' + s.quota; $('bar-gold').style.width = clamp(s.gold / s.quota, 0, 1) * 100 + '%';
    $('hud-fuel').textContent = Math.max(0, Math.round(s.fuel / s.fuel0 * 100)) + '%'; $('bar-fuel').style.width = clamp(s.fuel / s.fuel0, 0, 1) * 100 + '%';
    $('hud-water').textContent = Math.round(s.L) + '%'; $('bar-water').style.width = s.L + '%';
    $('card-water').className = 'hud-card' + (s.L < 15 || s.L > 95 ? ' bad' : (s.L < 30 ? ' warn' : ''));
    $('hud-list').textContent = (s.list >= 0 ? '+' : '') + s.list.toFixed(0) + ' deg'; $('list-needle').style.left = (50 + clamp(s.list, -20, 20) * 2.5) + '%';
    $('card-list').className = 'hud-card' + (Math.abs(s.list) > 12 ? ' bad' : (Math.abs(s.list) > 6 ? ' warn' : ''));
    $('hud-feed').textContent = s.feed + (s.rec < 1 ? ' (' + Math.round(s.rec * 100) + '%)' : '');
    $('hud-gate').textContent = s.gate;
  }

  function warnings() {
    var s = sim, w = '';
    if (s.choke) { w = 'Stacker choked: move the boom to a clear spot'; } else if (Math.abs(s.list) > 12) { w = 'Dredge listing hard: swing the boom to the other side'; }
    else if (s.L < 20) { w = 'Pond low: open the intake gate (X)'; } else if (s.L > 95) { w = 'Pond overflowing: close the gate (Z)'; } else if (s.blocked === 'bedrock') { w = 'Ladder on bedrock: swing the other way'; }
    else if (s.blocked === 'hull') { w = 'Hull against the bank: swing back'; }
    if (w && w !== lastWarn) { showBanner(w, 'warn'); }
    lastWarn = w;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
    if (state === 'play' && sim) {
      var inp = { swing: (held.right ? 1 : 0) - (held.left ? 1 : 0), boom: (held.boomR ? 1 : 0) - (held.boomL ? 1 : 0) };
      tick(sim, inp, dt); warnings();
      if (sim.status !== 'play') { onEnd(); }
    }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) { $('banner').classList.add('hidden'); } }
    updateHud(); draw(); requestAnimationFrame(frame);
  }

  resize(); briefing(0); showMenu();
  requestAnimationFrame(function (t) { lastT = t; frame(t); });
}(typeof window !== 'undefined' ? window : globalThis));
