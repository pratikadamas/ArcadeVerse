/* Harpoon Line - Lyle-gun line-throwing and breeches-buoy rescue.
 * Pure vanilla JS. The ballistics engine (createSim) is DOM free; the UI layer
 * is attached only when a document is present. Units: metres, seconds. */
(function () {
  'use strict';

  var W = 900, H = 560;
  var G = 9.81;
  var V_MAX = 82;                   // muzzle speed at full charge (m/s)
  var K_AIR = 0.00055;              // aerodynamic drag of the projectile
  var K_ROPE = 0.0000045;           // extra drag per metre of trailing line paid out
  var BAR_H = 15;                   // height of the target rigging bar above the sea
  var DECK_H = 6;                   // height of the gun above the sea

  var NAMES = ['Coaster in Fog', 'Trawler Aground', 'Collier Adrift', 'Schooner on Shoals', 'Ketch off the Reef', 'Packet in the Gale',
    'Barque on the Bar', 'Tanker Breaking Up', 'Lightship Adrift', 'Whaler in the Ice', 'Cutter at the Cliffs', 'Hurricane Freighter'];

  function callParams(i) {
    return {
      name: NAMES[i],
      dist: 170 + i * 22,
      tail: 3 + i * 0.8,
      cross: (i % 2 === 0 ? 1 : -1) * (2 + i * 0.75),
      gust: 0.05 + i * 0.018,
      roll: 2 + i * 0.3,
      rollT: 4.8 - i * 0.1,
      tolY: 12 - i * 0.35,
      tolZ: 12 - i * 0.5,
      shots: i < 4 ? 5 : (i < 8 ? 4 : 3),
      drift: 0.3 + i * 0.1,
      strain: 0.55 + i * 0.035,
      swellT: 5.2 - i * 0.14,
      crew: 1 + (i % 4)
    };
  }
  var LEVEL_COUNT = 12;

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

  /* ------------------------------------------------------------------ sim */
  function createSim(levelIndex, seed) {
    var L = callParams(clamp(levelIndex, 0, LEVEL_COUNT - 1));
    var rnd = mulberry32(seed || 1);
    return {
      L: L, level: levelIndex, rnd: rnd, t: 0, phase: 'aim', status: 'play', reason: '',
      elev: 32, azim: 0, charge: 0.8, shotsLeft: L.shots, shotsUsed: 0,
      z0: (rnd() - 0.5) * 2 * Math.min(18, 6 + levelIndex * 1.2), phiR: rnd() * 6.28, phiH: rnd() * 6.28, phiS: rnd() * 6.28, phiG: rnd() * 6.28,
      proj: null, trail: [], lastShot: null, reload: 0, msg: '', haul: null, events: [], score: 0, stars: 0, hauledTime: 0
    };
  }

  function rollAt(sim, t) { return sim.L.roll * Math.sin(2 * Math.PI * t / sim.L.rollT + sim.phiR); }
  function targetX(sim, t) { return sim.L.dist + sim.L.drift * t + 3 * Math.sin(t * 0.7 + sim.phiH); }
  function targetZ(sim, t) { return sim.z0 + 2.5 * Math.sin(t * 0.45 + sim.phiH); }
  function barY(sim, t) { return BAR_H + 2.4 * Math.sin(2 * Math.PI * t / (sim.L.swellT * 0.8) + sim.phiH); }
  function deckY(sim, t) { return DECK_H + 1.2 * Math.sin(2 * Math.PI * t / sim.L.swellT + sim.phiS); }
  function seaY(x, t) { return 0.9 * Math.sin(x * 0.045 - t * 1.3) + 0.5 * Math.sin(x * 0.11 - t * 2.1); }
  function swellStrain(sim, t) {
    var s = 0.5 + 0.5 * Math.sin(2 * Math.PI * t / sim.L.swellT + sim.phiS);
    return clamp(s * 0.85 + 0.15 * (0.5 + 0.5 * Math.sin(t * 2.7 + sim.phiG)), 0, 1);
  }

  function windAt(sim, y, t) {
    var f = 0.5 + 0.5 * Math.min(1, Math.max(0, y) / 35);          // wind shear: stronger aloft
    var gust = 1 + sim.L.gust * Math.sin(t * 1.9 + sim.phiG) + sim.L.gust * 0.5 * Math.sin(t * 4.3);
    return { x: sim.L.tail * f * gust, z: sim.L.cross * f * gust };
  }

  function fire(sim) {
    if (sim.status !== 'play' || sim.phase !== 'aim' || sim.reload > 0 || sim.shotsLeft <= 0) return false;
    var roll = rollAt(sim, sim.t) * Math.PI / 180;
    var e = clamp(sim.elev * Math.PI / 180 + roll, 0.02, 1.5);
    var a = sim.azim * Math.PI / 180;
    var v = V_MAX * sim.charge;
    sim.proj = {
      x: 0, y: deckY(sim, sim.t), z: 0,
      vx: v * Math.cos(e) * Math.cos(a), vy: v * Math.sin(e), vz: v * Math.cos(e) * Math.sin(a),
      len: 0, t0: sim.t, apex: 0
    };
    sim.trail = [[0, sim.proj.y, 0]];
    sim.shotsLeft--; sim.shotsUsed++;
    sim.phase = 'flight';
    sim.events.push({ type: 'fire' });
    return true;
  }

  function endShot(sim, ok, why, p) {
    sim.lastShot = { ok: ok, why: why, x: p.x, y: p.y, z: p.z, trail: sim.trail.slice() };
    sim.proj = null;
    if (ok) {
      sim.phase = 'haul';
      sim.haul = { p: 0, tension: 0.2, over: 0, hauling: false, sx: p.x, parted: false };
      sim.msg = 'Line is fast over the rigging. Haul the breeches buoy.';
      sim.events.push({ type: 'caught' });
    } else {
      sim.msg = why;
      sim.events.push({ type: 'miss', why: why });
      if (sim.shotsLeft <= 0) { sim.status = 'lost'; sim.reason = 'Out of shot lines. ' + why; }
      else { sim.phase = 'aim'; sim.reload = 1.4; }
    }
  }

  function stepFlight(sim, dt) {
    var p = sim.proj;
    var w = windAt(sim, p.y, sim.t);
    var rx = p.vx - w.x, ry = p.vy, rz = p.vz - w.z;
    var sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
    var k = K_AIR + K_ROPE * p.len;
    p.vx += -k * sp * rx * dt;
    p.vy += (-G - k * sp * ry) * dt;
    p.vz += -k * sp * rz * dt;
    var px = p.x, py = p.y, pz = p.z;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.len += Math.sqrt((p.x - px) * (p.x - px) + (p.y - py) * (p.y - py) + (p.z - pz) * (p.z - pz));
    if (p.y > p.apex) p.apex = p.y;
    var last = sim.trail[sim.trail.length - 1];
    if (Math.abs(p.x - last[0]) + Math.abs(p.y - last[1]) > 2.5) sim.trail.push([p.x, p.y, p.z]);
    // crossing the target vessel
    var tx = targetX(sim, sim.t);
    if (px < tx && p.x >= tx) {
      var f = (tx - px) / Math.max(1e-6, p.x - px);
      var cy = py + (p.y - py) * f, cz = pz + (p.z - pz) * f;
      var dy = cy - barY(sim, sim.t), dz = cz - targetZ(sim, sim.t);
      var q = { x: tx, y: cy, z: cz };
      sim.trail.push([tx, cy, cz]);
      if (Math.abs(dy) <= sim.L.tolY && Math.abs(dz) <= sim.L.tolZ) endShot(sim, true, '', q);
      else {
        var why = Math.abs(dy) > sim.L.tolY
          ? (dy > 0 ? 'The line flew ' + Math.round(dy) + ' m too high over the wreck.' : 'The line struck the hull ' + Math.round(-dy) + ' m below the rigging.')
          : 'The line missed the rigging ' + Math.round(Math.abs(dz)) + ' m to the ' + (dz > 0 ? 'right' : 'left') + '.';
        sim.phase = 'flight';
        endShot(sim, false, why, q);
      }
      return;
    }
    if (p.y <= seaY(p.x, sim.t) && p.vy < 0) {
      sim.trail.push([p.x, Math.max(0, p.y), p.z]);
      var shortBy = Math.round(Math.max(0, tx - p.x));
      endShot(sim, false, shortBy < 2 ? 'The shot dropped into the sea right at the hull.' : 'The shot fell ' + shortBy + ' m short into the sea.', p);
      return;
    }
    if (p.x > tx + 80 || sim.t - p.t0 > 20) endShot(sim, false, 'The shot overshot the wreck.', p);
  }

  function stepHaul(sim, dt, hauling) {
    var h = sim.haul;
    h.hauling = !!hauling;
    var target = 0.18 + sim.L.strain * swellStrain(sim, sim.t) * 0.8 + (hauling ? 0.36 : 0);
    h.tension += (target - h.tension) * Math.min(1, dt * 6);
    if (h.tension > 1) {
      h.over += dt;
      if (h.over > 0.4) {
        h.parted = true;
        sim.events.push({ type: 'parted' });
        sim.msg = 'The line parted under strain. Fire a new line.';
        sim.haul = null;
        if (sim.shotsLeft <= 0) { sim.status = 'lost'; sim.reason = 'The line parted with no shot lines left.'; }
        else { sim.phase = 'aim'; sim.reload = 1.4; }
        return;
      }
    } else h.over = Math.max(0, h.over - dt * 1.5);
    if (hauling) {
      h.p += dt * 0.14 * clamp(1.15 - h.tension, 0.2, 1);
      sim.hauledTime += dt;
    }
    if (h.p >= 1) {
      sim.status = 'won';
      sim.stars = sim.shotsUsed <= 1 ? 3 : (sim.shotsUsed === 2 ? 2 : 1);
      sim.score = Math.round(sim.L.crew * 400 + sim.shotsLeft * 250 + sim.stars * 300 + Math.max(0, 900 - sim.t * 3));
      sim.events.push({ type: 'rescued' });
    }
  }

  function step(sim, dt, inp) {
    if (sim.status !== 'play') return;
    sim.t += dt;
    if (sim.reload > 0) sim.reload = Math.max(0, sim.reload - dt);
    if (sim.phase === 'flight') stepFlight(sim, dt);
    else if (sim.phase === 'haul') stepHaul(sim, dt, inp && inp.haul);
  }

  var Engine = {
    callParams: callParams, LEVEL_COUNT: LEVEL_COUNT, createSim: createSim, step: step, fire: fire, rollAt: rollAt,
    targetX: targetX, targetZ: targetZ, barY: barY, windAt: windAt, swellStrain: swellStrain, V_MAX: V_MAX
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;
  window.HarpoonEngine = Engine;

  /* ================================================================== UI */
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var STORE = 'harpoonLine.v1';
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
  var held = {}, lastHud = 0, actx = null, flashT = 0, splash = [];
  var SX0 = 70, SC = 1.65, SEA = 400;
  function sx(x) { return SX0 + x * SC; }
  function sy(y) { return SEA - y * SC; }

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

  function loadCall(i) {
    levelIdx = clamp(i, 0, LEVEL_COUNT - 1);
    attempt++;
    sim = createSim(levelIdx, (Date.now() & 0xffffff) + attempt * 15485863);
    splash = []; held = {};
    updateHud(true);
    canvas.setAttribute('aria-label', 'Storm rescue call ' + (levelIdx + 1) + ', ' + sim.L.name + '. Aim the Lyle gun, fire over the wreck and haul the breeches buoy.');
    say('Call ' + (levelIdx + 1) + ' ' + sim.L.name + '. Wreck about ' + Math.round(sim.L.dist) + ' metres off, wind ' + sim.L.tail.toFixed(0) + ' metres per second.');
  }

  /* ------------------------------------------------------------ rendering */
  function drawSea(t) {
    var g = ctx.createLinearGradient(0, SEA - 40, 0, H);
    g.addColorStop(0, '#1d4a6b'); g.addColorStop(1, '#0a1f30');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (var px = 0; px <= W; px += 6) {
      var x = (px - SX0) / SC;
      ctx.lineTo(px, sy(seaY(x, t)));
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,230,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var q = 0; q <= W; q += 6) { var xx = (q - SX0) / SC; if (q === 0) ctx.moveTo(q, sy(seaY(xx, t))); else ctx.lineTo(q, sy(seaY(xx, t))); }
    ctx.stroke();
  }

  function hull(cx, cy, ang, len, col, flip) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); if (flip) ctx.scale(-1, 1);
    ctx.fillStyle = col; ctx.strokeStyle = '#0a1018'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-len / 2, -4); ctx.lineTo(len / 2 + 10, -8); ctx.lineTo(len / 2 - 8, 16); ctx.lineTo(-len / 2 + 10, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d9d0b8'; ctx.fillRect(-len / 4, -22, len / 4, 18); ctx.strokeRect(-len / 4, -22, len / 4, 18);
    ctx.restore();
  }

  function render(ts) {
    var t = sim.t;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    var sky = ctx.createLinearGradient(0, 0, 0, SEA);
    sky.addColorStop(0, '#1a2430'); sky.addColorStop(1, '#4a5c6c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // rain streaks tilted by the wind
    ctx.strokeStyle = 'rgba(190,210,230,0.14)'; ctx.lineWidth = 1;
    var tilt = sim.L.tail * 1.6;
    for (var i = 0; i < 46; i++) {
      var rx = ((i * 97 + (ts * 0.35)) % (W + 80)) - 40, ry = (i * 53 + ts * 0.6) % SEA;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - tilt, ry + 12); ctx.stroke();
    }
    drawSea(t);
    // rescue vessel (gun deck)
    var roll = rollAt(sim, t);
    var dy = deckY(sim, t) - DECK_H;
    hull(sx(-4), sy(2 + dy), roll * Math.PI / 180, 100, '#6b3b2a', false);
    // gun barrel
    var elevR = (sim.elev + roll) * Math.PI / 180;
    ctx.save(); ctx.translate(sx(0), sy(deckY(sim, t)));
    ctx.fillStyle = '#2a2f36'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(-elevR); ctx.fillStyle = '#3d444d'; ctx.fillRect(0, -3, 34, 6); ctx.restore();
    // target vessel
    var tx = targetX(sim, t), by = barY(sim, t);
    var tAng = 0.1 * Math.sin(t * 0.9 + sim.phiH);
    hull(sx(tx), sy(2.5 + 1.5 * Math.sin(t * 0.8 + sim.phiH)), tAng, 120, '#3a4a5a', true);
    ctx.strokeStyle = '#d9d0b8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx(tx), sy(3)); ctx.lineTo(sx(tx), sy(by + 4)); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx(tx) - 14, sy(by)); ctx.lineTo(sx(tx) + 14, sy(by)); ctx.stroke();
    // target window
    ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
    ctx.strokeRect(sx(tx) - 5, sy(by + sim.L.tolY), 10, sim.L.tolY * 2 * SC); ctx.setLineDash([]);
    // vacuum guide
    if (sim.phase === 'aim' && sim.status === 'play') {
      var e = sim.elev * Math.PI / 180, v = V_MAX * sim.charge, a = sim.azim * Math.PI / 180;
      var vx = v * Math.cos(e) * Math.cos(a), vy = v * Math.sin(e);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      for (var tt = 0.2; tt < 8; tt += 0.25) {
        var gx = vx * tt, gy = DECK_H + vy * tt - 0.5 * G * tt * tt;
        if (gy < 0) break;
        ctx.fillRect(sx(gx) - 1.5, sy(gy) - 1.5, 3, 3);
      }
    }
    // last shot ghost
    if (sim.lastShot && sim.phase !== 'haul') {
      ctx.strokeStyle = 'rgba(255,120,110,0.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]);
      ctx.beginPath();
      sim.lastShot.trail.forEach(function (p, i) { if (i === 0) ctx.moveTo(sx(p[0]), sy(p[1])); else ctx.lineTo(sx(p[0]), sy(p[1])); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // line in flight
    if (sim.proj) {
      ctx.strokeStyle = '#f2e6c0'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      sim.trail.forEach(function (p, i) { if (i === 0) ctx.moveTo(sx(p[0]), sy(p[1])); else ctx.lineTo(sx(p[0]), sy(p[1])); });
      ctx.lineTo(sx(sim.proj.x), sy(sim.proj.y)); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(sx(sim.proj.x), sy(sim.proj.y), 4, 0, Math.PI * 2); ctx.fill();
    }
    // fast line and buoy
    if (sim.haul) {
      var h = sim.haul;
      var x0 = sx(0), y0 = sy(deckY(sim, t)), x1 = sx(tx), y1 = sy(by);
      var slack = 1 - clamp(h.tension, 0, 1);
      var midx = (x0 + x1) / 2, midy = (y0 + y1) / 2 + 8 + slack * 70;
      ctx.strokeStyle = h.tension > 0.85 ? '#ff6b57' : '#f2e6c0'; ctx.lineWidth = h.tension > 0.85 ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(midx, midy, x1, y1); ctx.stroke();
      var u = h.p, bx = (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * midx + u * u * x0, byy = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * midy + u * u * y0;
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(bx, byy + 6, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
    // plan inset (lateral drift)
    var ix = 12, iy = 12, iw = 220, ih = 104;
    ctx.fillStyle = 'rgba(8,16,26,0.72)'; ctx.fillRect(ix, iy, iw, ih);
    ctx.strokeStyle = 'rgba(180,210,240,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(ix, iy, iw, ih);
    ctx.fillStyle = '#9bb0c8'; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('PLAN VIEW (lateral)', ix + 6, iy + 12);
    var pr = Math.max(500, sim.L.dist + 120);
    function px2(x) { return ix + 8 + (x / pr) * (iw - 16); }
    function pz2(z) { return iy + ih / 2 + 6 - z * 1.05; }
    ctx.strokeStyle = 'rgba(180,210,240,0.25)';
    ctx.beginPath(); ctx.moveTo(ix + 4, pz2(0)); ctx.lineTo(ix + iw - 4, pz2(0)); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(px2(tx) - 2, pz2(targetZ(sim, t)) - sim.L.tolZ * 1.05, 4, sim.L.tolZ * 2.1);
    ctx.fillStyle = '#6b3b2a'; ctx.fillRect(px2(0) - 3, pz2(0) - 3, 6, 6);
    var tr = sim.proj ? sim.trail : (sim.lastShot ? sim.lastShot.trail : null);
    if (tr) {
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5; ctx.beginPath();
      tr.forEach(function (p, i) { if (i === 0) ctx.moveTo(px2(p[0]), pz2(p[2])); else ctx.lineTo(px2(p[0]), pz2(p[2])); });
      if (sim.proj) ctx.lineTo(px2(sim.proj.x), pz2(sim.proj.z));
      ctx.stroke();
    }
    // aim azimuth tick
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(px2(0), pz2(0)); ctx.lineTo(px2(pr * 0.9), pz2(Math.tan(sim.azim * Math.PI / 180) * pr * 0.9)); ctx.stroke(); ctx.setLineDash([]);
    // wind arrows
    var wv = windAt(sim, 20, t);
    ctx.strokeStyle = '#8fd2ff'; ctx.fillStyle = '#8fd2ff'; ctx.lineWidth = 2;
    var wcx = ix + iw - 30, wcy = iy + 30, wl = 2.6;
    ctx.beginPath(); ctx.moveTo(wcx, wcy); ctx.lineTo(wcx + wv.x * wl, wcy - wv.z * wl); ctx.stroke();
    ctx.beginPath(); ctx.arc(wcx, wcy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9bb0c8'; ctx.fillText('wind', wcx - 12, wcy + 22);
    // splashes
    splash.forEach(function (s) {
      ctx.strokeStyle = 'rgba(220,240,255,' + clamp(s.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
    });
    if (flashT > 0) { ctx.fillStyle = 'rgba(255,230,170,' + (flashT * 0.5).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    // roll indicator
    ctx.save(); ctx.translate(W - 60, 56);
    ctx.fillStyle = 'rgba(8,16,26,0.72)'; ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(180,210,240,0.5)'; ctx.stroke();
    ctx.rotate(roll * Math.PI / 180 * 2.2); ctx.strokeStyle = Math.abs(roll) < sim.L.roll * 0.2 ? '#6ccf9a' : '#e8f0f8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(28, 0); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#9bb0c8'; ctx.textAlign = 'center'; ctx.font = '10px system-ui, sans-serif'; ctx.fillText('DECK ROLL', W - 60, 106);
  }

  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 90) return;
    lastHud = now;
    $('hudCall').textContent = (levelIdx + 1) + '/' + LEVEL_COUNT + ' ' + sim.L.name;
    $('hudShots').textContent = String(sim.shotsLeft);
    $('hudElev').textContent = sim.elev.toFixed(1) + ' deg';
    $('hudAzim').textContent = (sim.azim >= 0 ? '+' : '') + sim.azim.toFixed(1) + ' deg';
    $('hudCharge').textContent = Math.round(sim.charge * 100) + '%';
    $('hudRange').textContent = Math.round(targetX(sim, sim.t)) + ' m';
    var inHaul = sim.phase === 'haul' && sim.haul;
    $('haulWrap').style.opacity = inHaul ? '1' : '0.4';
    if (!inHaul) { $('tensionFill').style.width = '0%'; $('swellFill').style.width = '0%'; $('haulFill').style.width = '0%'; }
    if (inHaul) {
      $('tensionFill').style.width = clamp(sim.haul.tension / 1.2, 0, 1) * 100 + '%';
      $('tensionFill').className = sim.haul.tension > 0.85 ? 'hot' : '';
      $('tensionBar').setAttribute('aria-valuenow', String(Math.round(sim.haul.tension * 100)));
      $('swellFill').style.width = swellStrain(sim, sim.t) * 100 + '%';
      $('haulFill').style.width = sim.haul.p * 100 + '%';
      $('haulBar').setAttribute('aria-valuenow', String(Math.round(sim.haul.p * 100)));
    }
    $('fireBtn').textContent = inHaul ? 'Haul (hold)' : 'Fire';
    $('fireBtn').disabled = !inHaul && (sim.phase !== 'aim' || sim.reload > 0);
    $('msg').textContent = sim.msg || 'Match the roll, set elevation, aim and charge, then fire.';
  }

  function handleEvents() {
    for (var i = 0; i < sim.events.length; i++) {
      var e = sim.events[i];
      if (e.type === 'fire') { tone(90, 0.25, 'sawtooth', 0.09, 40); flashT = 0.35; say('Fired.'); }
      else if (e.type === 'miss') {
        tone(200, 0.3, 'triangle', 0.05, 120); say(e.why + ' ' + sim.shotsLeft + ' shots left.');
        var ls = sim.lastShot;
        if (ls) splash.push({ x: sx(ls.x), y: sy(0), r: 4, life: 1 });
      }
      else if (e.type === 'caught') { tone(660, 0.2, 'sine', 0.07); say('Line is fast. Haul with Space and ease off at swell peaks.'); }
      else if (e.type === 'parted') { tone(140, 0.4, 'sawtooth', 0.08, 60); say('The line parted. ' + sim.shotsLeft + ' shots left.'); }
      else if (e.type === 'rescued') { tone(523, 0.2, 'sine', 0.07); setTimeout(function () { tone(784, 0.3, 'sine', 0.07); }, 180); }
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
      if (sim.phase === 'aim' || sim.phase === 'flight') {
        if (sim.phase === 'aim') {
          if (held.up) sim.elev = clamp(sim.elev + 14 * dt, 8, 60);
          if (held.down) sim.elev = clamp(sim.elev - 14 * dt, 8, 60);
          if (held.left) sim.azim = clamp(sim.azim - 6 * dt, -14, 14);
          if (held.right) sim.azim = clamp(sim.azim + 6 * dt, -14, 14);
          if (held.chUp) sim.charge = clamp(sim.charge + 0.25 * dt, 0.5, 1);
          if (held.chDown) sim.charge = clamp(sim.charge - 0.25 * dt, 0.5, 1);
        }
      }
      acc += dt;
      var inp = { haul: !!held.space };
      while (acc >= 1 / 120) { step(sim, 1 / 120, inp); acc -= 1 / 120; if (sim.status !== 'play') break; }
      handleEvents();
      flashT = Math.max(0, flashT - dt * 3);
      splash.forEach(function (s) { s.r += 30 * dt; s.life -= dt * 1.3; });
      splash = splash.filter(function (s) { return s.life > 0; });
      if (sim.status !== 'play') finishCall();
    }
    render(ts);
    updateHud(false);
    requestAnimationFrame(frame);
  }

  function finishCall() {
    var won = sim.status === 'won';
    if (won) {
      var prev = save.best[levelIdx];
      if (!prev || sim.score > prev.score) save.best[levelIdx] = { score: sim.score, stars: sim.stars };
      persist();
    } else tone(150, 0.5, 'sawtooth', 0.07, 60);
    updateHud(true);
    $('resTitle').textContent = won ? 'Crew rescued' : 'Rescue failed';
    $('resBody').textContent = won
      ? sim.L.crew + ' survivor' + (sim.L.crew === 1 ? '' : 's') + ' brought ashore using ' + sim.shotsUsed + ' shot' + (sim.shotsUsed === 1 ? '' : 's') + '. Score ' + sim.score + '. Stars ' + sim.stars + ' of 3.'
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
        b.setAttribute('aria-label', 'Call ' + (i + 1) + ' ' + NAMES[i] + ', ' + (best ? best.stars + ' stars' : (i < open ? 'unlocked' : 'locked')));
        b.addEventListener('click', function () { startCall(i); });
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
  function startCall(i) {
    loadCall(i);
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
    $('helpModal').hidden = false; $('helpClose').focus();
  }
  function closeHelp() { $('helpModal').hidden = true; if (helpOpener && helpOpener.focus) helpOpener.focus(); }

  /* ------------------------------------------------------------- input */
  var KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', e: 'chUp', q: 'chDown' };
  function doFire() { if (sim && !paused && sim.status === 'play' && sim.phase === 'aim') fire(sim); handleEvents(); }

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (!$('helpModal').hidden) { if (k === 'Escape' || k === 'h') { closeHelp(); ev.preventDefault(); } return; }
    if (k === 'h' || k === '?') { openHelp(); ev.preventDefault(); return; }
    if (!$('menuOverlay').hidden) return;
    var onBody = ev.target === document.body || ev.target === canvas;
    if (k === 'p' || k === 'Escape') { setPaused(!paused); ev.preventDefault(); return; }
    if (k === 'r') { startCall(levelIdx); ev.preventDefault(); return; }
    if (k === 'm') { showMenu(); return; }
    if (!onBody) return;
    if (k === ' ') {
      ev.preventDefault();
      if (sim.phase === 'haul') held.space = true; else if (!ev.repeat) doFire();
      return;
    }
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
      if (actx) { try { actx.close(); } catch (err) { /* already closed */ } actx = null; }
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
  holdButton('elevUp', 'up'); holdButton('elevDown', 'down'); holdButton('aimL', 'left'); holdButton('aimR', 'right');
  holdButton('chUp', 'chUp'); holdButton('chDown', 'chDown');
  (function () {
    var b = $('fireBtn');
    b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); if (sim.phase === 'haul') { held.space = true; b.classList.add('down'); } else doFire(); });
    function off() { held.space = false; b.classList.remove('down'); }
    b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (sim.phase === 'haul') held.space = true; else if (!ev.repeat) doFire(); } });
    b.addEventListener('keyup', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') held.space = false; });
  })();
  $('pauseBtn').addEventListener('click', function () { setPaused(!paused); });
  $('resumeBtn').addEventListener('click', function () { setPaused(false); });
  $('soundBtn').addEventListener('click', function () {
    soundOn = !soundOn; $('soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false'); $('soundBtn').classList.toggle('off', !soundOn);
  });
  $('helpBtn').addEventListener('click', openHelp);
  $('menuHelp').addEventListener('click', openHelp);
  $('helpClose').addEventListener('click', closeHelp);
  $('helpModal').addEventListener('click', function (ev) { if (ev.target === $('helpModal')) closeHelp(); });
  $('restartBtn').addEventListener('click', function () { startCall(levelIdx); });
  $('menuBtn').addEventListener('click', showMenu);
  $('resRetry').addEventListener('click', function () { startCall(levelIdx); });
  $('resNext').addEventListener('click', function () { startCall(levelIdx + 1); });
  $('resMenu').addEventListener('click', showMenu);
  $('pauseMenu').addEventListener('click', showMenu);

  window.HarpoonLine = {
    get sim() { return sim; }, loadCall: loadCall, startCall: startCall,
    advance: function (sec, input) {
      var n = Math.round(sec * 120);
      for (var i = 0; i < n && sim.status === 'play'; i++) step(sim, 1 / 120, input || { haul: false });
      handleEvents();
      if (sim.status !== 'play') finishCall();
      updateHud(true);
    }
  };

  loadCall(0);
  showMenu();
  running = true;
  requestAnimationFrame(function (t) { lastTs = t; frame(t); });
})();
