/* Flume Ride - log-chute hydraulic gate timing and jam-clearing timber arcade.
 * Pure vanilla JS. The physics engine (createSim) is DOM free; the UI layer is
 * attached only when a document is present. */
(function () {
  'use strict';

  var W = 900, H = 560;
  var DT = 1 / 120;
  var SAMPLE = 6;            // path resample spacing in px
  var HW = 30;               // normal half width of the trough water surface

  /* ---------------------------------------------------------------- levels */
  var LEVELS = [
    { name: 'Pine Cut',        rows: 3, wob: 18, pinch: 12, extra: 0, quota: 8,  keys: 1, supply: 14, spawn: 1.8, flow: 96, time: 95, spill: 5 },
    { name: 'Cedar Switch',    rows: 3, wob: 26, pinch: 11, extra: 0, quota: 10, keys: 1, supply: 17, spawn: 1.7, flow: 98, time: 100, spill: 5 },
    { name: 'Hemlock Bend',    rows: 3, wob: 34, pinch: 11, extra: 1, quota: 12, keys: 2, supply: 20, spawn: 1.6, flow: 100, time: 105, spill: 5 },
    { name: 'Spruce Squeeze',  rows: 3, wob: 22, pinch: 10, extra: 1, quota: 14, keys: 2, supply: 23, spawn: 1.5, flow: 102, time: 110, spill: 5 },
    { name: 'Aspen Chute',     rows: 4, wob: 20, pinch: 10, extra: 0, quota: 16, keys: 2, supply: 26, spawn: 1.4, flow: 106, time: 115, spill: 5 },
    { name: 'Larch Hairpin',   rows: 4, wob: 28, pinch: 10, extra: 1, quota: 18, keys: 3, supply: 29, spawn: 1.35, flow: 108, time: 115, spill: 4 },
    { name: 'Fir Narrows',     rows: 4, wob: 36, pinch: 10, extra: 1, quota: 20, keys: 3, supply: 32, spawn: 1.3, flow: 110, time: 120, spill: 4 },
    { name: 'Alder Gorge',     rows: 4, wob: 30, pinch: 9, extra: 2, quota: 22, keys: 3, supply: 35, spawn: 1.2, flow: 112, time: 125, spill: 4 },
    { name: 'Birch Cascade',   rows: 5, wob: 24, pinch: 9, extra: 1, quota: 24, keys: 4, supply: 38, spawn: 1.15, flow: 114, time: 130, spill: 4 },
    { name: 'Redwood Run',     rows: 5, wob: 32, pinch: 9, extra: 2, quota: 26, keys: 4, supply: 41, spawn: 1.1, flow: 116, time: 135, spill: 4 },
    { name: 'Maple Throat',    rows: 5, wob: 38, pinch: 9, extra: 2, quota: 28, keys: 5, supply: 44, spawn: 1.05, flow: 118, time: 140, spill: 4 },
    { name: 'Timberline Final', rows: 5, wob: 42, pinch: 9, extra: 3, quota: 30, keys: 5, supply: 47, spawn: 1.0, flow: 120, time: 145, spill: 4 }
  ];

  /* ------------------------------------------------------------- utilities */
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
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function wrapPi(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  /* ------------------------------------------------------------ path build */
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  function buildPath(L) {
    var rows = L.rows, top = 66, bot = H - 66, xl = 84, xr = W - 96;
    var dy = (bot - top) / (rows - 1);
    var wob = Math.min(L.wob, Math.max(6, (dy - 92) / 2));
    var ctrl = [[28, top]];
    for (var r = 0; r < rows; r++) {
      var y = top + r * dy;
      var ltr = (r % 2 === 0);
      var xa = ltr ? xl : xr, xb = ltr ? xr : xl;
      var steps = 4;
      for (var k = 0; k <= steps; k++) {
        var x = xa + (xb - xa) * (k / steps);
        var wy = (k === 0 || k === steps) ? 0 : wob * Math.sin((k / steps) * Math.PI * 2 + r * 1.3);
        ctrl.push([x, y + wy]);
      }
    }
    var last = ctrl[ctrl.length - 1];
    ctrl.push([last[0] + (last[0] > W / 2 ? 40 : -40), last[1]]);
    var dense = [];
    for (var i = 0; i < ctrl.length - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      for (var t = 0; t < 1; t += 0.04) dense.push(catmull(p0, p1, p2, p3, t));
    }
    dense.push(ctrl[ctrl.length - 1]);
    // resample uniformly
    var pts = [dense[0]];
    var acc = 0, prev = dense[0];
    for (var j = 1; j < dense.length; j++) {
      var cur = dense[j];
      var seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      while (acc + seg >= SAMPLE) {
        var f = (SAMPLE - acc) / seg;
        var np = [prev[0] + (cur[0] - prev[0]) * f, prev[1] + (cur[1] - prev[1]) * f];
        pts.push(np);
        prev = np; seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]); acc = 0;
      }
      acc += seg; prev = cur;
    }
    var n = pts.length;
    var tan = [], nor = [], turn = [];
    for (var q = 0; q < n; q++) {
      var a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)];
      var tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
      tan.push([tx / tl, ty / tl]);
      nor.push([-ty / tl, tx / tl]);
    }
    // turning over a 60 px window to locate bends
    var win = 14;
    for (var m = 0; m < n; m++) {
      var t1 = tan[Math.max(0, m - win)], t2 = tan[Math.min(n - 1, m + win)];
      turn[m] = Math.abs(wrapPi(Math.atan2(t2[1], t2[0]) - Math.atan2(t1[1], t1[0])));
    }
    // pinches at bend apexes
    var pinches = [];
    var m2 = 0;
    while (m2 < n) {
      if (turn[m2] > 1.1) {
        var best = m2, bv = turn[m2];
        var e = m2;
        while (e < n && turn[e] > 1.1) { if (turn[e] > bv) { bv = turn[e]; best = e; } e++; }
        pinches.push(Math.round((best + e) / 2) * SAMPLE);
        m2 = e;
      } else m2++;
    }
    var total = (n - 1) * SAMPLE;
    for (var x2 = 0; x2 < L.extra; x2++) {
      var frac = (x2 + 1) / (L.extra + 1);
      var cand = total * (0.18 + 0.64 * frac) + (x2 % 2 ? 90 : -60);
      pinches.push(clamp(cand, 220, total - 160));
    }
    return { pts: pts, tan: tan, nor: nor, n: n, total: total, pinches: pinches, pinchHW: L.pinch };
  }

  function halfWidthAt(path, s) {
    var hw = HW;
    for (var i = 0; i < path.pinches.length; i++) {
      var d = Math.abs(s - path.pinches[i]) / 95;
      if (d < 1) hw = Math.min(hw, HW - (HW - path.pinchHW) * 0.5 * (1 + Math.cos(Math.PI * d)));
    }
    return hw;
  }

  /* ------------------------------------------------------------------- sim */
  var GATE_S = [30, 120, 210];

  function makeLog(x, y, a, key) {
    var offs = key ? [-22, -11, 0, 11, 22] : [-16, 0, 16];
    var r = key ? 9 : 7.5;
    var len = (offs[offs.length - 1] - offs[0]) + 2 * r;
    var mass = key ? 2.3 : 1;
    return {
      x: x, y: y, a: a, vx: 0, vy: 0, w: 0, offs: offs, r: r, key: key,
      m: mass, im: 1 / mass, I: mass * (len * len / 12 + r * r / 2), len: len,
      idx: 0, blockT: 0, touching: false, jam: false, age: 0, dead: false
    };
  }

  function createSim(levelIndex, seed) {
    var L = LEVELS[clamp(levelIndex, 0, LEVELS.length - 1)];
    var rand = mulberry32(seed || 1);
    var path = buildPath(L);
    var sim = {
      L: L, level: levelIndex, path: path, rand: rand, t: 0,
      logs: [], gates: [false, false, false], gateTimer: [0, 0, 0],
      supply: L.supply, released: 0, delivered: 0, keysDelivered: 0, keysTotal: L.keys,
      head: 0, surgeCharge: 0.3, spill: 0, spillTimer: 0, wave: null,
      status: 'play', score: 0, jamCount: 0, events: [], prodCd: 0, prods: [],
      peakHead: 0, keyEvery: Math.max(2, Math.floor(L.supply / (L.keys + 1)))
    };
    sim.keyIdxs = [];
    for (var k = 1; k <= L.keys; k++) sim.keyIdxs.push(Math.min(L.supply - 2, Math.round(k * L.supply / (L.keys + 1))));
    return sim;
  }

  function nearestOnPath(path, x, y, hint) {
    var lo = Math.max(0, hint - 22), hi = Math.min(path.n - 2, hint + 22);
    var best = 1e18, bi = lo, bt = 0, bx = 0, by = 0;
    for (var i = lo; i <= hi; i++) {
      var p = path.pts[i], q = path.pts[i + 1];
      var sx = q[0] - p[0], sy = q[1] - p[1];
      var t = ((x - p[0]) * sx + (y - p[1]) * sy) / (sx * sx + sy * sy);
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var cx = p[0] + sx * t, cy = p[1] + sy * t;
      var d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 < best) { best = d2; bi = i; bt = t; bx = cx; by = cy; }
    }
    return { i: bi, s: (bi + bt) * SAMPLE, cx: bx, cy: by, d: Math.sqrt(best) };
  }

  function openCount(sim) {
    var c = 0;
    for (var i = 0; i < 3; i++) if (sim.gates[i]) c++;
    return c;
  }

  function flowSpeed(sim, s, lateral) {
    var L = sim.L;
    var open = openCount(sim);
    var base = L.flow * (0.5 + 0.2 * open) * (1 + 0.7 * sim.head);
    var hw = halfWidthAt(sim.path, s);
    var cont = clamp(HW / hw, 1, 1.6);            // continuity: faster in the throat
    var prof = 1 - 0.35 * Math.pow(lateral / HW, 2);
    var u = base * cont * prof;
    if (sim.wave) {
      var d = Math.abs(s - sim.wave.s) / 150;
      if (d < 1) u += sim.wave.strength * 300 * 0.5 * (1 + Math.cos(Math.PI * d));
    }
    return u;
  }

  function spawnLog(sim, gi) {
    var path = sim.path;
    var s = GATE_S[gi];
    var idx = Math.round(s / SAMPLE);
    var p = path.pts[idx], t = path.tan[idx], n = path.nor[idx];
    var rnd = sim.rand;
    var x = p[0] + n[0] * (rnd() - 0.5) * 20, y = p[1] + n[1] * (rnd() - 0.5) * 20;
    for (var i = 0; i < sim.logs.length; i++) {
      var o = sim.logs[i];
      if (Math.hypot(o.x - x, o.y - y) < 46) return false;
    }
    var key = sim.keyIdxs.indexOf(sim.released) >= 0;
    var ang = Math.atan2(t[1], t[0]) + (rnd() - 0.5) * 3.0;
    var lg = makeLog(x, y, ang, key);
    lg.idx = idx;
    var u = flowSpeed(sim, s, 0);
    lg.vx = t[0] * u * 0.6; lg.vy = t[1] * u * 0.6;
    lg.w = (rnd() - 0.5) * 2;
    sim.logs.push(lg);
    sim.released++;
    sim.supply--;
    return true;
  }

  function applyImpulse(b, px, py, jx, jy) {
    b.vx += jx * b.im; b.vy += jy * b.im;
    b.w += ((px - b.x) * jy - (py - b.y) * jx) / b.I;
  }

  function solveContact(a, b, px, py, nx, ny, pen, mu, e) {
    // a may be null (static wall); n points from a to b (or into the channel for walls)
    var ra = a ? [px - a.x, py - a.y] : [0, 0];
    var rb = [px - b.x, py - b.y];
    var avx = a ? a.vx - a.w * ra[1] : 0, avy = a ? a.vy + a.w * ra[0] : 0;
    var bvx = b.vx - b.w * rb[1], bvy = b.vy + b.w * rb[0];
    var rvx = bvx - avx, rvy = bvy - avy;
    var vn = rvx * nx + rvy * ny;
    var ima = a ? a.im : 0, imb = b.im;
    var rbn = rb[0] * ny - rb[1] * nx, ran = a ? ra[0] * ny - ra[1] * nx : 0;
    var k = ima + imb + (a ? ran * ran / a.I : 0) + rbn * rbn / b.I;
    if (vn < 0) {
      var j = -(1 + e) * vn / k;
      if (a) applyImpulse(a, px, py, -nx * j, -ny * j);
      applyImpulse(b, px, py, nx * j, ny * j);
      // friction
      var tx = -ny, ty = nx;
      var avx2 = a ? a.vx - a.w * ra[1] : 0, avy2 = a ? a.vy + a.w * ra[0] : 0;
      var bvx2 = b.vx - b.w * rb[1], bvy2 = b.vy + b.w * rb[0];
      var vt = (bvx2 - avx2) * tx + (bvy2 - avy2) * ty;
      var rbt = rb[0] * ty - rb[1] * tx, rat = a ? ra[0] * ty - ra[1] * tx : 0;
      var kt = ima + imb + (a ? rat * rat / a.I : 0) + rbt * rbt / b.I;
      var jt = clamp(-vt / kt, -mu * j, mu * j);
      if (a) applyImpulse(a, px, py, -tx * jt, -ty * jt);
      applyImpulse(b, px, py, tx * jt, ty * jt);
    }
    // positional correction
    var corr = Math.max(pen - 0.3, 0) * 0.55;
    var tot = ima + imb;
    if (corr > 0 && tot > 0) {
      if (a) { a.x -= nx * corr * ima / tot; a.y -= ny * corr * ima / tot; }
      b.x += nx * corr * imb / tot; b.y += ny * corr * imb / tot;
    }
  }

  function step(sim, dt) {
    if (sim.status !== 'play') return;
    var L = sim.L, path = sim.path, rnd = sim.rand;
    sim.t += dt;
    sim.prodCd = Math.max(0, sim.prodCd - dt);
    // gates and spawning
    for (var g = 0; g < 3; g++) {
      if (sim.gates[g] && sim.supply > 0) {
        sim.gateTimer[g] -= dt;
        if (sim.gateTimer[g] <= 0) {
          if (spawnLog(sim, g)) sim.gateTimer[g] = L.spawn * (0.85 + rnd() * 0.3);
          else sim.gateTimer[g] = 0.15;
        }
      } else if (!sim.gates[g]) sim.gateTimer[g] = Math.min(sim.gateTimer[g], 0.3);
    }
    // surge pond fills faster while gates are closed
    sim.surgeCharge = Math.min(1, sim.surgeCharge + dt * (openCount(sim) === 0 ? 0.11 : 0.045));
    if (sim.wave) {
      sim.wave.s += 330 * dt;
      if (sim.wave.s > path.total + 160) sim.wave = null;
    }
    var logs = sim.logs, i, c, o;
    // forces
    for (i = 0; i < logs.length; i++) {
      o = logs[i];
      var np = nearestOnPath(path, o.x, o.y, o.idx);
      o.idx = np.i;
      var ti = path.tan[np.i];
      var u = flowSpeed(sim, np.s, np.d);
      var tvx = ti[0] * u, tvy = ti[1] * u;
      var kd = 2.4;
      o.vx += (tvx - o.vx) * kd * dt;
      o.vy += (tvy - o.vy) * kd * dt;
      var ta = Math.atan2(ti[1], ti[0]);
      var diff = wrapPi(o.a - ta);
      o.w += -1.4 * (u / 100) * Math.sin(2 * diff) * dt / o.m * (o.key ? 1.6 : 1) * 1.0;
      o.w += (rnd() - 0.5) * 7 * dt;
      o.w *= Math.exp(-1.4 * dt);
      o.touching = false;
      o.s = np.s;
    }
    // integrate
    for (i = 0; i < logs.length; i++) {
      o = logs[i];
      o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.w * dt;
      o.age += dt;
    }
    // collisions
    for (var it = 0; it < 4; it++) {
      for (i = 0; i < logs.length; i++) {
        o = logs[i];
        for (c = 0; c < o.offs.length; c++) {
          var ca = Math.cos(o.a), sa = Math.sin(o.a);
          var cx = o.x + ca * o.offs[c], cy = o.y + sa * o.offs[c];
          var q = nearestOnPath(path, cx, cy, o.idx);
          var hw = halfWidthAt(path, q.s);
          var allowed = hw - o.r;
          if (q.d > allowed) {
            var nx = (q.cx - cx) / (q.d || 1), ny = (q.cy - cy) / (q.d || 1);
            // normal pointing into the channel; log is body "b"
            solveContact(null, o, cx, cy, nx, ny, q.d - allowed, 0.45, 0.08);
            o.touching = true;
          }
        }
      }
      for (i = 0; i < logs.length; i++) {
        var A = logs[i];
        for (var j = i + 1; j < logs.length; j++) {
          var B = logs[j];
          var rr = A.len / 2 + B.len / 2;
          if (Math.abs(A.x - B.x) > rr || Math.abs(A.y - B.y) > rr) continue;
          var acs = Math.cos(A.a), asn = Math.sin(A.a), bcs = Math.cos(B.a), bsn = Math.sin(B.a);
          for (var m = 0; m < A.offs.length; m++) {
            var ax = A.x + acs * A.offs[m], ay = A.y + asn * A.offs[m];
            for (var n2 = 0; n2 < B.offs.length; n2++) {
              var bx = B.x + bcs * B.offs[n2], by = B.y + bsn * B.offs[n2];
              var dx = bx - ax, dy = by - ay, d = Math.sqrt(dx * dx + dy * dy), rs = A.r + B.r;
              if (d < rs) {
                if (d < 1e-4) { dx = 1; dy = 0; d = 1; }
                solveContact(A, B, (ax + bx) / 2, (ay + by) / 2, dx / d, dy / d, rs - d, 0.3, 0.1);
                A.touching = true; B.touching = true;
              }
            }
          }
        }
      }
    }
    // jam detection, head, delivery
    var jam = 0;
    for (i = 0; i < logs.length; i++) {
      o = logs[i];
      var sp = Math.hypot(o.vx, o.vy);
      var ul = flowSpeed(sim, o.s, 0);
      var blocked = o.touching && sp < 0.3 * ul && ul > 20 && o.s > 90;
      o.blockT = blocked ? o.blockT + dt : Math.max(0, o.blockT - dt * 2);
      o.jam = o.blockT > 0.6;
      if (o.jam) jam += o.key ? 1.6 : 1;
    }
    sim.jamCount = jam;
    var prevHead = sim.head;
    if (jam >= 2) sim.head = Math.min(1.2, sim.head + dt * 0.09 * (1 + 0.35 * (jam - 2)));
    else sim.head = Math.max(0, sim.head - dt * 0.28);
    if (sim.head > sim.peakHead) sim.peakHead = sim.head;
    if (sim.head >= 1) {
      sim.spillTimer += dt;
      if (sim.spillTimer > 2.2) {
        sim.spillTimer = 0;
        // overtop: the log nearest the jam front is swept over the rim
        var pick = null;
        for (i = 0; i < logs.length; i++) {
          var lj = logs[i];
          if (!lj.jam) continue;
          if (!pick || (pick.key && !lj.key) || (pick.key === lj.key && lj.s > pick.s)) pick = lj;
        }
        if (pick) { pick.dead = true; sim.spill++; sim.events.push({ type: 'spill', x: pick.x, y: pick.y, key: pick.key }); }
        sim.head = 0.82;
      }
    } else sim.spillTimer = Math.max(0, sim.spillTimer - dt);
    if (prevHead < 0.6 && sim.head >= 0.6) sim.events.push({ type: 'headwarn' });
    for (i = logs.length - 1; i >= 0; i--) {
      o = logs[i];
      if (o.s > path.total - 14 && !o.dead) {
        sim.delivered++;
        if (o.key) sim.keysDelivered++;
        sim.events.push({ type: 'deliver', x: o.x, y: o.y, key: o.key });
        o.dead = true; o.delivered = true;
      }
      if (o.dead) logs.splice(i, 1);
    }
    // prod animation list
    for (i = sim.prods.length - 1; i >= 0; i--) { sim.prods[i].t -= dt; if (sim.prods[i].t <= 0) sim.prods.splice(i, 1); }
    // end conditions
    var remainingPossible = sim.delivered + logs.length + sim.supply;
    if (sim.delivered >= L.quota && sim.keysDelivered >= sim.keysTotal) {
      sim.status = 'won';
      sim.timeLeft = Math.max(0, L.time - sim.t);
      sim.stars = sim.spill === 0 ? 3 : (sim.spill <= 2 ? 2 : 1);
      sim.score = Math.round(sim.delivered * 100 + sim.keysDelivered * 250 + sim.timeLeft * 5 - sim.spill * 60 + sim.stars * 300);
    } else if (sim.spill >= L.spill) { sim.status = 'lost'; sim.reason = 'The flume overtopped too many times and washed out.'; }
    else if (sim.t >= L.time) { sim.status = 'lost'; sim.reason = 'The shift ended before the quota reached the mill.'; }
    else if (remainingPossible < L.quota || (sim.keysDelivered + countKeysAlive(sim) + countKeysUnreleased(sim)) < sim.keysTotal) {
      sim.status = 'lost'; sim.reason = 'Not enough timber is left to meet the quota.';
    }
  }

  function countKeysAlive(sim) {
    var c = 0;
    for (var i = 0; i < sim.logs.length; i++) if (sim.logs[i].key) c++;
    return c;
  }
  function countKeysUnreleased(sim) {
    var c = 0;
    for (var i = 0; i < sim.keyIdxs.length; i++) if (sim.keyIdxs[i] >= sim.released) c++;
    return c;
  }

  function setGate(sim, gi, open) {
    if (gi < 0 || gi > 2) return;
    sim.gates[gi] = open;
    if (open && sim.gateTimer[gi] < 0.2) sim.gateTimer[gi] = 0.2;
  }

  function prod(sim, px, py) {
    if (sim.status !== 'play' || sim.prodCd > 0) return false;
    var best = null, bd = 60, bcx = 0, bcy = 0;
    for (var i = 0; i < sim.logs.length; i++) {
      var o = sim.logs[i];
      var ca = Math.cos(o.a), sa = Math.sin(o.a);
      for (var c = 0; c < o.offs.length; c++) {
        var cx = o.x + ca * o.offs[c], cy = o.y + sa * o.offs[c];
        var d = Math.hypot(cx - px, cy - py);
        if (d < bd) { bd = d; best = o; bcx = cx; bcy = cy; }
      }
    }
    sim.prodCd = 0.3;
    if (!best) return false;
    var dx = bcx - px, dy = bcy - py, dl = Math.hypot(dx, dy);
    if (dl < 1) { dx = 1; dy = 0; dl = 1; }
    var mag = 230 * best.m;
    applyImpulse(best, bcx, bcy, dx / dl * mag, dy / dl * mag);
    sim.prods.push({ x0: px, y0: py, x1: bcx, y1: bcy, t: 0.22 });
    sim.events.push({ type: 'prod', x: bcx, y: bcy });
    return true;
  }

  function surge(sim) {
    if (sim.status !== 'play' || sim.wave || sim.surgeCharge < 0.25) return false;
    sim.wave = { s: -60, strength: sim.surgeCharge };
    sim.surgeCharge = 0;
    sim.head = Math.max(0, sim.head - 0.2);
    sim.events.push({ type: 'surge' });
    return true;
  }

  var Engine = {
    LEVELS: LEVELS, W: W, H: H, DT: DT, HW: HW, createSim: createSim, step: step, setGate: setGate,
    prod: prod, surge: surge, halfWidthAt: halfWidthAt, flowSpeed: flowSpeed, buildPath: buildPath, mulberry32: mulberry32
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;
  window.FlumeEngine = Engine;

  /* ================================================================== UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'flumeRide.v1';
  var save = { best: {} };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && parsed.best) save = parsed; }
  } catch (err) { save = { best: {} }; }
  function persist() { try { window.localStorage.setItem(STORE, JSON.stringify(save)); } catch (err) { /* storage unavailable */ } }
  function unlockedCount() {
    var n = 1;
    for (var i = 0; i < LEVELS.length; i++) { if (save.best[i]) n = Math.max(n, i + 2); }
    return Math.min(n, LEVELS.length);
  }

  var sim = null, levelIdx = 0, paused = true, soundOn = true, attempt = 0;
  var reticle = { x: W / 2, y: H / 2 }, keys = {};
  var ripples = [], particles = [], shake = 0, lastHud = 0, bg = null;
  var actx = null;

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

  function loadLevel(i) {
    levelIdx = clamp(i, 0, LEVELS.length - 1);
    attempt++;
    sim = createSim(levelIdx, (Date.now() & 0xffffff) + attempt * 7919);
    ripples = []; particles = []; shake = 0;
    bg = null;
    syncGateButtons();
    updateHud(true);
    canvas.setAttribute('aria-label', 'Flume run ' + (levelIdx + 1) + ', ' + LEVELS[levelIdx].name + '. Open sluice gates, prod jams with the pike pole and release flood surges.');
    say('Run ' + (levelIdx + 1) + ' ' + LEVELS[levelIdx].name + '. Deliver ' + LEVELS[levelIdx].quota + ' logs including ' + LEVELS[levelIdx].keys + ' key logs.');
  }

  function syncGateButtons() {
    for (var g = 0; g < 3; g++) {
      var b = $('gate' + g);
      b.setAttribute('aria-pressed', sim.gates[g] ? 'true' : 'false');
      b.classList.toggle('on', sim.gates[g]);
    }
  }

  function toggleGate(g) {
    if (!sim || sim.status !== 'play' || paused) return;
    setGate(sim, g, !sim.gates[g]);
    syncGateButtons();
    tone(sim.gates[g] ? 330 : 220, 0.12, 'square', 0.04);
  }

  function doSurge() {
    if (!sim || paused) return;
    if (surge(sim)) { tone(120, 0.7, 'sawtooth', 0.07, 520); shake = reduceMotion ? 0 : 6; say('Flood surge released.'); }
    else if (sim.status === 'play') say(sim.surgeCharge < 0.25 ? 'Surge pond is still filling.' : 'A surge wave is already running.');
  }

  function doProd(x, y) {
    if (!sim || paused) return;
    if (prod(sim, x, y)) tone(90, 0.12, 'triangle', 0.09, 60);
  }

  /* ------------------------------------------------------------ rendering */
  function makeBackground() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1c2a22'); grd.addColorStop(1, '#101a15');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    var r = mulberry32(levelIdx * 131 + 7);
    for (var i = 0; i < 160; i++) {
      var x = r() * W, y = r() * H, s = 6 + r() * 26;
      g.fillStyle = 'rgba(' + (60 + (r() * 40 | 0)) + ',' + (70 + (r() * 30 | 0)) + ',' + (60 + (r() * 20 | 0)) + ',0.35)';
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.8, y + s * 0.6); g.lineTo(x - s * 0.8, y + s * 0.6); g.closePath(); g.fill();
    }
    for (var k = 0; k < 90; k++) {
      var tx = r() * W, ty = r() * H;
      g.fillStyle = 'rgba(24,60,36,0.8)';
      g.beginPath(); g.arc(tx, ty, 3 + r() * 5, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  function strip(offset) {
    var p = sim.path, side = [];
    for (var i = 0; i < p.n; i++) {
      var hw = halfWidthAt(p, i * SAMPLE) + offset;
      side.push([p.pts[i][0] + p.nor[i][0] * hw, p.pts[i][1] + p.nor[i][1] * hw]);
    }
    return side;
  }
  function stripNeg(offset) {
    var p = sim.path, side = [];
    for (var i = 0; i < p.n; i++) {
      var hw = halfWidthAt(p, i * SAMPLE) + offset;
      side.push([p.pts[i][0] - p.nor[i][0] * hw, p.pts[i][1] - p.nor[i][1] * hw]);
    }
    return side;
  }
  function fillBand(offset, color) {
    var a = strip(offset), b = stripNeg(offset);
    ctx.beginPath();
    ctx.moveTo(a[0][0], a[0][1]);
    for (var i = 1; i < a.length; i++) ctx.lineTo(a[i][0], a[i][1]);
    for (var j = b.length - 1; j >= 0; j--) ctx.lineTo(b[j][0], b[j][1]);
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  }

  function drawLog(o) {
    ctx.save();
    ctx.translate(o.x, o.y); ctx.rotate(o.a);
    var hl = o.len / 2, r = o.r;
    var grd = ctx.createLinearGradient(0, -r, 0, r);
    if (o.key) { grd.addColorStop(0, '#f3c15a'); grd.addColorStop(1, '#a46a1d'); }
    else { grd.addColorStop(0, '#b9803f'); grd.addColorStop(1, '#6b4421'); }
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(-hl + r, -r); ctx.lineTo(hl - r, -r);
    ctx.arc(hl - r, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-hl + r, r);
    ctx.arc(-hl + r, 0, r, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = o.jam ? '#ff6b57' : (o.key ? '#fff1c2' : '#3b2411');
    ctx.lineWidth = o.jam ? 2.2 : 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,170,0.5)';
    ctx.beginPath(); ctx.arc(hl - r, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
    if (o.key) {
      ctx.fillStyle = '#1a2a22';
      ctx.fillRect(-3, -r, 6, 2 * r);
    }
    ctx.restore();
  }

  function render(ts) {
    var p = sim.path;
    if (!bg) bg = makeBackground();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.drawImage(bg, 0, 0, W, H);
    // flume timber and water
    fillBand(12, '#3a2614');
    fillBand(7, '#7a5230');
    fillBand(0, '#1c5d86');
    // water head tint
    if (sim.head > 0.05) fillBand(-4, 'rgba(120,200,255,' + (0.1 + sim.head * 0.35).toFixed(2) + ')');
    // flow stripes
    ctx.save();
    ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(190,230,255,0.28)';
    var open = openCount(sim);
    ctx.setLineDash([14, 22]);
    ctx.lineDashOffset = reduceMotion ? 0 : -(ts / 1000) * (30 + open * 30);
    [-0.45, 0.35].forEach(function (f) {
      ctx.beginPath();
      for (var i = 0; i < p.n; i += 1) {
        var hw = halfWidthAt(p, i * SAMPLE) * f;
        var x = p.pts[i][0] + p.nor[i][0] * hw, y = p.pts[i][1] + p.nor[i][1] * hw;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
    ctx.restore();
    // pinch markers
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    p.pinches.forEach(function (s) {
      var i = clamp(Math.round(s / SAMPLE), 0, p.n - 1);
      ctx.beginPath(); ctx.arc(p.pts[i][0], p.pts[i][1], 4, 0, Math.PI * 2); ctx.fill();
    });
    // gates
    for (var g = 0; g < 3; g++) {
      var gi = Math.round(GATE_S[g] / SAMPLE), gp = p.pts[gi], gn = p.nor[gi];
      var bx = gp[0] + gn[0] * (HW + 18), by = gp[1] + gn[1] * (HW + 18);
      ctx.fillStyle = sim.gates[g] ? '#3fd98b' : '#d6554a';
      ctx.fillRect(bx - 11, by - 11, 22, 22);
      ctx.fillStyle = '#0c1410'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(g + 1), bx, by + 1);
      if (sim.gates[g]) {
        ctx.strokeStyle = 'rgba(120,220,255,0.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx - gn[0] * 12, by - gn[1] * 12); ctx.lineTo(gp[0] + gn[0] * 8, gp[1] + gn[1] * 8); ctx.stroke();
      }
    }
    // mill at the end
    var ep = p.pts[p.n - 1];
    ctx.fillStyle = '#5d4630'; ctx.fillRect(ep[0] - 6, ep[1] - 26, 52, 52);
    ctx.fillStyle = '#e7c98e'; ctx.fillRect(ep[0] + 4, ep[1] - 16, 32, 32);
    ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ep[0] + 8, ep[1] - 10); ctx.lineTo(ep[0] + 32, ep[1] + 10); ctx.moveTo(ep[0] + 32, ep[1] - 10); ctx.lineTo(ep[0] + 8, ep[1] + 10); ctx.stroke();
    // surge wave
    if (sim.wave) {
      var wi = clamp(Math.round(sim.wave.s / SAMPLE), 0, p.n - 1);
      ctx.strokeStyle = 'rgba(210,240,255,0.85)'; ctx.lineWidth = 4;
      var wp = p.pts[wi], wn = p.nor[wi], wh = halfWidthAt(p, wi * SAMPLE);
      ctx.beginPath(); ctx.moveTo(wp[0] + wn[0] * wh, wp[1] + wn[1] * wh); ctx.lineTo(wp[0] - wn[0] * wh, wp[1] - wn[1] * wh); ctx.stroke();
    }
    // jam head glow
    sim.logs.forEach(function (o) {
      if (o.jam) {
        ctx.fillStyle = 'rgba(255,107,87,' + (0.1 + 0.12 * Math.sin(ts / 160)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(o.x, o.y, 22 + sim.head * 22, 0, Math.PI * 2); ctx.fill();
      }
    });
    sim.logs.forEach(drawLog);
    // pike pole lines
    sim.prods.forEach(function (pr) {
      ctx.strokeStyle = 'rgba(240,240,240,' + clamp(pr.t / 0.22, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(pr.x0, pr.y0); ctx.lineTo(pr.x1, pr.y1); ctx.stroke();
    });
    // effects
    ripples.forEach(function (r) {
      ctx.strokeStyle = 'rgba(' + r.c + ',' + clamp(r.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    });
    // reticle
    ctx.strokeStyle = sim.prodCd > 0 ? 'rgba(255,255,255,0.35)' : '#ffe08a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(reticle.x, reticle.y, 18, 0, Math.PI * 2);
    ctx.moveTo(reticle.x - 24, reticle.y); ctx.lineTo(reticle.x - 10, reticle.y);
    ctx.moveTo(reticle.x + 24, reticle.y); ctx.lineTo(reticle.x + 10, reticle.y);
    ctx.moveTo(reticle.x, reticle.y - 24); ctx.lineTo(reticle.x, reticle.y - 10);
    ctx.moveTo(reticle.x, reticle.y + 24); ctx.lineTo(reticle.x, reticle.y + 10);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------------------------------------------------------- hud */
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 90) return;
    lastHud = now;
    var L = sim.L;
    $('hudRun').textContent = (levelIdx + 1) + '/' + LEVELS.length + ' ' + L.name;
    $('hudDel').textContent = sim.delivered + '/' + L.quota;
    $('hudKey').textContent = sim.keysDelivered + '/' + sim.keysTotal;
    $('hudTime').textContent = fmtTime(L.time - sim.t);
    $('hudSpill').textContent = sim.spill + '/' + L.spill;
    $('hudSupply').textContent = String(sim.supply);
    $('headFill').style.width = Math.min(100, sim.head * 100) + '%';
    $('headBar').setAttribute('aria-valuenow', String(Math.round(Math.min(1, sim.head) * 100)));
    $('headBar').classList.toggle('hot', sim.head >= 0.6);
    $('surgeFill').style.width = (sim.surgeCharge * 100) + '%';
    $('surgeBar').setAttribute('aria-valuenow', String(Math.round(sim.surgeCharge * 100)));
    $('surgeBtn').disabled = sim.surgeCharge < 0.25 || !!sim.wave;
    $('surgeBtn').classList.toggle('ready', sim.surgeCharge >= 0.25 && !sim.wave);
  }

  function handleEvents() {
    for (var i = 0; i < sim.events.length; i++) {
      var e = sim.events[i];
      if (e.type === 'deliver') {
        ripples.push({ x: e.x, y: e.y, r: 6, life: 1, c: '255,224,138' });
        tone(e.key ? 880 : 660, 0.18, 'sine', 0.06);
        say((e.key ? 'Key log' : 'Log') + ' delivered. ' + sim.delivered + ' of ' + sim.L.quota + '.');
      } else if (e.type === 'spill') {
        ripples.push({ x: e.x, y: e.y, r: 8, life: 1, c: '255,107,87' });
        tone(160, 0.35, 'sawtooth', 0.07, 70);
        say('Overtop. A log washed over the rim.');
        if (!reduceMotion) shake = 8;
      } else if (e.type === 'headwarn') {
        tone(300, 0.2, 'square', 0.05);
        say('Water head is building behind a logjam. Prod the jam or surge.');
      } else if (e.type === 'prod') {
        ripples.push({ x: e.x, y: e.y, r: 4, life: 0.8, c: '255,255,255' });
      }
    }
    sim.events.length = 0;
  }

  /* ---------------------------------------------------------- game loop */
  var acc = 0, lastTs = 0, running = false;
  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!paused && sim.status === 'play') {
      var spd = 300;
      if (keys.ArrowLeft || keys.a) reticle.x -= spd * dt;
      if (keys.ArrowRight || keys.d) reticle.x += spd * dt;
      if (keys.ArrowUp || keys.w) reticle.y -= spd * dt;
      if (keys.ArrowDown || keys.s) reticle.y += spd * dt;
      reticle.x = clamp(reticle.x, 0, W); reticle.y = clamp(reticle.y, 0, H);
      acc += dt;
      while (acc >= DT) { step(sim, DT); acc -= DT; if (sim.status !== 'play') break; }
      handleEvents();
      ripples.forEach(function (r) { r.r += 40 * dt; r.life -= dt * 1.6; });
      ripples = ripples.filter(function (r) { return r.life > 0; });
      shake = Math.max(0, shake - dt * 20);
      if (sim.status !== 'play') finishRun();
    }
    render(ts);
    updateHud(false);
    requestAnimationFrame(frame);
  }

  function finishRun() {
    var won = sim.status === 'won';
    if (won) {
      var prev = save.best[levelIdx];
      if (!prev || sim.score > prev.score) save.best[levelIdx] = { score: sim.score, stars: sim.stars };
      persist();
      tone(523, 0.2, 'sine', 0.07); setTimeout(function () { tone(784, 0.3, 'sine', 0.07); }, 180);
    } else tone(150, 0.5, 'sawtooth', 0.07, 60);
    updateHud(true);
    $('resTitle').textContent = won ? 'Run complete' : 'Run failed';
    $('resBody').textContent = won
      ? 'Delivered ' + sim.delivered + ' logs with ' + sim.spill + ' spill' + (sim.spill === 1 ? '' : 's') + '. Score ' + sim.score + '. Stars ' + sim.stars + ' of 3.'
      : sim.reason + ' Delivered ' + sim.delivered + ' of ' + sim.L.quota + '.';
    $('resNext').hidden = !(won && levelIdx < LEVELS.length - 1);
    $('resultOverlay').hidden = false;
    $('resRetry').focus();
    say($('resTitle').textContent + '. ' + $('resBody').textContent);
  }

  /* ----------------------------------------------------------- overlays */
  function buildLevelGrid() {
    var grid = $('levelGrid');
    grid.textContent = '';
    var open = unlockedCount();
    LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lvl';
      var best = save.best[i];
      b.textContent = '';
      var n = document.createElement('strong'); n.textContent = String(i + 1);
      var nm = document.createElement('span'); nm.textContent = L.name;
      var st = document.createElement('em'); st.textContent = best ? (best.stars + ' of 3 stars') : (i < open ? 'ready' : 'locked');
      b.appendChild(n); b.appendChild(nm); b.appendChild(st);
      b.disabled = i >= open;
      b.setAttribute('aria-label', 'Run ' + (i + 1) + ' ' + L.name + ', ' + (best ? best.stars + ' stars' : (i < open ? 'unlocked' : 'locked')));
      b.addEventListener('click', function () { startRun(i); });
      grid.appendChild(b);
    });
  }

  function showMenu() {
    paused = true;
    buildLevelGrid();
    $('resultOverlay').hidden = true;
    $('pauseOverlay').hidden = true;
    $('menuOverlay').hidden = false;
    var first = $('levelGrid').querySelector('button:not([disabled])');
    if (first) first.focus();
  }

  function startRun(i) {
    loadLevel(i);
    $('menuOverlay').hidden = true; $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true;
    paused = false; acc = 0;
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
    $('helpModal').hidden = false;
    $('helpClose').focus();
  }
  function closeHelp() {
    $('helpModal').hidden = true;
    if (helpOpener && helpOpener.focus) helpOpener.focus();
  }

  /* ------------------------------------------------------------- input */
  function canvasPoint(ev) {
    var r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('pointerdown', function (ev) {
    var pt = canvasPoint(ev);
    reticle.x = pt.x; reticle.y = pt.y;
    doProd(pt.x, pt.y);
    ev.preventDefault();
  });
  canvas.addEventListener('pointermove', function (ev) { var pt = canvasPoint(ev); reticle.x = pt.x; reticle.y = pt.y; });

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (!$('helpModal').hidden) { if (k === 'Escape' || k === 'h') { closeHelp(); ev.preventDefault(); } return; }
    if (k === 'h' || k === '?') { openHelp(); ev.preventDefault(); return; }
    if (!$('menuOverlay').hidden) return;
    if (k === 'p' || k === 'Escape') { setPaused(!paused); ev.preventDefault(); return; }
    if (k === 'r') { startRun(levelIdx); ev.preventDefault(); return; }
    if (k === 'm') { showMenu(); return; }
    if (k === '1' || k === '2' || k === '3') { toggleGate(Number(k) - 1); ev.preventDefault(); return; }
    if (k === ' ' && ev.target === document.body || (k === ' ' && ev.target === canvas)) { doSurge(); ev.preventDefault(); return; }
    if ((k === 'x' || k === 'Enter' || k === 'f') && (ev.target === document.body || ev.target === canvas)) { doProd(reticle.x, reticle.y); ev.preventDefault(); return; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].indexOf(k) >= 0 && (ev.target === document.body || ev.target === canvas)) { keys[k] = true; ev.preventDefault(); }
  });
  document.addEventListener('keyup', function (ev) {
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    keys[k] = false;
  });
  window.addEventListener('blur', function () { keys = {}; if (sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      running = false;
      if (actx) { try { actx.close(); } catch (err) { /* already closed */ } actx = null; }
    }
  });

  [0, 1, 2].forEach(function (g) { $('gate' + g).addEventListener('click', function () { toggleGate(g); }); });
  $('surgeBtn').addEventListener('click', doSurge);
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('soundBtn').addEventListener('click', function () {
    soundOn = !soundOn; $('soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    $('soundBtn').classList.toggle('off', !soundOn);
  });
  $('helpBtn').addEventListener('click', openHelp);
  $('menuHelp').addEventListener('click', openHelp);
  $('helpClose').addEventListener('click', closeHelp);
  $('helpModal').addEventListener('click', function (ev) { if (ev.target === $('helpModal')) closeHelp(); });
  $('restartBtn').addEventListener('click', function () { startRun(levelIdx); });
  $('menuBtn').addEventListener('click', showMenu);
  $('resRetry').addEventListener('click', function () { startRun(levelIdx); });
  $('resNext').addEventListener('click', function () { startRun(levelIdx + 1); });
  $('resMenu').addEventListener('click', showMenu);
  $('pauseMenu').addEventListener('click', showMenu);

  window.FlumeRide = {
    get sim() { return sim; }, loadLevel: loadLevel, startRun: startRun, showMenu: showMenu,
    setReticle: function (x, y) { reticle.x = x; reticle.y = y; }, advance: function (sec) {
      var n = Math.round(sec / DT);
      for (var i = 0; i < n && sim.status === 'play'; i++) step(sim, DT);
      handleEvents();
      if (sim.status !== 'play') finishRun();
      updateHud(true);
    }
  };

  loadLevel(0);
  showMenu();
  running = true;
  requestAnimationFrame(function (t) { lastTs = t; frame(t); });
})();
