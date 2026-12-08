/* Jigsaw Router - scroll-saw blade tension and marquetry inlay woodcraft.
 * Pure vanilla JS. The cutting model (createSim) is DOM free; the UI layer is
 * attached only when a document is present. Units: pixels and seconds on a
 * 900 x 560 veneer sheet. The cutter dot stands for the fixed pin blade; the
 * sheet is shown still and the blade point moves, which is the same relative
 * motion as feeding the veneer past the blade. */
(function () {
  'use strict';

  var W = 900, H = 560;
  var CX = 450, CY = 290;               // pattern centre on the sheet
  var FEED_MAX = 80;                    // px/s at full feed
  var SPACING = 5;                      // outline sample spacing
  var R_MIN = 26;                       // tightest turn the bare blade can make
  var R_RELIEF = 8;                     // tightest turn inside a relief cut
  var RPM_LEVELS = [400, 750, 1100, 1450, 1800];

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
  function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  /* --------------------------------------------------------------- patterns */
  function sampleFn(fn, n) { var p = []; for (var i = 0; i < n; i++) p.push(fn(i / n * Math.PI * 2, i / n)); return p; }
  function polyPts(verts) { return verts; }
  function star(points, rOut, rIn) {
    var p = [];
    for (var i = 0; i < points * 2; i++) {
      var r = i % 2 === 0 ? rOut : rIn, a = -Math.PI / 2 + i * Math.PI / points;
      p.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return p;
  }

  var PATTERNS = [
    { name: 'Round Medallion', size: 150, pts: function () { return sampleFn(function (t) { return [Math.cos(t), Math.sin(t)]; }, 140); } },
    { name: 'Oval Cartouche', size: 160, pts: function () { return sampleFn(function (t) { return [Math.cos(t) * 1.25, Math.sin(t) * 0.8]; }, 160); } },
    { name: 'Soft Square', size: 140, pts: function () {
      var p = [], n = 200;
      for (var i = 0; i < n; i++) {
        var t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        p.push([Math.sign(c) * Math.pow(Math.abs(c), 0.55), Math.sign(s) * Math.pow(Math.abs(s), 0.55)]);
      }
      return p;
    } },
    { name: 'Teardrop', size: 150, pts: function () {
      return sampleFn(function (t) { var s = Math.sin(t / 2); return [Math.sin(t) * s * s * 1.2, -Math.cos(t) * 0.95 + 0.05]; }, 180);
    } },
    { name: 'Laurel Leaf', size: 190, pts: function () {
      // pointed leaf from two circular arcs
      var p = [], n = 90, i, R = 1.5, d = 1.1;
      for (i = 0; i <= n; i++) { var a = -0.88 + 1.76 * i / n; p.push([Math.sin(a) * R * 0.78, Math.cos(a) * R - d]); }
      for (i = 0; i <= n; i++) { var b = 0.88 - 1.76 * i / n; p.push([-Math.sin(b) * R * 0.78, Math.cos(b) * R - d]); }
      return p;
    } },
    { name: 'Diamond Inlay', size: 160, pts: function () { return polyPts([[0, -1], [0.75, 0], [0, 1], [-0.75, 0]]); } },
    { name: 'Valentine Heart', size: 150, pts: function () {
      return sampleFn(function (t) { return [16 * Math.pow(Math.sin(t), 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]; }, 220);
    } },
    { name: 'Crescent Moon', size: 160, pts: function () {
      var p = [], n = 90, i;
      for (i = 0; i <= n; i++) { var a = -Math.PI * 0.5 - 1.2 + (2.4 * i / n) + 0; p.push([Math.cos(a), Math.sin(a)]); }
      for (i = 0; i <= n; i++) { var b = -Math.PI * 0.5 + 1.2 - (2.4 * i / n); p.push([0.45 + Math.cos(b) * 0.82, Math.sin(b) * 0.9]); }
      return p;
    } },
    { name: 'Five-Point Star', size: 170, pts: function () { return star(5, 1, 0.42); } },
    { name: 'Angel Fish', size: 160, pts: function () {
      var p = [], n = 80, i;
      for (i = 0; i <= n; i++) { var t = i / n; p.push([-1 + t * 1.55, -Math.sin(t * Math.PI) * 0.55 * (1 - 0.25 * t)]); }
      p.push([1, -0.5]); p.push([0.75, 0]); p.push([1, 0.5]);
      for (i = n; i >= 0; i--) { var u = i / n; p.push([-1 + u * 1.55, Math.sin(u * Math.PI) * 0.55 * (1 - 0.25 * u)]); }
      return p;
    } },
    { name: 'Three-Petal Tulip', size: 150, pts: function () {
      return polyPts([[-0.62, -0.35], [-0.32, -0.95], [0, -0.45], [0.32, -0.95], [0.62, -0.35], [0.55, 0.15], [0.25, 0.5], [0.12, 0.55], [0.12, 1], [-0.12, 1], [-0.12, 0.55], [-0.25, 0.5], [-0.55, 0.15]]);
    } },
    { name: 'Sun Gear', size: 160, pts: function () { return star(8, 1, 0.78); } },
    { name: 'Pinwheel Star', size: 175, pts: function () { return star(7, 1, 0.3); } }
  ];

  function resample(raw) {
    var pts = [], i;
    var closed = raw.slice(); closed.push(raw[0]);
    var acc = 0;
    pts.push(closed[0].slice());
    for (i = 1; i < closed.length; i++) {
      var a = closed[i - 1], b = closed[i];
      var seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg < 1e-9) continue;
      var pos = SPACING - acc;
      while (pos <= seg) {
        var f = pos / seg;
        pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        pos += SPACING;
      }
      acc = seg - (pos - SPACING);
    }
    return pts;
  }

  function buildPattern(idx) {
    var P = PATTERNS[idx];
    var raw = P.pts().map(function (p) { return [CX + p[0] * P.size, CY + p[1] * P.size]; });
    var pts = resample(raw);
    // close: drop a final point that sits on the start
    if (Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < SPACING * 0.6) pts.pop();
    var n = pts.length, tan = [], corners = [], i;
    for (i = 0; i < n; i++) {
      var a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      tan.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    }
    // sharp corners: heading change over a +/-3 sample window
    var k = 3, mark = [];
    for (i = 0; i < n; i++) {
      var h1 = Math.atan2(pts[i][1] - pts[(i - k + n) % n][1], pts[i][0] - pts[(i - k + n) % n][0]);
      var h2 = Math.atan2(pts[(i + k) % n][1] - pts[i][1], pts[(i + k) % n][0] - pts[i][0]);
      mark.push(Math.abs(wrapPi(h2 - h1)));
    }
    for (i = 0; i < n; i++) {
      if (mark[i] > 0.9 && mark[i] >= mark[(i - 1 + n) % n] && mark[i] >= mark[(i + 1) % n]) {
        var near = corners.some(function (c) { return Math.abs(c - i) < 5 || Math.abs(c - i) > n - 5; });
        if (!near) corners.push(i);
      }
    }
    // start the cut at a straight-ish entry point on the first sample
    var length = n * SPACING;
    return { name: P.name, pts: pts, tan: tan, n: n, corners: corners, length: length };
  }

  /* ------------------------------------------------------------------- sim */
  var LEVEL_COUNT = PATTERNS.length;

  function createSim(levelIndex, seed) {
    var li = clamp(levelIndex, 0, LEVEL_COUNT - 1);
    var pat = buildPattern(li);
    var rnd = mulberry32((seed || 1) + li * 977);
    var p0 = pat.pts[0];
    return {
      level: li, pat: pat, rnd: rnd, t: 0, status: 'play', reason: '', timeLimit: 80 + li * 6,
      x: p0[0], y: p0[1], th: pat.tan[0], feed: 0, feedCmd: 0, rpmIdx: 2, relief: false,
      stress: 0, over: 0, blades: 3, snaps: 0, fitGood: 0, fitTotal: 0, errSum: 0, errN: 0, dev: 0,
      covered: new Uint8Array(pat.n), coverage: 0, cutTrail: [[p0[0], p0[1], 0]], burn: [], pausedUntil: 0, events: [],
      balance: 1, wander: 0, lastCov: 0, startIdx: 0, steer: 0, reliefs: 0, hasMoved: false
    };
  }

  function nearestOnPath(sim, x, y) {
    var pts = sim.pat.pts, n = sim.pat.n, best = 1e18, bi = 0, i;
    for (i = 0; i < n; i++) {
      var dx = pts[i][0] - x, dy = pts[i][1] - y, d = dx * dx + dy * dy;
      if (d < best) { best = d; bi = i; }
    }
    // refine on the neighbouring segments
    var bd = Math.sqrt(best);
    for (var s = -1; s <= 0; s++) {
      var a = pts[(bi + s + n) % n], b = pts[(bi + s + 1 + n) % n];
      var sx = b[0] - a[0], sy = b[1] - a[1], L2 = sx * sx + sy * sy;
      if (L2 < 1e-9) continue;
      var t = clamp(((x - a[0]) * sx + (y - a[1]) * sy) / L2, 0, 1);
      var d2 = Math.hypot(x - (a[0] + sx * t), y - (a[1] + sy * t));
      if (d2 < bd) bd = d2;
    }
    return { i: bi, d: bd };
  }

  function idealFeed(rpmIdx) { return 0.18 + 0.72 * (RPM_LEVELS[rpmIdx] / 1800); }

  function snapBlade(sim) {
    sim.snaps++; sim.blades--;
    sim.events.push({ type: 'snap' });
    sim.stress = 0; sim.over = 0; sim.feed = 0; sim.feedCmd = 0;
    if (sim.blades <= 0) { sim.status = 'lost'; sim.reason = 'All three blades snapped on tight turns at speed.'; return; }
    // rethread at the last point that was cleanly cut
    var n = sim.pat.n, i = sim.lastCov;
    var back = Math.max(0, i - 6);
    sim.x = sim.pat.pts[back][0]; sim.y = sim.pat.pts[back][1]; sim.th = sim.pat.tan[back];
    sim.pausedUntil = sim.t + 1.2;
    sim.cutTrail.push(null);
    sim.cutTrail.push([sim.x, sim.y, 0]);
  }

  function step(sim, dt, inp) {
    if (sim.status !== 'play') return;
    sim.t += dt;
    if (sim.t >= sim.timeLimit) { sim.status = 'lost'; sim.reason = 'Time ran out with the pattern uncut.'; return; }
    if (sim.t < sim.pausedUntil) return;
    var pat = sim.pat, rpmF = RPM_LEVELS[sim.rpmIdx] / 1800;
    sim.relief = !!inp.relief;
    // feed command
    sim.feedCmd = clamp(sim.feedCmd + (inp.feed || 0) * 0.9 * dt, 0, 1);
    if (sim.relief) sim.feedCmd = Math.min(sim.feedCmd, 0.3);
    sim.feed += (sim.feedCmd - sim.feed) * Math.min(1, dt * 5);
    var v = sim.feed * FEED_MAX;
    var u = clamp(inp.steer || 0, -1, 1);
    sim.steer = u;
    // steering authority
    var rMin = sim.relief ? R_RELIEF : R_MIN;
    var omega = u * (sim.relief ? Math.max(v / rMin, 1.8) : v / rMin);
    // chip load balance: feed against strokes per minute
    var ideal = idealFeed(sim.rpmIdx);
    var c = sim.feed / ideal;
    sim.balance = c;
    // lateral wander when forced
    var wander = Math.max(0, c - 1.15) * 0.5;
    sim.wander = wander;
    sim.th += omega * dt + (wander > 0 ? (sim.rnd() - 0.5) * wander * 2.4 * dt * Math.min(1, v / 20) : 0);
    sim.x += Math.cos(sim.th) * v * dt;
    sim.y += Math.sin(sim.th) * v * dt;
    sim.x = clamp(sim.x, 20, W - 20); sim.y = clamp(sim.y, 20, H - 20);
    if (v > 1) sim.hasMoved = true;
    // blade stress: lateral deflection from commanded turn at feed, overfeed, minus relaxation
    var bend = 1.9 * sim.feed * Math.abs(u) * (sim.relief ? 0.2 : 1) * (1.3 - 0.45 * rpmF);
    var overfeed = 1.4 * Math.max(0, c - 1.15) * (v > 4 ? 1 : 0);
    sim.stress = clamp(sim.stress + (bend + overfeed - 0.5) * dt, 0, 1.3);
    if (sim.stress > 1) {
      sim.over += dt;
      if (sim.over > 0.25) { snapBlade(sim); return; }
    } else sim.over = Math.max(0, sim.over - dt * 2);
    // fit measurement and coverage
    var np = nearestOnPath(sim, sim.x, sim.y);
    sim.dev = np.d;
    if (v > 3 || (sim.relief && Math.abs(u) > 0.05)) {
      if (sim.relief) {
        var lr = sim.cutTrail[sim.cutTrail.length - 1];
        if (!lr || Math.hypot(lr[0] - sim.x, lr[1] - sim.y) > 2) sim.cutTrail.push([sim.x, sim.y, 2]);
      } else {
        sim.fitTotal += dt;
        sim.errSum += np.d * dt; sim.errN += dt;
        if (np.d <= 4) sim.fitGood += dt; else if (np.d <= 9) sim.fitGood += dt * (1 - (np.d - 4) / 5) * 0.6;
        var last = sim.cutTrail[sim.cutTrail.length - 1];
        if (!last || Math.hypot(last[0] - sim.x, last[1] - sim.y) > 2) sim.cutTrail.push([sim.x, sim.y, c < 0.55 ? 1 : 0]);
        if (c < 0.55) { sim.burn.push([sim.x, sim.y]); if (sim.burn.length > 300) sim.burn.shift(); }
      }
      if (np.d <= 7) {
        // mark samples within reach of the kerf (relief cuts along the line count too)
        for (var d = -2; d <= 2; d++) {
          var idx = (np.i + d + pat.n) % pat.n;
          if (Math.hypot(pat.pts[idx][0] - sim.x, pat.pts[idx][1] - sim.y) <= 8) sim.covered[idx] = 1;
        }
      }
    }
    // coverage count and the furthest cleanly cut stretch
    var cnt = 0, lc = 0, run = true;
    for (var i = 0; i < pat.n; i++) {
      if (sim.covered[i]) { cnt++; if (run) lc = i; } else run = false;
    }
    sim.coverage = cnt / pat.n;
    sim.lastCov = lc;
    if (sim.coverage >= 0.97) finish(sim);
  }

  function fitPercent(sim) {
    if (sim.fitTotal < 0.5) return 0;
    return Math.round(clamp(sim.fitGood / sim.fitTotal, 0, 1) * 100);
  }

  function finish(sim) {
    sim.status = 'won';
    sim.fit = fitPercent(sim);
    sim.meanErr = sim.errN > 0 ? sim.errSum / sim.errN : 0;
    sim.stars = (sim.fit >= 88 && sim.snaps === 0) ? 3 : (sim.fit >= 72 && sim.snaps <= 1 ? 2 : 1);
    sim.score = Math.round(sim.fit * 10 + sim.blades * 200 + Math.max(0, sim.timeLimit - sim.t) * 4 + sim.stars * 250);
    sim.events.push({ type: 'done' });
  }

  var Engine = {
    PATTERNS: PATTERNS, LEVEL_COUNT: LEVEL_COUNT, createSim: createSim, step: step, buildPattern: buildPattern, fitPercent: fitPercent,
    idealFeed: idealFeed, RPM_LEVELS: RPM_LEVELS, W: W, H: H, FEED_MAX: FEED_MAX, nearestOnPath: nearestOnPath
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;
  window.JigsawEngine = Engine;

  /* ================================================================== UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'jigsawRouter.v1';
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
  var held = {}, lastHud = 0, actx = null, sawOsc = null, sawGain = null, grain = null, flash = 0;

  function audio() {
    if (!soundOn) return null;
    try {
      if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (err) { return null; }
  }
  function ensureSaw() {
    var a = audio();
    if (!a || sawOsc) return;
    sawOsc = a.createOscillator(); sawGain = a.createGain();
    sawOsc.type = 'sawtooth'; sawOsc.frequency.value = 120; sawGain.gain.value = 0;
    sawOsc.connect(sawGain); sawGain.connect(a.destination); sawOsc.start();
  }
  function sawSound() {
    if (!sawOsc || !actx) return;
    var on = soundOn && !paused && sim && sim.status === 'play' && sim.feed > 0.02;
    var t = actx.currentTime;
    sawOsc.frequency.setTargetAtTime(70 + RPM_LEVELS[sim.rpmIdx] * 0.05, t, 0.05);
    sawGain.gain.setTargetAtTime(on ? 0.012 + 0.02 * sim.stress : 0, t, 0.05);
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

  function loadPattern(i) {
    levelIdx = clamp(i, 0, LEVEL_COUNT - 1);
    attempt++;
    sim = createSim(levelIdx, (Date.now() & 0xffffff) + attempt * 7919);
    held = {}; grain = null; flash = 0;
    updateHud(true);
    canvas.setAttribute('aria-label', 'Marquetry pattern ' + (levelIdx + 1) + ', ' + sim.pat.name + '. Steer the blade along the pencil line, balance feed against stroke speed and use relief cuts at sharp corners.');
    say('Pattern ' + (levelIdx + 1) + ' ' + sim.pat.name + '. ' + sim.pat.corners.length + ' sharp corners need relief cuts.');
  }

  /* ------------------------------------------------------------ rendering */
  function makeGrain() {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#c9954f'); grd.addColorStop(0.5, '#d9a860'); grd.addColorStop(1, '#bf8845');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    var r = mulberry32(levelIdx * 53 + 11);
    for (var i = 0; i < 90; i++) {
      var y = r() * H, a = 0.05 + r() * 0.12;
      g.strokeStyle = 'rgba(90,50,15,' + a.toFixed(2) + ')'; g.lineWidth = 0.8 + r() * 1.6;
      g.beginPath(); g.moveTo(0, y);
      for (var x = 0; x <= W; x += 60) g.lineTo(x, y + Math.sin(x * 0.01 + i) * (6 + r() * 4));
      g.stroke();
    }
    return c;
  }

  function render(ts) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    if (!grain) grain = makeGrain();
    ctx.drawImage(grain, 0, 0, W, H);
    var pat = sim.pat, i;
    // pencil outline with cut progress
    ctx.lineWidth = 2;
    for (i = 0; i < pat.n; i++) {
      var a = pat.pts[i], b = pat.pts[(i + 1) % pat.n];
      ctx.strokeStyle = sim.covered[i] ? 'rgba(60,35,10,0.18)' : 'rgba(40,25,10,0.8)';
      if (!sim.covered[i]) ctx.setLineDash([6, 4]); else ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.setLineDash([]);
    // relief markers at sharp corners
    pat.corners.forEach(function (ci) {
      var p = pat.pts[ci];
      ctx.strokeStyle = sim.covered[ci] ? 'rgba(90,70,40,0.3)' : '#fff6d6'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, Math.PI * 2); ctx.stroke();
    });
    // start marker
    ctx.fillStyle = '#2d6a3a'; ctx.beginPath(); ctx.arc(pat.pts[0][0], pat.pts[0][1], 4, 0, Math.PI * 2); ctx.fill();
    // burn marks
    ctx.fillStyle = 'rgba(80,20,5,0.5)';
    sim.burn.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2); ctx.fill(); });
    // cut kerf
    var prev = null;
    sim.cutTrail.forEach(function (p) {
      if (!p) { prev = null; return; }
      if (prev) {
        ctx.strokeStyle = p[2] === 2 ? '#c4571f' : '#1a0f06';
        ctx.lineWidth = p[2] === 2 ? 2 : 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
      }
      prev = p;
    });
    // blade pin: the reciprocating needle shown as a vertical stroke
    var bx = sim.x, by = sim.y;
    var stroke = reduceMotion ? 0 : Math.sin(ts * 0.001 * RPM_LEVELS[sim.rpmIdx] / 60 * Math.PI * 2) * 7 * Math.min(1, 0.4 + sim.feed);
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by - 26 + stroke); ctx.lineTo(bx, by + 4 + stroke); ctx.stroke();
    ctx.fillStyle = sim.stress > 0.77 ? '#ff6b57' : (sim.relief ? '#ff9a4d' : '#6ccf9a');
    ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1a0f06'; ctx.lineWidth = 1.5; ctx.stroke();
    // heading arrow
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(sim.th) * 22, by + Math.sin(sim.th) * 22); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(bx + Math.cos(sim.th) * 22, by + Math.sin(sim.th) * 22, 3, 0, Math.PI * 2); ctx.fill();
    // deviation label
    if (sim.dev > 5 && sim.t > sim.pausedUntil) {
      ctx.fillStyle = 'rgba(40,10,5,0.85)'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('off line ' + sim.dev.toFixed(0) + ' px', bx + 12, by - 12);
    }
    if (sim.t < sim.pausedUntil) {
      ctx.fillStyle = 'rgba(20,10,5,0.78)'; ctx.fillRect(0, H / 2 - 28, W, 56);
      ctx.fillStyle = '#ffd9a0'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Blade snapped - fitting a new blade (' + sim.blades + ' left)', W / 2, H / 2 + 7);
    }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,90,60,' + (flash * 0.35).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 90) return;
    lastHud = now;
    $('hudPattern').textContent = (levelIdx + 1) + '/' + LEVEL_COUNT + ' ' + sim.pat.name;
    $('hudBlades').textContent = String(sim.blades);
    $('hudFit').textContent = fitPercent(sim) + '%';
    $('hudCut').textContent = Math.round(sim.coverage * 100) + '%';
    $('hudTime').textContent = Math.max(0, Math.ceil(sim.timeLimit - sim.t)) + ' s';
    $('hudRpm').textContent = RPM_LEVELS[sim.rpmIdx] + ' spm';
    $('hudFeed').textContent = Math.round(sim.feed * 100) + '% (ideal ' + Math.round(idealFeed(sim.rpmIdx) * 100) + '%)';
    $('stressFill').style.width = clamp(sim.stress / 1.3, 0, 1) * 100 + '%';
    $('stressFill').className = sim.stress > 0.77 ? 'hot' : '';
    $('stressBar').setAttribute('aria-valuenow', String(Math.round(sim.stress * 100)));
    var bal = clamp(sim.balance / 2, 0, 1) * 100;
    $('balFill').style.left = Math.min(50, bal) + '%';
    $('balFill').style.width = Math.max(1.5, Math.abs(bal - 50)) + '%';
    var state = sim.feed < 0.03 ? 'idle' : (sim.balance > 1.15 ? 'forcing' : (sim.balance < 0.55 ? 'burning' : 'balanced'));
    $('balFill').className = state;
    $('balText').textContent = state === 'forcing' ? 'Feeding too fast for the strokes: blade bends' : (state === 'burning' ? 'Too slow for the strokes: scorching' : (state === 'idle' ? 'Blade idle' : 'Feed and strokes balanced'));
    $('balBar').setAttribute('aria-valuenow', String(Math.round(sim.balance * 100)));
    $('reliefBtn').setAttribute('aria-pressed', sim.relief ? 'true' : 'false');
    $('reliefBtn').classList.toggle('down', sim.relief);
  }

  function handleEvents() {
    for (var i = 0; i < sim.events.length; i++) {
      var e = sim.events[i];
      if (e.type === 'snap') { tone(900, 0.2, 'square', 0.08, 200); flash = 1; say('Blade snapped. ' + sim.blades + ' blades left.'); }
      else if (e.type === 'done') { tone(523, 0.2, 'sine', 0.07); setTimeout(function () { tone(784, 0.3, 'sine', 0.07); }, 180); }
    }
    sim.events.length = 0;
  }

  /* ---------------------------------------------------------- game loop */
  var lastTs = 0, acc = 0;
  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!paused && sim.status === 'play') {
      var inp = { feed: (held.up ? 1 : 0) - (held.down ? 1 : 0), steer: (held.right ? 1 : 0) - (held.left ? 1 : 0), relief: !!held.relief };
      acc += dt;
      while (acc >= 1 / 120) { step(sim, 1 / 120, inp); acc -= 1 / 120; if (sim.status !== 'play') break; }
      handleEvents();
      flash = Math.max(0, flash - dt * 2.5);
      sawSound();
      if (sim.status !== 'play') finishPattern();
    }
    render(ts);
    updateHud(false);
    requestAnimationFrame(frame);
  }

  function finishPattern() {
    var won = sim.status === 'won';
    if (won) {
      var prev = save.best[levelIdx];
      if (!prev || sim.score > prev.score) save.best[levelIdx] = { score: sim.score, stars: sim.stars, fit: sim.fit };
      persist();
    } else tone(150, 0.5, 'sawtooth', 0.06, 60);
    if (sawGain && actx) sawGain.gain.setTargetAtTime(0, actx.currentTime, 0.03);
    updateHud(true);
    $('resTitle').textContent = won ? 'Inlay cut' : 'Pattern ruined';
    $('resBody').textContent = won
      ? 'Inlay fit ' + sim.fit + '% with mean deviation ' + sim.meanErr.toFixed(1) + ' px, ' + sim.snaps + ' snapped blade' + (sim.snaps === 1 ? '' : 's') + '. Score ' + sim.score + '. Stars ' + sim.stars + ' of 3.'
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
        var nm = document.createElement('span'); nm.textContent = PATTERNS[i].name;
        var st = document.createElement('em'); st.textContent = best ? (best.stars + ' of 3 stars') : (i < open ? 'ready' : 'locked');
        b.appendChild(n); b.appendChild(nm); b.appendChild(st);
        b.disabled = i >= open;
        b.setAttribute('aria-label', 'Pattern ' + (i + 1) + ' ' + PATTERNS[i].name + ', ' + (best ? best.stars + ' stars' : (i < open ? 'unlocked' : 'locked')));
        b.addEventListener('click', function () { startPattern(i); });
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
  function startPattern(i) {
    loadPattern(i);
    $('menuOverlay').hidden = true; $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true;
    paused = false; acc = 0;
    audio(); ensureSaw();
    canvas.focus();
  }
  function setPaused(p) {
    if (!sim || sim.status !== 'play' || !$('menuOverlay').hidden) return;
    paused = p;
    $('pauseOverlay').hidden = !p;
    $('pauseBtn').setAttribute('aria-pressed', p ? 'true' : 'false');
    if (sawGain && actx && p) sawGain.gain.setTargetAtTime(0, actx.currentTime, 0.03);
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
  var KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'relief' };
  function rpmStep(d) { if (sim && !paused && sim.status === 'play') { sim.rpmIdx = clamp(sim.rpmIdx + d, 0, RPM_LEVELS.length - 1); tone(300 + sim.rpmIdx * 60, 0.08, 'triangle', 0.04); updateHud(true); } }

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (!$('helpModal').hidden) { if (k === 'Escape' || k === 'h') { closeHelp(); ev.preventDefault(); } return; }
    if (k === 'h' || k === '?') { openHelp(); ev.preventDefault(); return; }
    if (!$('menuOverlay').hidden) return;
    var onBody = ev.target === document.body || ev.target === canvas;
    if (k === 'p' || k === 'Escape') { setPaused(!paused); ev.preventDefault(); return; }
    if (k === 'r') { startPattern(levelIdx); ev.preventDefault(); return; }
    if (k === 'm') { showMenu(); return; }
    if (!onBody) return;
    if (k === 'q') { rpmStep(-1); return; }
    if (k === 'e') { rpmStep(1); return; }
    if (KEYMAP[k]) { held[KEYMAP[k]] = true; ev.preventDefault(); }
  });
  document.addEventListener('keyup', function (ev) {
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (KEYMAP[k]) held[KEYMAP[k]] = false;
  });
  window.addEventListener('blur', function () { held = {}; if (sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      running = false;
      if (actx) { try { actx.close(); } catch (err) { /* already closed */ } actx = null; sawOsc = null; sawGain = null; }
    }
  });

  function holdButton(id, key) {
    var b = $(id);
    function on(ev) { held[key] = true; b.classList.add('down'); ev.preventDefault(); }
    function off() { held[key] = false; b.classList.remove('down'); }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { held[key] = true; ev.preventDefault(); } });
    b.addEventListener('keyup', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') held[key] = false; });
  }
  holdButton('feedUp', 'up'); holdButton('feedDown', 'down'); holdButton('steerL', 'left'); holdButton('steerR', 'right'); holdButton('reliefBtn', 'relief');
  $('rpmUp').addEventListener('click', function () { rpmStep(1); });
  $('rpmDown').addEventListener('click', function () { rpmStep(-1); });
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('soundBtn').addEventListener('click', function () {
    soundOn = !soundOn; $('soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false'); $('soundBtn').classList.toggle('off', !soundOn);
  });
  $('helpBtn').addEventListener('click', openHelp);
  $('menuHelp').addEventListener('click', openHelp);
  $('helpClose').addEventListener('click', closeHelp);
  $('helpModal').addEventListener('click', function (ev) { if (ev.target === $('helpModal')) closeHelp(); });
  $('restartBtn').addEventListener('click', function () { startPattern(levelIdx); });
  $('menuBtn').addEventListener('click', showMenu);
  $('resRetry').addEventListener('click', function () { startPattern(levelIdx); });
  $('resNext').addEventListener('click', function () { startPattern(levelIdx + 1); });
  $('resMenu').addEventListener('click', showMenu);
  $('pauseMenu').addEventListener('click', showMenu);

  window.JigsawRouter = {
    get sim() { return sim; }, loadPattern: loadPattern, startPattern: startPattern,
    advance: function (sec, input) {
      var n = Math.round(sec * 120);
      for (var i = 0; i < n && sim.status === 'play'; i++) step(sim, 1 / 120, input || { feed: 0, steer: 0, relief: false });
      handleEvents();
      if (sim.status !== 'play') finishPattern();
      updateHud(true);
    }
  };

  loadPattern(0);
  showMenu();
  running = true;
  requestAnimationFrame(function (t) { lastTs = t; frame(t); });
})();
