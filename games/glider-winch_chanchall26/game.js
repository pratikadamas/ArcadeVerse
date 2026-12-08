/* Glider Winch - winch-launch tension limits and ridge-lift soaring.
 * Pure vanilla JS. The flight model (createSim) is DOM free; the UI layer is
 * attached only when a document is present. Units: metres, seconds. */
(function () {
  'use strict';

  var W = 900, H = 560;
  var SCALE = 0.4;              // pixels per metre
  var VNE = 55;                 // never-exceed airspeed (m/s)
  var START_X = 0;
  var LIFTK = 1.0;              // ridge-lift strength per m/s of wind and unit slope

  /* ----------------------------------------------------------------- tasks */
  var LEVELS = [
    { name: 'First Ridge',      ridges: [190],                                    wind: 7,  gap: 1400, cable: 800, zone: 150, gust: 0.05, limit: 240 },
    { name: 'Twin Spurs',       ridges: [200, 230],                               wind: 8,  gap: 1350, cable: 800, zone: 140, gust: 0.06, limit: 300 },
    { name: 'Saddle Run',       ridges: [190, 230, 270],                          wind: 8,  gap: 1300, cable: 780, zone: 130, gust: 0.07, limit: 390 },
    { name: 'Cold Front',       ridges: [240, 290, 330],                          wind: 9,  gap: 1250, cable: 760, zone: 120, gust: 0.08, limit: 420 },
    { name: 'Lee Rotor',        ridges: [220, 270, 320, 360],                     wind: 9, gap: 1200, cable: 740, zone: 110, gust: 0.09, limit: 510 },
    { name: 'Needle Gap',       ridges: [240, 300, 280, 350],                     wind: 10, gap: 1200, cable: 730, zone: 100, gust: 0.10, limit: 510 },
    { name: 'Long Valley',      ridges: [230, 290, 340, 310, 380],                wind: 10, gap: 1150, cable: 720, zone: 90,  gust: 0.11, limit: 600 },
    { name: 'Crosswind Chain',  ridges: [250, 310, 360, 330, 400],                wind: 11, gap: 1150, cable: 710, zone: 85,  gust: 0.13, limit: 630 },
    { name: 'Serrated Crest',   ridges: [240, 300, 350, 400, 360, 430],           wind: 11, gap: 1100, cable: 700, zone: 80,  gust: 0.14, limit: 690 },
    { name: 'Storm Ridge',      ridges: [250, 320, 380, 340, 420, 460],           wind: 12, gap: 1100, cable: 700, zone: 70,  gust: 0.16, limit: 720 },
    { name: 'Razor Edge',       ridges: [230, 300, 360, 420, 380, 450, 490],      wind: 12, gap: 1100, cable: 700, zone: 65,  gust: 0.17, limit: 780 },
    { name: 'Grand Tour',       ridges: [220, 320, 390, 350, 440, 490, 520],      wind: 13, gap: 1100, cable: 700, zone: 60,  gust: 0.19, limit: 840 }
  ];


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

  /* ---------------------------------------------------------------- terrain */
  function buildTerrain(L) {
    var ridges = [];
    var x = 1700;
    for (var i = 0; i < L.ridges.length; i++) {
      var h = L.ridges[i];
      ridges.push({ x: x, h: h, wl: 560 + h * 0.4, wr: 360 + h * 0.5 });
      x += L.gap;
    }
    var last = ridges[ridges.length - 1];
    var fieldX = last.x + last.wr + 1100;
    return { ridges: ridges, fieldX: fieldX, fieldHalf: L.zone + 140, spotX: fieldX, endX: fieldX + 900 };
  }

  function groundAt(T, x) {
    var h = 0;
    for (var i = 0; i < T.ridges.length; i++) {
      var r = T.ridges[i];
      var dx = x - r.x;
      var w = dx < 0 ? r.wl : r.wr;
      if (Math.abs(dx) < w) {
        var v = r.h * 0.5 * (1 + Math.cos(Math.PI * Math.abs(dx) / w));
        if (v > h) h = v;
      }
    }
    return h;
  }

  function slopeAt(T, x) { return (groundAt(T, x + 6) - groundAt(T, x - 6)) / 12; }

  /* wind blows toward -x (from the right). Air rises on the right-facing windward slopes. */
  function liftAt(sim, x, y) {
    var T = sim.T;
    var agl = Math.max(0, y - groundAt(T, x));
    var up = x + agl * 0.9;                       // lift is displaced upwind with height
    var slope = slopeAt(T, up);
    var s = clamp(slope, -0.75, 0.75);
    var decay = Math.exp(-agl / (200 + 0.55 * maxRidgeH(T)));
    var w = -sim.L.wind * LIFTK * s * decay;       // slope < 0 on windward faces -> lift
    if (w < 0) w *= 0.5 * sim.leeSink;
    return w;
  }
  function maxRidgeH(T) {
    var m = 0;
    for (var i = 0; i < T.ridges.length; i++) if (T.ridges[i].h > m) m = T.ridges[i].h;
    return m;
  }

  /* ------------------------------------------------------------------- sim */
  function polarSink(v) {
    var s = 0.55 + 0.0028 * (v - 22) * (v - 22);
    if (v < 18) s += (18 - v) * 0.55;
    return s;
  }

  function createSim(levelIndex, seed) {
    var L = LEVELS[clamp(levelIndex, 0, LEVELS.length - 1)];
    var T = buildTerrain(L);
    var rnd = mulberry32(seed || 1);
    var gates = T.ridges.map(function (r) { return { x: r.x, floor: r.h + 90, passed: false }; });
    return {
      L: L, level: levelIndex, T: T, rnd: rnd, t: 0, leeSink: 1 + levelIndex * 0.02,
      phase: 'launch', status: 'play', reason: '',
      x: START_X, y: 0, vx: 0, vy: 0, dir: 1, turn: null, airspeed: 0, vtarget: 27,
      theta: 0, vg: 0, cablePath: 0, tension: 0.2, snapT: 0, snapped: false, rolled: 0, groundRoll: true,
      gust: 0, gustT: 0, brake: 0, vario: 0, lift: 0, agl: 0, gates: gates, gatesPassed: 0,
      winchX: 160 + L.cable, landed: null, score: 0, stars: 0, events: [], released: false,
      releaseAlt: 0, stallWarn: false, windSeed: rnd() * 100
    };
  }

  function gustValue(sim) {
    var t = sim.t * 0.9 + sim.windSeed;
    return (Math.sin(t) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.3 + Math.sin(t * 4.9 + 0.4) * 0.1) * sim.L.gust;
  }

  function release(sim, why) {
    if (sim.phase !== 'launch') return false;
    sim.phase = 'flight';
    sim.released = true;
    sim.releaseAlt = sim.y;
    var th = sim.theta * Math.PI / 180;
    sim.airspeed = clamp(sim.vg, 20, 40);
    sim.vx = sim.airspeed * Math.cos(th) - sim.L.wind * 0.5;
    sim.vy = sim.airspeed * Math.sin(th);
    sim.vtarget = 27;
    sim.events.push({ type: why || 'release' });
    return true;
  }

  function stepLaunch(sim, dt, inp) {
    var L = sim.L;
    // winch speed ramp
    sim.vg = Math.min(31, sim.vg + 6.5 * dt);
    var prev = sim.theta;
    var rate = 15;
    sim.theta = clamp(sim.theta + (inp.pitch || 0) * rate * dt, 0, 60);
    var dth = Math.abs(sim.theta - prev) * Math.PI / 180 / dt;
    if (sim.groundRoll) {
      sim.rolled += sim.vg * dt;
      sim.x += sim.vg * dt; sim.y = 0;
      sim.airspeed = sim.vg;
      if (sim.vg >= 17 && sim.theta >= 3 || sim.vg >= 24) {
        sim.groundRoll = false;
      }
      sim.tension = 0.2 + 0.1 * sim.vg / 30;
      sim.vx = sim.vg; sim.vy = 0;
      sim.cablePath += sim.vg * dt;
      if (sim.theta > 14 && sim.vg < 22) { sim.theta = 14; }
      return;
    }
    var th = sim.theta * Math.PI / 180;
    // below flying speed the glider cannot be hauled up steeply
    var eff = sim.vg < 20 ? Math.min(th, 0.12) : th;
    sim.x += sim.vg * Math.cos(eff) * dt;
    sim.y += sim.vg * Math.sin(eff) * dt;
    sim.vx = sim.vg * Math.cos(eff); sim.vy = sim.vg * Math.sin(eff);
    sim.cablePath += sim.vg * dt;
    sim.airspeed = sim.vg;
    sim.gustT += dt;
    sim.gust = gustValue(sim);
    var base = 0.22 + 0.62 * Math.pow(sim.vg / 30, 1.5) * (Math.sin(eff) / Math.sin(35 * Math.PI / 180)) * 0.9;
    sim.tension = Math.max(0.1, (base + 0.5 * dth * 0.35) * (1 + sim.gust * 1.1));
    if (sim.tension > 1.0) {
      sim.snapT += dt;
      if (sim.snapT > 0.45) {
        sim.snapped = true;
        sim.events.push({ type: 'snap' });
        release(sim, 'snap');
        sim.vx *= 0.9;
        return;
      }
    } else sim.snapT = Math.max(0, sim.snapT - dt * 1.5);
    // cable end or tow too flat near the winch: auto release
    if (sim.cablePath >= L.cable + 60) release(sim, 'cableend');
  }

  function stepFlight(sim, dt, inp) {
    var L = sim.L, T = sim.T;
    // trimmed speed: nose-down input raises the target speed
    if (inp.pitch) sim.vtarget = clamp(sim.vtarget - inp.pitch * 14 * dt, 18, 52);
    sim.brake = clamp(sim.brake + ((inp.brake ? 1 : 0) - sim.brake) * Math.min(1, dt * 4), 0, 1);
    var vt = sim.vtarget * (1 - 0.06 * sim.brake);
    sim.airspeed += (vt - sim.airspeed) * Math.min(1, dt * 0.9);
    var v = sim.airspeed;
    // heading change
    if (inp.turn && !sim.turn && inp.turn !== sim.dir) sim.turn = { p: 0, to: inp.turn, from: sim.dir };
    var dirEff = sim.dir;
    var turnSink = 0;
    if (sim.turn) {
      sim.turn.p += dt / 1.4;
      dirEff = sim.turn.from * Math.cos(Math.PI * Math.min(1, sim.turn.p));
      turnSink = 0.9 * Math.sin(Math.PI * Math.min(1, sim.turn.p));
      if (sim.turn.p >= 1) { sim.dir = sim.turn.to; dirEff = sim.dir; sim.turn = null; }
    }
    var agl = Math.max(0, sim.y - groundAt(T, sim.x));
    sim.agl = agl;
    var wind = L.wind * clamp(0.45 + agl / 280, 0.45, 1);
    sim.gust = gustValue(sim);
    var w = liftAt(sim, sim.x, sim.y) * (1 + sim.gust);
    sim.lift = w;
    var sink = polarSink(v) + turnSink + sim.brake * (2.8 + 0.12 * v);
    sim.stallWarn = v < 19.5;
    var vzTarget = -sink + w;
    sim.vy += (vzTarget - sim.vy) * Math.min(1, dt * 1.6);
    sim.vx = dirEff * v - wind;
    sim.x += sim.vx * dt;
    sim.y += sim.vy * dt;
    // variometer: total energy compensated, so it reads air mass motion plus polar sink
    sim.vario += ((sim.vy) - sim.vario) * Math.min(1, dt * 3);
    if (v > VNE) {
      sim.status = 'lost'; sim.reason = 'Overspeed. The wings folded above the never-exceed speed.';
      sim.events.push({ type: 'crash' });
    }
    // gates
    for (var i = 0; i < sim.gates.length; i++) {
      var g = sim.gates[i];
      if (g.passed) continue;
      if (sim.x >= g.x && sim.x - sim.vx * dt < g.x) {
        var gl = sim.y - groundAt(T, g.x);
        if (gl >= 90) { g.passed = true; sim.gatesPassed++; sim.events.push({ type: 'gate', i: i }); }
        else sim.events.push({ type: 'lowgate', i: i });
      }
    }
    // ground contact
    var gh = groundAt(T, sim.x);
    if (sim.y <= gh + 0.2) landOrCrash(sim, gh);
  }

  function landOrCrash(sim, gh) {
    var T = sim.T;
    var sinkRate = Math.max(0, -sim.vy);
    var gs = Math.abs(sim.vx);
    var slope = Math.abs(slopeAt(T, sim.x));
    var onField = Math.abs(sim.x - T.fieldX) <= T.fieldHalf;
    sim.y = gh;
    var hardness = sinkRate > 3.2 || (slope > 0.28 && gs > 18) || sim.airspeed > 46;
    if (hardness) {
      sim.status = 'lost';
      sim.reason = sinkRate > 3.2 ? 'Hard landing at ' + sinkRate.toFixed(1) + ' m/s sink rate.' : 'Struck rising ground at speed.';
      sim.events.push({ type: 'crash' });
      return;
    }
    // rollout; airbrakes shorten it
    var decel = 2.6 + sim.brake * 2.0;
    var roll = (gs * gs) / (2 * decel);
    var stop = sim.x + Math.sign(sim.vx || sim.dir) * roll;
    sim.landed = { x: sim.x, stop: stop, onField: Math.abs(stop - T.fieldX) <= T.fieldHalf, sink: sinkRate, gs: gs };
    var dist = Math.abs(stop - T.spotX);
    sim.spotDist = dist;
    var allGates = sim.gatesPassed === sim.gates.length;
    if (!allGates) {
      sim.status = 'lost'; sim.reason = 'Landed without clearing all ridge gates (' + sim.gatesPassed + ' of ' + sim.gates.length + ').';
    } else if (!sim.landed.onField) {
      sim.status = 'lost'; sim.reason = 'Out-landing: the glider stopped ' + Math.round(Math.abs(stop - T.fieldX)) + ' m from the landing field.';
    } else {
      sim.status = 'won';
      var acc = clamp(1 - dist / (sim.L.zone * 1.1), 0, 1);
      sim.stars = dist <= sim.L.zone * 0.25 ? 3 : (dist <= sim.L.zone * 0.6 ? 2 : 1);
      sim.score = Math.round(sim.gatesPassed * 300 + acc * 1000 + Math.max(0, 1200 - sim.t * 2) + sim.stars * 200 - (sim.snapped ? 200 : 0));
    }
    sim.events.push({ type: 'landed' });
  }

  function step(sim, dt, inp) {
    if (sim.status !== 'play') return;
    sim.t += dt;
    if (sim.phase === 'launch') {
      if (inp.release && !sim.groundRoll && sim.y > 5) release(sim, 'release');
      else stepLaunch(sim, dt, inp);
    }
    if (sim.phase === 'flight') stepFlight(sim, dt, inp);
    if (sim.t > (sim.L.limit || 540) && sim.status === 'play') { sim.status = 'lost'; sim.reason = 'Daylight ran out before the task was finished.'; }
  }

  var Engine = {
    LEVELS: LEVELS, W: W, H: H, createSim: createSim, step: step, groundAt: groundAt, slopeAt: slopeAt, liftAt: liftAt,
    polarSink: polarSink, buildTerrain: buildTerrain, release: release
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;
  window.GliderEngine = Engine;

  /* ================================================================== UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STORE = 'gliderWinch.v1';
  var save = { best: {} };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && parsed.best) save = parsed; }
  } catch (err) { save = { best: {} }; }
  function persist() { try { window.localStorage.setItem(STORE, JSON.stringify(save)); } catch (err) { /* storage unavailable */ } }
  function unlockedCount() {
    var n = 1;
    for (var i = 0; i < LEVELS.length; i++) if (save.best[i]) n = Math.max(n, i + 2);
    return Math.min(n, LEVELS.length);
  }

  var ffOn = false;
  var sim = null, levelIdx = 0, paused = true, soundOn = true, attempt = 0, running = false;
  var inp = { pitch: 0, brake: false, turn: 0, release: false };
  var held = {}, camX = 0, camB = 0, trail = [], lastHud = 0, showLift = true, bgFar = null;
  var actx = null, vario = null;

  function audio() {
    if (!soundOn) return null;
    try {
      if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (err) { return null; }
  }
  function ensureVario() {
    var a = audio();
    if (!a || vario) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = 600; g.gain.value = 0;
    o.connect(g); g.connect(a.destination); o.start();
    vario = { o: o, g: g };
  }
  function varioSound(now) {
    if (!vario || !actx) return;
    var on = soundOn && !paused && sim && sim.phase === 'flight' && sim.status === 'play';
    var v = sim ? sim.vario : 0;
    var vol = 0;
    var t = actx.currentTime;
    if (on) {
      if (v > 0.3) {
        vario.o.frequency.setTargetAtTime(520 + v * 90, t, 0.02);
        var rate = 2 + v * 1.4;                                 // beeps per second rise with climb rate
        vol = ((now / 1000 * rate) % 1) < 0.55 ? 0.05 : 0;
      } else if (v < -2.2) {
        vario.o.frequency.setTargetAtTime(160 + v * 6, t, 0.05);
        vol = 0.04;
      }
    }
    vario.g.gain.setTargetAtTime(vol, t, 0.012);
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
    sim = createSim(levelIdx, (Date.now() & 0xffffff) + attempt * 104729);
    trail = []; camX = sim.x + 250; camB = -100; bgFar = null;
    inp.pitch = 0; inp.brake = false; inp.turn = 0; inp.release = false;
    updateHud(true);
    canvas.setAttribute('aria-label', 'Glider task ' + (levelIdx + 1) + ', ' + LEVELS[levelIdx].name + '. Winch launch, then soar across ' + sim.gates.length + ' ridge gates and land on the field.');
    say('Task ' + (levelIdx + 1) + ' ' + LEVELS[levelIdx].name + '. Hold the up arrow to climb on the winch, release with Space. Keep tension below the weak link.');
  }

  /* ------------------------------------------------------------ rendering */
  function mx(x) { return (x - camX) * SCALE + W * 0.4; }
  function my(y) { return H - (y - camB) * SCALE; }

  function makeFar() {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#16385f'); grd.addColorStop(0.65, '#5f9dc9'); grd.addColorStop(1, '#bfdcea');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    var r = mulberry32(levelIdx * 77 + 3);
    for (var i = 0; i < 7; i++) {
      var x = r() * W, y = 40 + r() * 190, s = 40 + r() * 70;
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.beginPath(); g.ellipse(x, y, s, s * 0.22, 0, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  function drawGlider(sx, sy, ang, dirEff, brake) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(Math.abs(dirEff) < 0.25 ? 0.25 * (dirEff >= 0 ? 1 : -1) : dirEff, 1);
    ctx.rotate(-ang);
    ctx.scale(1.5, 1.5);
    ctx.fillStyle = '#f4f7fb'; ctx.strokeStyle = '#1b2a3a'; ctx.lineWidth = 1.5;
    // fuselage
    ctx.beginPath(); ctx.moveTo(-26, -1); ctx.lineTo(14, -3); ctx.quadraticCurveTo(22, -2, 22, 0); ctx.quadraticCurveTo(14, 3, 0, 3); ctx.lineTo(-26, 1); ctx.closePath(); ctx.fill(); ctx.stroke();
    // wing (long thin)
    ctx.fillStyle = '#e8eef6';
    ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(8, -2); ctx.lineTo(6, -5 - brake * 0); ctx.lineTo(-8, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    // canopy
    ctx.fillStyle = '#7cc4ff'; ctx.beginPath(); ctx.ellipse(8, -4, 6, 3, 0, Math.PI, 0); ctx.fill();
    // tail
    ctx.fillStyle = '#e8eef6';
    ctx.beginPath(); ctx.moveTo(-26, -1); ctx.lineTo(-30, -12); ctx.lineTo(-22, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(-12, -4.6, 8, 1.6);
    // airbrake plates
    if (brake > 0.05) { ctx.fillStyle = '#ff6b57'; ctx.fillRect(-2, -5 - 8 * brake, 2, 8 * brake); ctx.fillRect(2, -5 - 8 * brake, 2, 8 * brake); }
    ctx.restore();
  }

  function render(ts) {
    var T = sim.T;
    if (!bgFar) bgFar = makeFar();
    // camera
    var lead = sim.dir * 160;
    var tx = sim.x + (sim.phase === 'launch' ? 280 : lead);
    camX += (tx - camX) * (reduceMotion ? 1 : 0.06);
    var tb = Math.max(-100, sim.y - 0.5 * H / SCALE);
    camB += (tb - camB) * (reduceMotion ? 1 : 0.05);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.drawImage(bgFar, 0, 0, W, H);
    // distant mountains parallax
    ctx.fillStyle = 'rgba(40,70,100,0.55)';
    ctx.beginPath(); ctx.moveTo(0, H);
    for (var px = 0; px <= W; px += 20) {
      var wx = camX * 0.25 + px / SCALE;
      var hh = 120 + 90 * Math.sin(wx * 0.0021) + 60 * Math.sin(wx * 0.0057 + 1);
      ctx.lineTo(px, H - 60 - (hh * SCALE * 0.9) - (camB + 100) * SCALE * 0.15);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    // terrain
    var xl = camX - W * 0.4 / SCALE - 20, xr = camX + W * 0.6 / SCALE + 20;
    ctx.beginPath(); ctx.moveTo(mx(xl), H + 2);
    for (var x = xl; x <= xr; x += 14) ctx.lineTo(mx(x), my(groundAt(T, x)));
    ctx.lineTo(mx(xr), H + 2); ctx.closePath();
    var tg = ctx.createLinearGradient(0, my(500), 0, my(-100));
    tg.addColorStop(0, '#7b8a6a'); tg.addColorStop(0.5, '#4d6a3f'); tg.addColorStop(1, '#2f4a2c');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = '#243c22'; ctx.lineWidth = 2; ctx.stroke();
    // landing field
    var fl = T.fieldX - T.fieldHalf, fr = T.fieldX + T.fieldHalf;
    ctx.fillStyle = '#9ccf6b'; ctx.fillRect(mx(fl), my(0) - 2, (fr - fl) * SCALE, 4);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(mx(T.spotX) - 1.5, my(0) - 14, 3, 14);
    ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.moveTo(mx(T.spotX) + 1.5, my(0) - 14); ctx.lineTo(mx(T.spotX) + 16, my(0) - 10); ctx.lineTo(mx(T.spotX) + 1.5, my(0) - 6); ctx.fill();
    // lift field overlay
    if (showLift) {
      for (var gx = Math.floor(xl / 70) * 70; gx < xr; gx += 70) {
        var gy0 = groundAt(T, gx);
        for (var gy = gy0 + 40; gy < gy0 + 700; gy += 80) {
          var sy = my(gy);
          if (sy < -10 || sy > H + 10) continue;
          var wv = liftAt(sim, gx, gy);
          if (Math.abs(wv) < 0.4) continue;
          var a = clamp(Math.abs(wv) / 4, 0.12, 0.8);
          ctx.strokeStyle = wv > 0 ? 'rgba(110,255,160,' + a.toFixed(2) + ')' : 'rgba(255,120,110,' + a.toFixed(2) + ')';
          ctx.lineWidth = 1.6;
          var len = clamp(Math.abs(wv) * 5, 4, 20);
          var sx2 = mx(gx), dv = wv > 0 ? -1 : 1;   // screen direction of the arrow head
          ctx.beginPath();
          ctx.moveTo(sx2, sy - dv * len / 2); ctx.lineTo(sx2, sy + dv * len / 2);
          ctx.moveTo(sx2 - 3, sy + dv * (len / 2 - 4)); ctx.lineTo(sx2, sy + dv * len / 2); ctx.lineTo(sx2 + 3, sy + dv * (len / 2 - 4));
          ctx.stroke();
        }
      }
    }
    // gates
    sim.gates.forEach(function (g, gi) {
      var gx2 = mx(g.x), gb = my(groundAt(T, g.x) + 90), gg = my(groundAt(T, g.x));
      ctx.strokeStyle = g.passed ? '#6dff9a' : '#ffd166'; ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(gx2, gg); ctx.lineTo(gx2, gb - 120); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(gx2 - 18, gb); ctx.lineTo(gx2 + 18, gb); ctx.stroke();
      ctx.fillStyle = g.passed ? '#6dff9a' : '#ffd166';
      ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('G' + (gi + 1), gx2, gb - 126);
    });
    // winch and cable
    var wxp = mx(sim.winchX), wyp = my(0);
    ctx.fillStyle = '#c0392b'; ctx.fillRect(wxp - 10, wyp - 12, 20, 12);
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(wxp - 5, wyp, 3, 0, Math.PI * 2); ctx.arc(wxp + 5, wyp, 3, 0, Math.PI * 2); ctx.fill();
    if (sim.phase === 'launch') {
      var tens = sim.tension;
      ctx.strokeStyle = tens > 0.85 ? '#ff5a4a' : '#e8e8e8'; ctx.lineWidth = tens > 0.85 ? 2.6 : 1.4;
      ctx.beginPath(); ctx.moveTo(mx(sim.x) + sim.dir * 20, my(sim.y) + 2); ctx.lineTo(wxp, wyp - 8); ctx.stroke();
    }
    // trail
    if (trail.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      trail.forEach(function (p, i) { if (i === 0) ctx.moveTo(mx(p[0]), my(p[1])); else ctx.lineTo(mx(p[0]), my(p[1])); });
      ctx.stroke();
    }
    // glider
    var dirEff = sim.turn ? sim.turn.from * Math.cos(Math.PI * Math.min(1, sim.turn.p)) : sim.dir;
    var ang = Math.atan2(sim.vy, Math.max(12, Math.abs(sim.vx) + 14)) * 0.9;
    drawGlider(mx(sim.x), my(sim.y) - 4, ang, dirEff, sim.brake);
    // snap flash
    if (sim.snapped && sim.t % 1 < 0.5 && sim.phase === 'flight' && sim.t < 8) {
      ctx.fillStyle = '#ff6b57'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WEAK LINK BROKE', mx(sim.x), my(sim.y) - 30);
    }
    // wind sock
    ctx.fillStyle = '#ffffff'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Wind ' + sim.L.wind + ' m/s from the right', 12, 20);
  }

  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 90) return;
    lastHud = now;
    $('hudTask').textContent = (levelIdx + 1) + '/' + LEVELS.length + ' ' + sim.L.name;
    $('hudGates').textContent = sim.gatesPassed + '/' + sim.gates.length;
    $('hudAlt').textContent = Math.round(sim.phase === 'launch' ? sim.y : sim.agl) + ' m';
    $('hudSpeed').textContent = Math.round(sim.airspeed * 3.6) + ' km/h';
    var vz = sim.vario;
    $('hudVario').textContent = (vz >= 0 ? '+' : '') + vz.toFixed(1) + ' m/s';
    $('hudDist').textContent = Math.max(0, Math.round(sim.T.fieldX - sim.x)) + ' m';
    var vp = clamp((vz + 5) / 10, 0, 1) * 100;
    $('varioFill').style.left = Math.min(50, vp) + '%';
    $('varioFill').style.width = Math.abs(vp - 50) + '%';
    $('varioFill').className = vz >= 0 ? 'up' : 'down';
    $('varioBar').setAttribute('aria-valuenow', vz.toFixed(1));
    var isL = sim.phase === 'launch';
    $('tensionWrap').hidden = !isL;
    var tp = clamp(sim.tension, 0, 1.2) / 1.2 * 100;
    $('tensionFill').style.width = tp + '%';
    $('tensionFill').className = sim.tension > 0.85 ? 'hot' : '';
    $('tensionBar').setAttribute('aria-valuenow', String(Math.round(sim.tension * 100)));
    $('pitchRow').textContent = isL ? 'Climb angle ' + Math.round(sim.theta) + ' deg' : (sim.stallWarn ? 'STALL WARNING - lower the nose' : 'Trim speed ' + Math.round(sim.vtarget * 3.6) + ' km/h');
    $('releaseBtn').disabled = !(isL && !sim.groundRoll && sim.y > 5);
    $('brakeBtn').setAttribute('aria-pressed', inp.brake ? 'true' : 'false');
  }

  function handleEvents() {
    for (var i = 0; i < sim.events.length; i++) {
      var e = sim.events[i];
      if (e.type === 'snap') { tone(500, 0.3, 'sawtooth', 0.08, 90); say('Weak link broke. Free flight at ' + Math.round(sim.y) + ' metres.'); }
      else if (e.type === 'release') { tone(700, 0.12, 'triangle', 0.06); ensureVario(); say('Cable released at ' + Math.round(sim.y) + ' metres. Find the ridge lift.'); }
      else if (e.type === 'cableend') { tone(600, 0.15, 'triangle', 0.06); ensureVario(); say('Cable ran out and released.'); }
      else if (e.type === 'gate') { tone(880, 0.2, 'sine', 0.07); say('Gate ' + (e.i + 1) + ' cleared. ' + sim.gatesPassed + ' of ' + sim.gates.length + '.'); }
      else if (e.type === 'lowgate') { tone(240, 0.25, 'square', 0.04); say('Gate ' + (e.i + 1) + ' crossed too low. Climb above the dashed line and come back.'); }
      else if (e.type === 'crash') { tone(120, 0.6, 'sawtooth', 0.08, 50); }
    }
    sim.events.length = 0;
  }

  /* ---------------------------------------------------------- game loop */
  var lastTs = 0, acc = 0;
  function readInput() {
    inp.pitch = (held.up ? 1 : 0) - (held.down ? 1 : 0);
    inp.brake = !!(held.brake || (held.space && sim.phase === 'flight'));
    inp.release = false;
  }
  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!paused && sim.status === 'play') {
      readInput();
      acc += dt * ((ffOn && sim.phase === 'flight' && sim.agl > 150) ? 2 : 1);
      while (acc >= 1 / 60) {
        step(sim, 1 / 60, inp);
        acc -= 1 / 60;
        inp.turn = 0;
        if (sim.status !== 'play') break;
      }
      if (sim.phase === 'flight' && (Math.round(sim.t * 10) % 3 === 0)) {
        var last = trail[trail.length - 1];
        if (!last || Math.hypot(last[0] - sim.x, last[1] - sim.y) > 25) { trail.push([sim.x, sim.y]); if (trail.length > 140) trail.shift(); }
      }
      handleEvents();
      varioSound(ts);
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
      tone(523, 0.2, 'sine', 0.07);
      setTimeout(function () { tone(784, 0.3, 'sine', 0.07); }, 180);
    }
    if (vario) vario.g.gain.setTargetAtTime(0, actx.currentTime, 0.02);
    updateHud(true);
    $('resTitle').textContent = won ? 'Task complete' : 'Task failed';
    $('resBody').textContent = won
      ? 'Stopped ' + Math.round(sim.spotDist) + ' m from the spot after ' + Math.round(sim.t) + ' s. Score ' + sim.score + '. Stars ' + sim.stars + ' of 3.'
      : sim.reason;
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
      var n = document.createElement('strong'); n.textContent = String(i + 1);
      var nm = document.createElement('span'); nm.textContent = L.name;
      var st = document.createElement('em'); st.textContent = best ? (best.stars + ' of 3 stars') : (i < open ? 'ready' : 'locked');
      b.appendChild(n); b.appendChild(nm); b.appendChild(st);
      b.disabled = i >= open;
      b.setAttribute('aria-label', 'Task ' + (i + 1) + ' ' + L.name + ', ' + (best ? best.stars + ' stars' : (i < open ? 'unlocked' : 'locked')));
      b.addEventListener('click', function () { startRun(i); });
      grid.appendChild(b);
    });
  }
  function showMenu() {
    paused = true;
    buildLevelGrid();
    $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true; $('menuOverlay').hidden = false;
    var first = $('levelGrid').querySelector('button:not([disabled])');
    if (first) first.focus();
  }
  function startRun(i) {
    loadLevel(i);
    $('menuOverlay').hidden = true; $('resultOverlay').hidden = true; $('pauseOverlay').hidden = true;
    paused = false; acc = 0; held = {};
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
  var KEYMAP = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', b: 'brake' };
  function toggleFast() {
    ffOn = !ffOn; $('ffBtn').setAttribute('aria-pressed', ffOn ? 'true' : 'false');
    say(ffOn ? 'Fast forward on while you are high above the ground.' : 'Fast forward off.');
  }
  function doRelease() { if (sim && !paused && sim.phase === 'launch' && !sim.groundRoll && sim.y > 5) release(sim, 'release'); handleEvents(); }
  function doTurn(d) { if (sim && !paused && sim.phase === 'flight') inp.turn = d; }

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (!$('helpModal').hidden) { if (k === 'Escape' || k === 'h') { closeHelp(); ev.preventDefault(); } return; }
    if (k === 'h' || k === '?') { openHelp(); ev.preventDefault(); return; }
    if (!$('menuOverlay').hidden) return;
    var onBody = ev.target === document.body || ev.target === canvas;
    if (k === 'p' || k === 'Escape') { setPaused(!paused); ev.preventDefault(); return; }
    if (k === 'r') { startRun(levelIdx); ev.preventDefault(); return; }
    if (k === 'm') { showMenu(); return; }
    if (k === 'l') { showLift = !showLift; return; }
    if (k === 'f') { toggleFast(); return; }
    if (!onBody) return;
    if (k === ' ') {
      ev.preventDefault();
      if (sim.phase === 'launch') doRelease(); else held.space = true;
      return;
    }
    if (k === 'ArrowLeft' || k === 'a') { ev.preventDefault(); doTurn(-1); return; }
    if (k === 'ArrowRight' || k === 'd') { ev.preventDefault(); doTurn(1); return; }
    if (KEYMAP[k]) { held[KEYMAP[k]] = true; ev.preventDefault(); }
  });
  document.addEventListener('keyup', function (ev) {
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (k === ' ') held.space = false;
    if (KEYMAP[k]) held[KEYMAP[k]] = false;
  });
  window.addEventListener('blur', function () { held = {}; if (sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && sim && sim.status === 'play' && $('menuOverlay').hidden) setPaused(true); });
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      running = false;
      if (actx) { try { actx.close(); } catch (err) { /* already closed */ } actx = null; vario = null; }
    }
  });

  function holdButton(id, key) {
    var b = $(id);
    function on(ev) { held[key] = true; b.classList.add('down'); ev.preventDefault(); }
    function off() { held[key] = false; b.classList.remove('down'); }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { held[key] = true; ev.preventDefault(); } });
    b.addEventListener('keyup', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { held[key] = false; } });
  }
  holdButton('pitchUp', 'up'); holdButton('pitchDown', 'down'); holdButton('brakeBtn', 'brake');
  $('turnL').addEventListener('click', function () { doTurn(-1); });
  $('turnR').addEventListener('click', function () { doTurn(1); });
  $('releaseBtn').addEventListener('click', doRelease);
  $('ffBtn').addEventListener('click', toggleFast);
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('soundBtn').addEventListener('click', function () {
    soundOn = !soundOn; $('soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false'); $('soundBtn').classList.toggle('off', !soundOn);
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

  window.GliderWinch = {
    get sim() { return sim; }, loadLevel: loadLevel, startRun: startRun,
    advance: function (sec, input) {
      var n = Math.round(sec * 60);
      for (var i = 0; i < n && sim.status === 'play'; i++) step(sim, 1 / 60, input || inp);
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
