/* Isostasy Mantle - glacial melt rebound and crustal equilibrium sandbox.
 * Pure vanilla JS. The geophysics engine (createSim) is DOM free; the UI layer
 * is attached only when a document is present.
 *
 * Model: a thin elastic plate (flexural parameter alpha) floats on a viscous
 * mantle. Equilibrium deflection solves  alpha^4 w'''' + w = P  with
 * P = (sum of density * thickness of surface loads) / mantle density, which is
 * Archimedes buoyancy (local root depth) smoothed by plate flexure. The mantle
 * relaxes toward that equilibrium exponentially (viscous rebound). */
(function () {
  'use strict';

  var W = 900, H = 560;
  var N = 48;
  var RHO = { ice: 917, sed: 2200, rock: 2700, vol: 2900, mantle: 3300 };
  var LIM = { iceMax: 3200, sedMin: -300, sedMax: 1500, volMax: 1500 };
  var STEP = { ice: 400, sed: 200, vol: 300 };
  var LEVEL_COUNT = 14;
  var NAMES = ['Fjord Shelf', 'Drumlin Coast', 'Skerry Gate', 'Moraine Bay', 'Delta Plain', 'Island Arc', 'Basin Rim',
    'Ice Dome', 'Calving Gulf', 'Rift Shoulder', 'Caldera Lake', 'Thin Plate', 'Stiff Craton', 'Equilibrium Trial'];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------- flexure solve */
  function mirror(j) { return j < 0 ? -j - 1 : (j >= N ? 2 * N - 1 - j : j); }

  function greens(a4) {
    // build M = a4 * B + I with the five-point biharmonic stencil, then invert (Gauss-Jordan)
    var M = [], inv = [], i, j, k;
    for (i = 0; i < N; i++) {
      M.push(new Float64Array(N)); inv.push(new Float64Array(N)); inv[i][i] = 1;
    }
    var st = [[-2, 1], [-1, -4], [0, 6], [1, -4], [2, 1]];
    for (i = 0; i < N; i++) {
      for (k = 0; k < 5; k++) M[i][mirror(i + st[k][0])] += a4 * st[k][1];
      M[i][i] += 1;
    }
    for (i = 0; i < N; i++) {
      var p = i, best = Math.abs(M[i][i]);
      for (j = i + 1; j < N; j++) if (Math.abs(M[j][i]) > best) { best = Math.abs(M[j][i]); p = j; }
      if (p !== i) { var t1 = M[i]; M[i] = M[p]; M[p] = t1; var t2 = inv[i]; inv[i] = inv[p]; inv[p] = t2; }
      var d = M[i][i];
      for (j = 0; j < N; j++) { M[i][j] /= d; inv[i][j] /= d; }
      for (k = 0; k < N; k++) {
        if (k === i) continue;
        var f = M[k][i];
        if (f === 0) continue;
        for (j = 0; j < N; j++) { M[k][j] -= f * M[i][j]; inv[k][j] -= f * inv[i][j]; }
      }
    }
    return inv;
  }

  /* ------------------------------------------------------------------ sim */
  function loadP(sim, i) {
    var s = sim.S[i];
    return (RHO.ice * sim.I[i] + (s >= 0 ? RHO.sed * s : RHO.rock * s) + RHO.vol * sim.V[i]) / RHO.mantle;
  }

  function equilibrium(sim) {
    var P = new Float64Array(N), out = new Float64Array(N), i, j;
    for (i = 0; i < N; i++) P[i] = loadP(sim, i);
    for (i = 0; i < N; i++) {
      var sum = 0, row = sim.G[i];
      for (j = 0; j < N; j++) sum += row[j] * P[j];
      out[i] = sum;
    }
    return out;
  }

  function iceTotal(sim) { var t = 0; for (var i = 0; i < N; i++) t += sim.I[i]; return t; }
  function seaLevel(sim) { return clamp(sim.slMax * (sim.iceRef - iceTotal(sim)) / sim.iceRef, -sim.slMax, 2 * sim.slMax); }

  function groundAt(sim, i) { return sim.b0[i] + sim.S[i] + sim.V[i] - (sim.w[i] - sim.winit[i]); }

  function brush(c, i) {
    var d = i - c;
    if (Math.abs(d) > 4) return 0;
    return Math.exp(-d * d / (2 * 1.7 * 1.7));
  }

  function applyTool(sim, tool, col, sign) {
    if (sim.movesLeft <= 0) return false;
    var snap = { I: Array.prototype.slice.call(sim.I), S: Array.prototype.slice.call(sim.S), V: Array.prototype.slice.call(sim.V) };
    var changed = false, i, d, nv;
    for (i = 0; i < N; i++) {
      var wgt = brush(col, i);
      if (wgt < 0.02) continue;
      d = sign * STEP[tool] * wgt;
      if (tool === 'ice') { nv = clamp(sim.I[i] + d, 0, LIM.iceMax); if (nv !== sim.I[i]) { sim.I[i] = nv; changed = true; } }
      else if (tool === 'sed') { nv = clamp(sim.S[i] + d, LIM.sedMin, LIM.sedMax); if (nv !== sim.S[i]) { sim.S[i] = nv; changed = true; } }
      else { nv = clamp(sim.V[i] + d, 0, LIM.volMax); if (nv !== sim.V[i]) { sim.V[i] = nv; changed = true; } }
    }
    if (!changed) return false;
    sim.history.push(snap);
    sim.movesLeft--;
    sim.settleT = 0;
    return true;
  }

  function undo(sim) {
    if (!sim.history.length) return false;
    var s = sim.history.pop();
    for (var i = 0; i < N; i++) { sim.I[i] = s.I[i]; sim.S[i] = s.S[i]; sim.V[i] = s.V[i]; }
    sim.movesLeft++;
    sim.settleT = 0;
    return true;
  }

  function targetStatus(sim) {
    var sl = seaLevel(sim);
    return sim.targets.map(function (t) {
      var e = groundAt(sim, t.col) - sl;
      return { elev: e, ok: e >= t.min && e <= t.max };
    });
  }

  function maxRate(sim) {
    var weq = equilibrium(sim), m = 0;
    for (var i = 0; i < N; i++) m = Math.max(m, Math.abs(weq[i] - sim.w[i]));
    return m;
  }

  function step(sim, dt, speed) {
    if (sim.status !== 'play') return;
    var weq = equilibrium(sim);
    var k = 1 - Math.exp(-dt * (speed || 1) / sim.tau);
    var prev = sim.w, i;
    sim.flux = new Float64Array(N);
    var cum = 0;
    for (i = 0; i < N; i++) {
      var dw = (weq[i] - prev[i]) * k;
      sim.w[i] = prev[i] + dw;
      cum += dw;
      sim.flux[i] = cum;               // mantle mass flux needed to feed the change (conservation)
    }
    sim.t += dt;
    var stat = targetStatus(sim);
    var ok = stat.every(function (s) { return s.ok; });
    var resid = 0;
    for (i = 0; i < N; i++) resid = Math.max(resid, Math.abs(weq[i] - sim.w[i]));
    sim.resid = resid;
    if (ok && resid < 4) sim.settleT += dt * (speed || 1); else sim.settleT = 0;
    if (sim.settleT >= 1.5) {
      sim.status = 'won';
      var used = sim.moves - sim.movesLeft;
      sim.stars = used <= sim.par ? 3 : (used <= sim.par + 2 ? 2 : 1);
      sim.score = Math.round(1000 + sim.movesLeft * 150 + sim.stars * 300);
    } else if (sim.movesLeft <= 0 && resid < 2 && !ok) {
      sim.status = 'lost';
      sim.reason = 'Out of load moves and the crust has settled with targets unmet.';
    }
  }

  function makeLevel(levelIndex, seed) {
    var rnd = mulberry32((seed || 1) * 7919 + levelIndex * 104729);
    var a = [1.3, 1.6, 2.0, 2.4, 2.8, 3.2, 1.5, 3.6, 4.0, 2.2, 4.4, 1.2, 5.2, 3.0][levelIndex];
    var sim = {
      level: levelIndex, name: NAMES[levelIndex], a: a, G: greens(Math.pow(a, 4)),
      b0: new Float64Array(N), I: new Float64Array(N), S: new Float64Array(N), V: new Float64Array(N), w: new Float64Array(N), winit: new Float64Array(N),
      tau: 5.5 - Math.min(3, levelIndex * 0.2), slMax: 70 + levelIndex * 4, iceRef: 30000, t: 0, settleT: 0, flux: new Float64Array(N), resid: 0,
      status: 'play', reason: '', history: [], targets: [], moves: 0, movesLeft: 0, par: 0, stars: 0, score: 0
    };
    var i;
    // starting topography: coastal slope with a few hills; sea is at 0
    var ph = rnd() * 6.28, amp = 120 + rnd() * 160, base = -150 + rnd() * 250;
    for (i = 0; i < N; i++) {
      var x = i / (N - 1);
      sim.b0[i] = base + (x - 0.45) * 520 + amp * Math.sin(x * 9 + ph) * 0.8 + 60 * Math.sin(x * 23 + ph * 2);
    }
    // initial ice sheets
    var sheets = 1 + (levelIndex > 6 ? 1 : 0);
    for (var s = 0; s < sheets; s++) {
      var c = 8 + rnd() * (N - 16), wd = 4 + rnd() * 6, th = 1100 + rnd() * 1500;
      for (i = 0; i < N; i++) sim.I[i] = clamp(sim.I[i] + th * Math.exp(-Math.pow((i - c) / wd, 2)), 0, LIM.iceMax);
    }
    var tot = iceTotal(sim);
    sim.iceRef = Math.max(12000, tot);
    var weq0 = equilibrium(sim);
    for (i = 0; i < N; i++) { sim.w[i] = weq0[i]; sim.winit[i] = weq0[i]; }
    // hidden solution: random moves define the targets, so every puzzle is solvable
    var tools = ['ice', 'sed', 'vol'];
    var nSol = 3 + Math.floor(levelIndex * 0.5);
    var nT = 2 + Math.floor(levelIndex / 4);
    var tol = 60 - levelIndex * 2;
    function copyOf() {
      return { G: sim.G, b0: sim.b0, winit: sim.winit, I: Float64Array.from(sim.I), S: Float64Array.from(sim.S), V: Float64Array.from(sim.V),
        w: new Float64Array(N), slMax: sim.slMax, iceRef: sim.iceRef, movesLeft: 99, moves: 99, history: [], settleT: 0 };
    }
    var slStart = seaLevel(sim);
    for (var tries = 0; tries < 20; tries++) {
      var tmp = copyOf(), made = 0, guard = 0, moves = [];
      while (made < nSol && guard++ < 120) {
        var tool = tools[Math.floor(rnd() * 3)];
        var sign = (tool === 'ice' ? -1 : (rnd() < 0.7 ? 1 : -1));
        var mc = Math.floor(rnd() * N);
        if (applyTool(tmp, tool, mc, sign)) { made++; moves.push([tool, mc, sign]); }
      }
      var eq = equilibrium(tmp), sl = seaLevel(tmp);
      for (i = 0; i < N; i++) tmp.w[i] = eq[i];
      var targets = [];
      for (var q = 0; q < nT; q++) {
        var col = 3 + Math.floor((q + rnd() * 0.8) * (N - 6) / nT);
        var e = groundAt(tmp, col) - sl;
        targets.push({ col: col, min: Math.round(e - tol), max: Math.round(e + tol), center: Math.round(e) });
      }
      var already = targets.every(function (t) { var g = groundAt(sim, t.col) - slStart; return g >= t.min && g <= t.max; });
      sim.targets = targets; sim.par = made; sim.solution = moves;
      if (!already && made === nSol) break;
    }
    sim.moves = sim.par + 3; sim.movesLeft = sim.moves; sim.history = [];
    return sim;
  }

  function createSim(levelIndex, seed) {
    var li = clamp(levelIndex, 0, LEVEL_COUNT - 1);
    return makeLevel(li, seed);
  }

  var Engine = {
    N: N, LEVEL_COUNT: LEVEL_COUNT, NAMES: NAMES, createSim: createSim, step: step, applyTool: applyTool, undo: undo, equilibrium: equilibrium,
    greens: greens, seaLevel: seaLevel, groundAt: groundAt, targetStatus: targetStatus, maxRate: maxRate, RHO: RHO
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;
  window.IsostasyEngine = Engine;

  /* ================================================================== UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'isostasyMantle.v1';
  var save = { best: {} };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && parsed.best) save = parsed; }
  } catch (err) { save = { best: {} }; }
  function persist() { try { window.localStorage.setItem(STORE, JSON.stringify(save)); } catch (err) { /* storage unavailable */ } }
  function unlockedCount() {
    var n = 1;
    for (var i = 0; i < LEVEL_COUNT; i++) if (save.best[i]) n = Math.max(n, i + 2);
    return Math.min(n, LEVEL_COUNT);
  }

  var sim = null, levelIdx = 0, paused = true, soundOn = true, attempt = 0, running = false;
  var tool = 'ice', mode = 1, fast = false, cursor = 24, actx = null, lastHud = 0, pulses = [];
  var X0 = 30, CW = 840 / N, YZ = 225, SC = 0.22;
  function colX(i) { return X0 + (i + 0.5) * CW; }
  function ys(e) { return YZ - e * SC; }

  function audio() {
    if (!soundOn) return null;
    try {
      if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (err) { return null; }
  }
  function tone(freq, dur, type, vol, slide) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slide) o.frequency.linearRampToValueAtTime(slide, a.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.06, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur);
  }
  function say(msg) { $('status').textContent = msg; }

  function loadPuzzle(i) {
    levelIdx = clamp(i, 0, LEVEL_COUNT - 1);
    attempt++;
    sim = createSim(levelIdx, attempt + (Date.now() & 0xffff));
    pulses = [];
    buildTargetList();
    syncTools();
    updateHud(true);
    canvas.setAttribute('aria-label', 'Puzzle ' + (levelIdx + 1) + ', ' + sim.name + '. Cross-section of a crustal plate on the mantle. Place or melt ice, sediment and volcanic loads so that every shoreline target reaches its elevation band.');
    say('Puzzle ' + (levelIdx + 1) + ' ' + sim.name + '. ' + sim.targets.length + ' targets, ' + sim.moves + ' moves.');
  }

  function targetLabel(t, i) {
    var lo = t.min, hi = t.max;
    var kind = hi < 0 ? 'Drowned shelf' : (lo > 0 ? 'Dry land' : 'Shoreline');
    return 'T' + (i + 1) + ' ' + kind + ' at column ' + (t.col + 1) + ': ' + lo + ' to ' + hi + ' m';
  }
  function buildTargetList() {
    var ul = $('targets');
    ul.textContent = '';
    sim.targets.forEach(function (t, i) {
      var li = document.createElement('li');
      li.id = 'tg' + i;
      var lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = targetLabel(t, i);
      var val = document.createElement('span'); val.className = 'val'; val.id = 'tv' + i;
      li.appendChild(lab); li.appendChild(val);
      ul.appendChild(li);
    });
  }

  function syncTools() {
    ['ice', 'sed', 'vol'].forEach(function (t) {
      var b = $('tool-' + t);
      b.setAttribute('aria-pressed', t === tool ? 'true' : 'false');
      b.classList.toggle('on', t === tool);
    });
    $('modeBtn').textContent = mode > 0 ? 'Mode: Add' : 'Mode: Remove';
    $('modeBtn').setAttribute('aria-pressed', mode < 0 ? 'true' : 'false');
    $('fastBtn').setAttribute('aria-pressed', fast ? 'true' : 'false');
    $('fastBtn').textContent = fast ? 'Time: 4x' : 'Time: 1x';
    var label = { ice: ['Add ice', 'Melt ice'], sed: ['Deposit sediment', 'Erode'], vol: ['Build volcano', 'Remove volcano'] }[tool][mode > 0 ? 0 : 1];
    $('applyBtn').textContent = label + ' at column ' + (cursor + 1);
  }

  function setTool(t) { tool = t; syncTools(); }
  function apply(sign) {
    if (!sim || paused || sim.status !== 'play') return;
    var sg = sign || mode;
    if (applyTool(sim, tool, cursor, sg)) {
      pulses.push({ c: cursor, life: 1, tool: tool, sg: sg });
      tone(tool === 'ice' ? (sg > 0 ? 330 : 440) : (tool === 'sed' ? 220 : 160), 0.14, 'triangle', 0.06);
      say((sg > 0 ? 'Added ' : 'Removed ') + { ice: 'ice', sed: 'sediment', vol: 'volcanic rock' }[tool] + ' at column ' + (cursor + 1) + '. ' + sim.movesLeft + ' moves left.');
    } else if (sim.movesLeft <= 0) say('No moves left. Undo a move or wait for the crust to settle.');
    else say('Nothing to ' + (sg > 0 ? 'add' : 'remove') + ' there.');
    syncTools(); updateHud(true);
  }
  function doUndo() {
    if (!sim || paused || sim.status !== 'play') return;
    if (undo(sim)) { say('Undid the last move. ' + sim.movesLeft + ' moves left.'); tone(260, 0.1, 'sine', 0.05); }
    updateHud(true);
  }

  /* ------------------------------------------------------------ rendering */
  function render(ts) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    var sl = seaLevel(sim), i;
    var sky = ctx.createLinearGradient(0, 0, 0, YZ + 60);
    sky.addColorStop(0, '#142638'); sky.addColorStop(1, '#2c4d66');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // mantle
    var weq = equilibrium(sim);
    var mg = ctx.createLinearGradient(0, YZ + 60, 0, H);
    mg.addColorStop(0, '#a4421c'); mg.addColorStop(1, '#5a1c0c');
    ctx.fillStyle = mg; ctx.fillRect(0, YZ + 60, W, H - YZ - 60);
    // plate bottom (Archimedes root) and top
    var g = [], moho = [];
    for (i = 0; i < N; i++) { g.push(groundAt(sim, i)); moho.push(ys(g[i]) + Math.max(40, 100 + 0.7 * g[i] * SC)); }
    // sea
    ctx.fillStyle = 'rgba(40,120,190,0.78)';
    ctx.beginPath(); ctx.moveTo(0, ys(sl)); ctx.lineTo(W, ys(sl));
    ctx.lineTo(W, Math.max(ys(sl), ys(g[N - 1])));
    for (i = N - 1; i >= 0; i--) ctx.lineTo(colX(i), Math.max(ys(sl), ys(g[i])));
    ctx.lineTo(0, Math.max(ys(sl), ys(g[0]))); ctx.closePath(); ctx.fill();
    // crust body
    ctx.beginPath();
    ctx.moveTo(X0, ys(g[0]));
    for (i = 0; i < N; i++) ctx.lineTo(colX(i), ys(g[i]));
    ctx.lineTo(X0 + N * CW, ys(g[N - 1]));
    ctx.lineTo(X0 + N * CW, moho[N - 1]);
    for (i = N - 1; i >= 0; i--) ctx.lineTo(colX(i), moho[i]);
    ctx.lineTo(X0, moho[0]); ctx.closePath();
    var cg = ctx.createLinearGradient(0, YZ - 100, 0, YZ + 220);
    cg.addColorStop(0, '#8c8f94'); cg.addColorStop(1, '#4e5258');
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = '#1b1d20'; ctx.lineWidth = 1.5; ctx.stroke();
    // sediment and volcano layers
    for (i = 0; i < N; i++) {
      var x0 = X0 + i * CW;
      if (sim.S[i] > 4) { ctx.fillStyle = '#d2b078'; ctx.fillRect(x0, ys(g[i]), CW + 0.5, sim.S[i] * SC); }
      else if (sim.S[i] < -4) { ctx.fillStyle = 'rgba(20,38,56,0.65)'; ctx.fillRect(x0, ys(g[i]) - 0, CW + 0.5, 0); }
      if (sim.V[i] > 4) { ctx.fillStyle = '#7a2c22'; ctx.fillRect(x0, ys(g[i]) + Math.max(0, sim.S[i]) * SC, CW + 0.5, sim.V[i] * SC); }
    }
    // ice on top
    for (i = 0; i < N; i++) {
      if (sim.I[i] > 2) {
        var h = sim.I[i] * 0.075;
        ctx.fillStyle = 'rgba(236,246,255,0.95)';
        ctx.fillRect(X0 + i * CW, ys(g[i]) - h, CW + 0.5, h);
      }
    }
    // mantle flow arrows
    ctx.strokeStyle = '#ffcf9a'; ctx.fillStyle = '#ffcf9a'; ctx.lineWidth = 2;
    var cum = 0;
    for (i = 0; i < N; i++) {
      cum += (weq[i] - sim.w[i]) / sim.tau;   // m/s of vertical motion; positive = sinking
      if (i % 3 !== 1) continue;
      var len = clamp(cum * 1.1, -34, 34);
      if (Math.abs(len) < 2) continue;
      var ax = colX(i), ay = H - 34;
      ctx.beginPath(); ctx.moveTo(ax - len / 2, ay); ctx.lineTo(ax + len / 2, ay); ctx.stroke();
      var d = len > 0 ? 1 : -1;
      ctx.beginPath(); ctx.moveTo(ax + len / 2, ay); ctx.lineTo(ax + len / 2 - 6 * d, ay - 4); ctx.lineTo(ax + len / 2 - 6 * d, ay + 4); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,220,180,0.75)'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Viscous mantle flow', X0, H - 12);
    ctx.fillText('Crust root (Archimedes)', X0 + 4, YZ + 172);
    // sea level label
    ctx.fillStyle = '#bfe3ff'; ctx.fillText('Sea level ' + (sl >= 0 ? '+' : '') + sl.toFixed(0) + ' m', X0 + 4, ys(sl) - 4);
    ctx.strokeStyle = 'rgba(190,230,255,0.9)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(0, ys(sl)); ctx.lineTo(W, ys(sl)); ctx.stroke(); ctx.setLineDash([]);
    // targets
    var stat = targetStatus(sim);
    sim.targets.forEach(function (t, k) {
      var x = colX(t.col), top = ys(sl + t.max), bot = ys(sl + t.min);
      var ok = stat[k].ok;
      ctx.strokeStyle = ok ? '#6dff9a' : '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 9, top); ctx.lineTo(x + 9, top); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.moveTo(x - 9, bot); ctx.lineTo(x + 9, bot); ctx.stroke();
      var ey = ys(sl + stat[k].elev);
      ctx.fillStyle = ok ? '#6dff9a' : '#ff6b57'; ctx.beginPath(); ctx.arc(x, ey, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('T' + (k + 1), x, top - 7);
    });
    // cursor and brush
    ctx.fillStyle = mode > 0 ? 'rgba(255,255,255,0.13)' : 'rgba(255,107,87,0.16)';
    ctx.fillRect(X0 + (cursor - 3) * CW, 0, 7 * CW, YZ + 130);
    ctx.strokeStyle = mode > 0 ? '#fff' : '#ff6b57'; ctx.lineWidth = 2;
    ctx.strokeRect(colX(cursor) - CW / 2, 6, CW, YZ + 124);
    // pulses
    pulses.forEach(function (p) {
      ctx.strokeStyle = 'rgba(255,255,255,' + clamp(p.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(colX(p.c), ys(g[p.c]), 8 + (1 - p.life) * 40, 0, Math.PI * 2); ctx.stroke();
    });
    if (sim.status === 'play' && sim.settleT > 0) {
      ctx.fillStyle = '#6dff9a'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('Holding equilibrium ' + (sim.settleT / 1.5 * 100).toFixed(0) + '%', W - 14, 24);
    }
  }

  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 90) return;
    lastHud = now;
    var stat = targetStatus(sim), met = 0;
    stat.forEach(function (s, i) {
      if (s.ok) met++;
      var el = $('tv' + i);
      el.textContent = (s.elev >= 0 ? '+' : '') + s.elev.toFixed(0) + ' m';
      $('tg' + i).className = s.ok ? 'ok' : '';
    });
    $('hudPuzzle').textContent = (levelIdx + 1) + '/' + LEVEL_COUNT + ' ' + sim.name;
    $('hudMoves').textContent = sim.movesLeft + '/' + sim.moves;
    $('hudSea').textContent = (seaLevel(sim) >= 0 ? '+' : '') + seaLevel(sim).toFixed(0) + ' m';
    $('hudMet').textContent = met + '/' + sim.targets.length;
    $('hudSettle').textContent = sim.resid < 4 ? 'settled' : sim.resid.toFixed(0) + ' m to go';
    $('undoBtn').disabled = !sim.history.length;
  }

  /* ---------------------------------------------------------- game loop */
  var lastTs = 0;
  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!paused && sim.status === 'play') {
      step(sim, dt, fast ? 4 : 1);
      pulses.forEach(function (p) { p.life -= dt * 1.5; });
      pulses = pulses.filter(function (p) { return p.life > 0; });
      if (sim.status !== 'play') finishPuzzle();
    }
    render(ts);
    updateHud(false);
    requestAnimationFrame(frame);
  }

  function finishPuzzle() {
    var won = sim.status === 'won';
    if (won) {
      var prev = save.best[levelIdx];
      if (!prev || sim.score > prev.score) save.best[levelIdx] = { score: sim.score, stars: sim.stars };
      persist();
      tone(523, 0.2, 'sine', 0.07); setTimeout(function () { tone(784, 0.3, 'sine', 0.07); }, 180);
    } else tone(150, 0.5, 'sawtooth', 0.06, 60);
    updateHud(true);
    $('resTitle').textContent = won ? 'Equilibrium reached' : 'Puzzle failed';
    $('resBody').textContent = won
      ? 'All targets hold with the crust settled, using ' + (sim.moves - sim.movesLeft) + ' of ' + sim.moves + ' moves (par ' + sim.par + '). Score ' + sim.score + '. Stars ' + sim.stars + ' of 3.'
      : sim.reason;
    $('resNext').hidden = !(won && levelIdx < LEVEL_COUNT - 1);
    $('resultOverlay').hidden = false;
    $('resRetry').focus();
    say($('resTitle').textContent + '. ' + $('resBody').textContent);
  }

  /* ----------------------------------------------------------- overlays */
  function buildLevelGrid() {
    var grid = $('levelGrid');
    grid.textContent = '';
    var open = unlockedCount();
    for (var i = 0; i < LEVEL_COUNT; i++) {
      (function (i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'lvl';
        var best = save.best[i];
        var n = document.createElement('strong'); n.textContent = String(i + 1);
        var nm = document.createElement('span'); nm.textContent = NAMES[i];
        var st = document.createElement('em'); st.textContent = best ? (best.stars + ' of 3 stars') : (i < open ? 'ready' : 'locked');
        b.appendChild(n); b.appendChild(nm); b.appendChild(st);
        b.disabled = i >= open;
        b.setAttribute('aria-label', 'Puzzle ' + (i + 1) + ' ' + NAMES[i] + ', ' + (best ? best.stars + ' stars' : (i < open ? 'unlocked' : 'locked')));
        b.addEventListener('click', function () { startPuzzle(i); });
        grid.appendChild(b);
      })(i);
    }
  }
  function showMenu() {
    paused = true;
    buildLevelGrid();
    $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true; $('menuOverlay').hidden = false;
    var first = $('levelGrid').querySelector('button:not([disabled])');
    if (first) first.focus();
  }
  function startPuzzle(i) {
    loadPuzzle(i);
    $('menuOverlay').hidden = true; $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true;
    paused = false;
    audio();
    canvas.focus();
  }
  function setPaused(p) {
    if (!sim || sim.status !== 'play' || !$('menuOverlay').hidden) return;
    paused = p;
    $('pauseOverlay').hidden = !p;
    $('pauseBtn').setAttribute('aria-pressed', p ? 'true' : 'false');
    if (p) $('resumeBtn').focus(); else canvas.focus();
  }
  var helpOpener = null;
  function openHelp() {
    helpOpener = document.activeElement;
    if (sim && sim.status === 'play' && $('menuOverlay').hidden && !paused) setPaused(true);
    $('helpModal').hidden = false; $('helpClose').focus();
  }
  function closeHelp() { $('helpModal').hidden = true; if (helpOpener && helpOpener.focus) helpOpener.focus(); }

  /* ------------------------------------------------------------- input */
  function colFromEvent(ev) {
    var r = canvas.getBoundingClientRect();
    var x = (ev.clientX - r.left) * (W / r.width);
    return clamp(Math.floor((x - X0) / CW), 0, N - 1);
  }
  canvas.addEventListener('pointermove', function (ev) { cursor = colFromEvent(ev); syncTools(); });
  canvas.addEventListener('pointerdown', function (ev) {
    cursor = colFromEvent(ev);
    apply(ev.shiftKey ? -mode : mode);
    ev.preventDefault();
  });
  canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (!$('helpModal').hidden) { if (k === 'Escape' || k === 'h') { closeHelp(); ev.preventDefault(); } return; }
    if (k === 'h' || k === '?') { openHelp(); ev.preventDefault(); return; }
    if (!$('menuOverlay').hidden) return;
    var onBody = ev.target === document.body || ev.target === canvas;
    if (k === 'p' || k === 'Escape') { setPaused(!paused); ev.preventDefault(); return; }
    if (k === 'r') { startPuzzle(levelIdx); ev.preventDefault(); return; }
    if (k === 'm') { showMenu(); return; }
    if (!onBody) return;
    if (k === 'ArrowLeft' || k === 'a') { cursor = clamp(cursor - (ev.shiftKey ? 4 : 1), 0, N - 1); syncTools(); ev.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd') { cursor = clamp(cursor + (ev.shiftKey ? 4 : 1), 0, N - 1); syncTools(); ev.preventDefault(); }
    else if (k === '1') { setTool('ice'); }
    else if (k === '2') { setTool('sed'); }
    else if (k === '3') { setTool('vol'); }
    else if (k === 'x') { mode = -mode; syncTools(); }
    else if (k === 'f') { fast = !fast; syncTools(); }
    else if (k === 'z') { doUndo(); }
    else if (k === ' ' || k === 'Enter') { apply(0); ev.preventDefault(); }
  });
  window.addEventListener('blur', function () { if (sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      running = false;
      if (actx) { try { actx.close(); } catch (err) { /* already closed */ } actx = null; }
    }
  });

  ['ice', 'sed', 'vol'].forEach(function (t) { $('tool-' + t).addEventListener('click', function () { setTool(t); }); });
  $('modeBtn').addEventListener('click', function () { mode = -mode; syncTools(); });
  $('fastBtn').addEventListener('click', function () { fast = !fast; syncTools(); });
  $('applyBtn').addEventListener('click', function () { apply(0); });
  $('undoBtn').addEventListener('click', doUndo);
  $('curL').addEventListener('click', function () { cursor = clamp(cursor - 1, 0, N - 1); syncTools(); });
  $('curR').addEventListener('click', function () { cursor = clamp(cursor + 1, 0, N - 1); syncTools(); });
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('soundBtn').addEventListener('click', function () {
    soundOn = !soundOn; $('soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false'); $('soundBtn').classList.toggle('off', !soundOn);
  });
  $('helpBtn').addEventListener('click', openHelp);
  $('menuHelp').addEventListener('click', openHelp);
  $('helpClose').addEventListener('click', closeHelp);
  $('helpModal').addEventListener('click', function (ev) { if (ev.target === $('helpModal')) closeHelp(); });
  $('restartBtn').addEventListener('click', function () { startPuzzle(levelIdx); });
  $('menuBtn').addEventListener('click', showMenu);
  $('resRetry').addEventListener('click', function () { startPuzzle(levelIdx); });
  $('resNext').addEventListener('click', function () { startPuzzle(levelIdx + 1); });
  $('resMenu').addEventListener('click', showMenu);
  $('pauseMenu').addEventListener('click', showMenu);

  window.IsostasyMantle = {
    get sim() { return sim; }, loadPuzzle: loadPuzzle, apply: function (t, c, sg) { return applyTool(sim, t, c, sg); }, startPuzzle: startPuzzle,
    setCursor: function (c) { cursor = clamp(c, 0, N - 1); syncTools(); },
    advance: function (sec, speed) {
      var n = Math.round(sec / 0.05);
      for (var i = 0; i < n && sim.status === 'play'; i++) step(sim, 0.05, speed || 1);
      if (sim.status !== 'play') finishPuzzle();
      updateHud(true);
    }
  };

  loadPuzzle(0);
  showMenu();
  running = true;
  requestAnimationFrame(function (t) { lastTs = t; frame(t); });
})();
