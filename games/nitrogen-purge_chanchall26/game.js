/* Nitrogen Purge - ArcadeVerse
 * Inert a cryogenic tanker tank with nitrogen, then spray-cool it while watching the
 * wall thermal gradient and the boil-off pressure on the vapor return header.
 * The plant model below is pure and exposed as window.NitrogenPurge. */
(function () {
  'use strict';

  var T_AMB = 20, T_LNG = -162, O2_AIR = 21;
  var G_COND = 0.6, M_IN = 1, M_OUT = 2, KS = 22, BK = 2.4;
  var P_LO = 1.03, P_HI = 1.25, P_RELIEF = 1.35, P_VAC = 1.0;

  /* Shift table. k: purge speed at full flow (1/s), lim: O2 limit (%), b: N2 budget factor over the ideal volume,
   * dT: gradient limit across the wall (K), rate: skin cooling rate limit (K/s), cmax: compressor capacity,
   * target: hull temperature to reach (C), time: shift clock (s). */
  var SHIFTS = [
    { name: 'Day tanker, small',       k: 0.38, lim: 4.0, b: 1.7, dT: 34, rate: 7.0, cmax: 2.6, target: -100, time: 85 },
    { name: 'Coastal feeder',          k: 0.36, lim: 3.5, b: 1.6, dT: 32, rate: 6.6, cmax: 2.5, target: -105, time: 90 },
    { name: 'Regas barge',             k: 0.36, lim: 3.0, b: 1.55, dT: 30, rate: 6.2, cmax: 2.4, target: -108, time: 95 },
    { name: 'Mid-size carrier',        k: 0.34, lim: 2.5, b: 1.5, dT: 28, rate: 5.8, cmax: 2.3, target: -112, time: 100 },
    { name: 'Night loading',          k: 0.34, lim: 2.2, b: 1.45, dT: 26, rate: 5.4, cmax: 2.2, target: -116, time: 105 },
    { name: 'Q-flex carrier',          k: 0.31, lim: 2.0, b: 1.4, dT: 24, rate: 5.0, cmax: 2.1, target: -120, time: 115 },
    { name: 'Cold-snap berth',        k: 0.31, lim: 1.8, b: 1.38, dT: 22, rate: 4.7, cmax: 2.0, target: -124, time: 120 },
    { name: 'Q-max carrier',           k: 0.29, lim: 1.5, b: 1.35, dT: 20, rate: 4.4, cmax: 1.9, target: -128, time: 130 },
    { name: 'Membrane tank retrofit',  k: 0.29, lim: 1.3, b: 1.32, dT: 18, rate: 4.1, cmax: 1.8, target: -132, time: 140 },
    { name: 'Arctic transshipment',    k: 0.26, lim: 1.1, b: 1.3, dT: 16, rate: 3.8, cmax: 1.7, target: -136, time: 155 },
    { name: 'Spot cargo rush',         k: 0.26, lim: 1.0, b: 1.28, dT: 15, rate: 3.6, cmax: 1.6, target: -140, time: 165 },
    { name: 'Terminal master shift',   k: 0.24, lim: 0.8, b: 1.26, dT: 14, rate: 3.4, cmax: 1.5, target: -144, time: 180 }
  ];

  function newState(p) {
    return { phase: 'purge', t: 0, o2: O2_AIR, n2: 0, budget: p.b * Math.log(O2_AIR / p.lim), tin: T_AMB, tout: T_AMB, P: 1.1, Ph: 1.0,
      prevTin: T_AMB, rateNow: 0, stress: 0, dose: 0, flare: 0, vac: 0, outcome: null, reason: '', held: 0, peakStress: 0, tripNote: '' };
  }
  function purgeEff(u) { return u / (1 + 1.2 * u * u); }

  /* Advance the plant by dt seconds. c = {n2, spray, comp} each 0..1. Returns state (mutated). */
  function step(S, c, p, dt) {
    if (S.outcome) return S;
    S.t += dt;
    var n2 = c.n2, spray = c.spray, comp = c.comp;
    if (S.phase === 'purge') {
      if (S.n2 >= S.budget) n2 = 0;
      S.o2 *= Math.exp(-p.k * purgeEff(n2) * dt);
      S.n2 += n2 * p.k * dt;
      S.P = 1.1; spray = 0;
    } else if (S.phase === 'cool') {
      var drive = (S.tin - T_LNG) / (T_AMB - T_LNG);
      var cool = KS * spray * drive;
      var dtIn = -cool + G_COND * (S.tout - S.tin) / M_IN;
      var dtOut = -G_COND * (S.tout - S.tin) / M_OUT;
      S.tin += dtIn * dt; S.tout += dtOut * dt; S.rateNow = -dtIn;
      var boil = BK * spray * drive;
      var capHdr = Math.max(0, 1 - (S.Ph - 1) / 0.45);
      var flow = comp * p.cmax * capHdr;
      S.Ph += (0.03 * flow - 0.06 * (S.Ph - 1)) * dt;
      var dP = 0.05 * (boil - flow);
      if (S.P > P_RELIEF) { dP -= 0.25; S.flare += dt; }
      S.P += dP * dt; if (S.P < 0.9) S.P = 0.9;
      if (S.P < P_VAC) { S.vac += dt; S.o2 += 0.4 * dt; } else S.vac = Math.max(0, S.vac - dt * 0.5);
      var grad = S.tout - S.tin;
      S.stress = Math.max(grad / p.dT, Math.abs(S.rateNow) / p.rate);
      S.peakStress = Math.max(S.peakStress, S.stress);
      if (S.stress > 1) S.dose += dt; else S.dose = Math.max(0, S.dose - dt * 0.3);
      if (S.dose > 3) { S.outcome = 'fail'; S.reason = 'Thermal shock: the wall gradient or cooling rate stayed over the limit and the liner cracked.'; }
      else if (S.flare > 3) { S.outcome = 'fail'; S.reason = 'Relief valve lifted: tank pressure stayed above the relief setting and cargo vapor went to the flare.'; }
      else if (S.vac > 3) { S.outcome = 'fail'; S.reason = 'Vacuum: tank pressure fell below atmospheric and air was drawn in.'; }
      else if (S.Ph > 1.55) { S.outcome = 'fail'; S.reason = 'Vapor header over-pressure: the return compressor tripped.'; }
      else if (S.tout <= p.target && S.P >= P_LO && S.P <= P_HI) { S.held += dt; if (S.held >= 2) { S.outcome = 'pass'; } } else S.held = 0;
    }
    if (!S.outcome && S.t > p.time) { S.outcome = 'fail'; S.reason = S.phase === 'purge' ? 'The shift clock ran out while still purging.' : 'The shift clock ran out before the hull reached ' + p.target + ' C.'; }
    return S;
  }
  function startCool(S, p) {
    if (S.phase !== 'purge') return false;
    if (S.o2 > p.lim) { S.outcome = 'fail'; S.reason = 'Cold LNG sprayed into an atmosphere of ' + S.o2.toFixed(1) + '% oxygen (limit ' + p.lim + '%). That is a flammable mixture.'; return false; }
    S.phase = 'cool'; S.Ph = 1.0; return true;
  }

  window.NitrogenPurge = { SHIFTS: SHIFTS, newState: newState, step: step, startCool: startCool, purgeEff: purgeEff };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------ UI ----- */
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'nitrogen-purge-best-chanchall26';
  var PERMITS = 3, DT = 0.05;
  var g = { idx: 0, S: null, p: null, permits: PERMITS, score: 0, best: 0, over: false, speed: 2, paused: false, acc: 0, last: 0, hist: [], lastResult: null, tick: 0 };
  try { g.best = parseInt(window.localStorage.getItem(KEY), 10) || 0; } catch (e) { /* storage unavailable */ }
  var el = { n2: $('n2'), spray: $('spray'), comp: $('comp'), o2cv: $('o2cv'), tcv: $('tcv'), pcv: $('pcv'), result: $('result'), help: $('help'), verdict: $('verdict'), start: $('start-cool'), alarm: $('alarm') };
  var lastFocus = null;

  function sizeCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function ctrl() { return { n2: +el.n2.value / 100, spray: +el.spray.value / 100, comp: +el.comp.value / 100 }; }

  function plot(cv, series, opts) {
    var s = sizeCanvas(cv), ctx = s.ctx, w = s.w, h = s.h, padL = 34, padB = 16, padT = 8;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#071a24'; ctx.fillRect(0, 0, w, h);
    var tmax = Math.max(20, g.S.t), i;
    function X(t) { return padL + t / tmax * (w - padL - 6); }
    function Y(v) { return h - padB - (v - opts.min) / (opts.max - opts.min) * (h - padB - padT); }
    ctx.strokeStyle = 'rgba(160,220,255,.15)'; ctx.lineWidth = 1;
    for (i = 0; i <= 4; i++) { var yy = padT + (h - padT - padB) * i / 4; ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w, yy); ctx.stroke(); }
    (opts.bands || []).forEach(function (b) { ctx.fillStyle = b.c; ctx.fillRect(padL, Y(b.hi), w - padL, Y(b.lo) - Y(b.hi)); });
    (opts.lines || []).forEach(function (l) { ctx.strokeStyle = l.c; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(padL, Y(l.v)); ctx.lineTo(w, Y(l.v)); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = l.c; ctx.font = '11px sans-serif'; ctx.fillText(l.t, padL + 4, Y(l.v) - 3); });
    series.forEach(function (sr) {
      ctx.beginPath(); ctx.strokeStyle = sr.c; ctx.lineWidth = 2;
      g.hist.forEach(function (h0, k) { var x = X(h0.t), y = Y(h0[sr.k]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
    });
    ctx.fillStyle = '#a9c9dd'; ctx.font = '11px sans-serif';
    ctx.fillText(opts.max, 2, padT + 9); ctx.fillText(opts.min, 2, h - padB);
    ctx.fillText(opts.label, padL + 4, 10 + (opts.labelDy || 0));
    ctx.fillText('0 s', padL, h - 3); ctx.fillText(Math.round(tmax) + ' s', w - 34, h - 3);
  }

  function setVerdict(t, k) { el.verdict.textContent = t; el.verdict.className = 'verdict ' + (k || ''); }
  function bar(id, frac, warn) { var b = $(id); b.style.width = Math.max(0, Math.min(100, frac * 100)) + '%'; b.className = warn ? 'warn' : ''; }

  function render() {
    var S = g.S, p = g.p;
    $('hud-shift').textContent = (g.idx + 1) + '/' + SHIFTS.length; $('hud-clock').textContent = Math.max(0, Math.ceil(p.time - S.t)) + ' s';
    $('hud-n2').textContent = Math.max(0, S.budget - S.n2).toFixed(2); $('hud-permits').textContent = g.permits; $('hud-score').textContent = g.score; $('hud-best').textContent = g.best;
    $('o2-read').textContent = S.o2.toFixed(2) + ' %'; $('o2-read').className = S.o2 <= p.lim ? 'ok' : '';
    $('tin-read').textContent = S.tin.toFixed(0) + ' C'; $('tout-read').textContent = S.tout.toFixed(0) + ' C';
    $('grad-read').textContent = (S.tout - S.tin).toFixed(1) + ' K / ' + p.dT; $('rate-read').textContent = Math.abs(S.rateNow).toFixed(1) + ' K/s / ' + p.rate.toFixed(1);
    $('p-read').textContent = S.P.toFixed(3) + ' bar'; $('ph-read').textContent = S.Ph.toFixed(2) + ' bar';
    bar('n2-bar', 1 - S.n2 / S.budget, S.n2 / S.budget > 0.9);
    bar('stress-bar', S.stress, S.stress > 1);
    bar('p-bar', (S.P - 0.95) / 0.5, S.P > P_HI || S.P < P_LO);
    bar('ph-bar', (S.Ph - 1) / 0.6, S.Ph > 1.4);
    $('n2-out').textContent = el.n2.value + '%'; $('spray-out').textContent = el.spray.value + '%'; $('comp-out').textContent = el.comp.value + '%';
    $('phase').textContent = S.phase === 'purge' ? 'Phase: inerting. Bring O2 under ' + p.lim + ' % then start cool-down.' : 'Phase: cool-down. Hull to ' + p.target + ' C with pressure between ' + P_LO + ' and ' + P_HI + ' bar.';
    el.start.disabled = S.phase !== 'purge' || !!S.outcome; el.spray.disabled = S.phase !== 'cool'; el.comp.disabled = S.phase !== 'cool'; el.n2.disabled = S.phase !== 'purge' || S.n2 >= S.budget;
    var msgs = [];
    if (S.phase === 'cool') {
      if (S.stress > 1) msgs.push('THERMAL STRESS ALARM');
      if (S.P > P_RELIEF) msgs.push('RELIEF LIFTING');
      if (S.P < P_VAC) msgs.push('VACUUM');
      if (S.Ph > 1.4) msgs.push('HEADER HIGH');
    }
    if (S.n2 >= S.budget && S.phase === 'purge') msgs.push('N2 SUPPLY EXHAUSTED');
    el.alarm.textContent = msgs.join('  |  '); el.alarm.className = 'alarm' + (msgs.length ? ' on' : '');
    plot(el.o2cv, [{ k: 'o2', c: '#7ee0ff' }], { min: 0, max: 21, label: 'O2 % (dilution curve)', lines: [{ v: p.lim, c: '#ffcf5a', t: 'limit ' + p.lim + '%' }] });
    plot(el.tcv, [{ k: 'tin', c: '#7ee0ff' }, { k: 'tout', c: '#ff9d6b' }], { min: -170, max: 30, label: 'cyan skin, orange hull (C)', lines: [{ v: p.target, c: '#7ee08f', t: 'target ' + p.target }] });
    plot(el.pcv, [{ k: 'P', c: '#ffd25a' }, { k: 'Ph', c: '#c79bff' }], { min: 0.9, max: 1.6, label: 'yellow tank, violet header (bar)', bands: [{ lo: P_LO, hi: P_HI, c: 'rgba(126,224,143,.12)' }], lines: [{ v: P_RELIEF, c: '#ff7a6b', t: 'relief ' + P_RELIEF }] });
  }

  function loadShift() {
    g.p = SHIFTS[g.idx]; g.S = newState(g.p); g.hist = [{ t: 0, o2: g.S.o2, tin: g.S.tin, tout: g.S.tout, P: g.S.P, Ph: g.S.Ph }]; g.acc = 0; g.paused = false;
    el.n2.value = 40; el.spray.value = 0; el.comp.value = 50; g.last = 0;
    $('brief').textContent = 'Shift ' + (g.idx + 1) + ': ' + g.p.name + '. Purge to ' + g.p.lim + '% O2 without wasting nitrogen, then cool the hull to ' + g.p.target + ' C. Gradient limit ' + g.p.dT + ' K, skin rate limit ' + g.p.rate.toFixed(1) + ' K/s, shift clock ' + g.p.time + ' s.';
    setVerdict('Open the nitrogen purge. A gentler flow wastes less nitrogen but takes longer.', '');
    render();
  }
  function startCooldown() {
    if (g.S.outcome || g.S.phase !== 'purge') return;
    if (startCool(g.S, g.p)) { setVerdict('Cool-down started. Open the spray valve slowly and let the vapor compressor keep up.', 'ok'); el.spray.value = 10; }
    else finish();
  }
  function finish() {
    var S = g.S, p = g.p;
    if (S.outcome === 'pass') {
      var gain = 300 + Math.round((p.time - S.t) * 3) + Math.round(Math.max(0, S.budget - S.n2) * 60) + Math.round((1 - Math.min(1, S.peakStress)) * 200) + (g.idx + 1) * 20;
      g.score += gain; if (g.score > g.best) { g.best = g.score; try { window.localStorage.setItem(KEY, String(g.best)); } catch (e) { /* ignore */ } }
      g.lastResult = 'pass';
      if (g.idx === SHIFTS.length - 1) { g.over = true; showResult('Terminal master', 'All 12 shifts loaded safely. Final score ' + g.score + '.', 'Play again'); }
      else showResult('Tank ready for cargo', 'Hull at ' + S.tout.toFixed(0) + ' C in ' + Math.round(S.t) + ' s, peak stress ' + Math.round(S.peakStress * 100) + '% of limit. +' + gain + ' points.', 'Next shift');
    } else {
      g.permits--; g.lastResult = 'fail';
      if (g.permits <= 0) { g.over = true; showResult('Permit revoked', S.reason + ' Final score ' + g.score + '.', 'Start over'); }
      else showResult('Shift aborted', S.reason + ' You lose a permit and the shift restarts. ' + g.permits + ' left.', 'Restart shift');
    }
  }
  function showResult(t, tx, b) { $('res-title').textContent = t; $('res-text').textContent = tx; $('res-btn').textContent = b; lastFocus = document.activeElement; el.result.hidden = false; $('res-btn').focus(); render(); }
  $('res-btn').addEventListener('click', function () {
    el.result.hidden = true;
    if (g.over) { restart(); return; }
    if (g.lastResult === 'pass') g.idx++;
    loadShift(); el.n2.focus();
  });
  function restart() { g.idx = 0; g.permits = PERMITS; g.score = 0; g.over = false; el.result.hidden = true; loadShift(); }
  $('restart').addEventListener('click', restart);
  el.start.addEventListener('click', startCooldown);
  [1, 2, 4].forEach(function (s) { $('spd-' + s).addEventListener('click', function () { g.speed = s; [1, 2, 4].forEach(function (q) { $('spd-' + q).classList.toggle('on', q === s); $('spd-' + q).setAttribute('aria-pressed', String(q === s)); }); }); });
  $('pause').addEventListener('click', function () { g.paused = !g.paused; $('pause').textContent = g.paused ? 'Resume' : 'Pause'; });

  function openHelp() { lastFocus = document.activeElement; el.help.hidden = false; g.paused = true; $('help-close').focus(); }
  function closeHelp() { el.help.hidden = true; g.paused = $('pause').textContent === 'Resume'; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp);
  el.help.addEventListener('click', function (e) { if (e.target === el.help) closeHelp(); });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') { if (!el.help.hidden) closeHelp(); return; }
    if (!el.help.hidden || !el.result.hidden) return;
    var map = { q: ['n2', 5], a: ['n2', -5], w: ['spray', 5], s: ['spray', -5], e: ['comp', 5], d: ['comp', -5] };
    var k = e.key.toLowerCase();
    if (tag !== 'INPUT' && map[k]) { var m = map[k]; if (!el[m[0]].disabled) el[m[0]].value = Math.max(0, Math.min(100, +el[m[0]].value + m[1])); e.preventDefault(); return; }
    if (k === 'h') { openHelp(); return; }
    if (k === 'c' && tag !== 'BUTTON') { startCooldown(); return; }
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') { e.preventDefault(); $('pause').click(); }
  });

  var HIST_EVERY = 0.5, histT = 0;
  function frame(ts) {
    if (!g.last) g.last = ts;
    var real = Math.min(0.1, (ts - g.last) / 1000); g.last = ts;
    if (!g.paused && el.result.hidden && el.help.hidden && !g.S.outcome) {
      g.acc += real * g.speed;
      while (g.acc >= DT && !g.S.outcome) {
        step(g.S, ctrl(), g.p, DT); g.acc -= DT; histT += DT;
        if (histT >= HIST_EVERY) { histT = 0; g.hist.push({ t: g.S.t, o2: g.S.o2, tin: g.S.tin, tout: g.S.tout, P: g.S.P, Ph: g.S.Ph }); }
      }
      if (g.S.outcome) finish();
    }
    g.tick++;
    if (g.tick % 2 === 0 || g.S.outcome) render();
    window.requestAnimationFrame(frame);
  }
  window.NitrogenPurge.game = g;
  loadShift();
  window.requestAnimationFrame(frame);
})();
