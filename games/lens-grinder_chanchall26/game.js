/* Lens Grinder - ArcadeVerse
 * Parabolize a telescope mirror with pitch-lap strokes and read the Foucault
 * knife-edge shadowgram. The glass removal (Preston) model, Foucault intercepts
 * and zonal Strehl metric are pure functions exposed as window.LensGrinder. */
(function () {
  'use strict';

  var N = 40;                 // radial zones
  var LAMBDA = 550;           // nm
  var THETA = 40, STROKE_STEPS = 13;
  var HULL = 3;
  var ZONES = [[0, 0.3], [0.3, 0.5], [0.5, 0.65], [0.65, 0.8], [0.8, 0.92], [0.92, 1]];

  /* Commission table: aperture (mm), focal ratio, target Strehl, minutes, ripple (fraction of sag) */
  var COMMISSIONS = [
    { name: 'Backyard 6 inch',        D: 150, f: 6.0, strehl: 0.80, minutes: 16, ripple: 0.00 },
    { name: 'School observatory',     D: 200, f: 6.0, strehl: 0.80, minutes: 16, ripple: 0.00 },
    { name: 'Comet seeker',           D: 200, f: 5.0, strehl: 0.80, minutes: 15, ripple: 0.01 },
    { name: 'Club 10 inch',           D: 250, f: 5.5, strehl: 0.81, minutes: 15, ripple: 0.01 },
    { name: 'Dobsonian primary',      D: 300, f: 5.5, strehl: 0.82, minutes: 14, ripple: 0.01 },
    { name: 'Fast f/5 newtonian',     D: 250, f: 5.0, strehl: 0.82, minutes: 14, ripple: 0.015 },
    { name: 'Planetary specialist',   D: 200, f: 7.0, strehl: 0.86, minutes: 14, ripple: 0.02 },
    { name: 'Deep sky 14 inch',       D: 350, f: 5.5, strehl: 0.83, minutes: 14, ripple: 0.02 },
    { name: 'University 16 inch',     D: 400, f: 5.5, strehl: 0.84, minutes: 14, ripple: 0.02 },
    { name: 'Observatory fast',       D: 300, f: 5.0, strehl: 0.84, minutes: 14, ripple: 0.025 },
    { name: 'Survey mirror',          D: 330, f: 5.0, strehl: 0.85, minutes: 14, ripple: 0.025 },
    { name: 'Master optician',        D: 350, f: 5.0, strehl: 0.86, minutes: 14, ripple: 0.03 }
  ];

  function rho(i) { return (i + 0.5) / N; }
  /* Sag difference sphere minus paraboloid at the rim, in nm. */
  function sagDelta(c) { return c.D * 1e6 / (1024 * Math.pow(c.f, 3)); }
  function initialError(c) {
    var d = sagDelta(c), e = [], i, r;
    for (i = 0; i < N; i++) {
      r = rho(i);
      e.push(d * (1 - Math.pow(r, 4)) + d * c.ripple * 0.5 * Math.sin(r * 17 + c.D * 0.01) + d * c.ripple * 0.8 * Math.exp(-Math.pow((r - 0.88) / 0.07, 2)));
    }
    return e;
  }

  /* Overlap area of the unit mirror disc and a tool disc of radius t whose centre is c away. */
  function overlap(t, c) {
    var d = Math.abs(c);
    if (d >= 1 + t) return 1e-6;
    if (d <= Math.abs(1 - t)) return Math.PI * Math.min(1, t) * Math.min(1, t);
    var a = Math.acos((d * d + 1 - t * t) / (2 * d));
    var b = Math.acos((d * d + t * t - 1) / (2 * d * t));
    return a + t * t * b - 0.5 * Math.sqrt(Math.max(0, (-d + 1 + t) * (d + 1 - t) * (d - 1 + t) * (d + 1 + t)));
  }
  /* Preston removal profile for one minute: pressure ~ 1/contact area, speed rises with radius.
   * stroke S (0..0.5 of the diameter) and tool diameter fraction f. Returns weights per zone, mean 1. */
  var kcache = {};
  function kernel(S, f) {
    var key = S.toFixed(3) + '|' + f.toFixed(3);
    if (kcache[key]) return kcache[key];
    var tool = f, amp = S * 2, out = [], k, j, i, sum = 0, wsum = 0;
    var cs = [], ps = [];
    for (k = 0; k < STROKE_STEPS; k++) {
      var c = STROKE_STEPS === 1 ? 0 : (-1 + 2 * k / (STROKE_STEPS - 1)) * amp;
      cs.push(c); ps.push(1 / overlap(tool, c));
    }
    for (i = 0; i < N; i++) {
      var r = rho(i), acc = 0;
      for (k = 0; k < STROKE_STEPS; k++) {
        var hit = 0;
        for (j = 0; j < THETA; j++) {
          var th = (j + 0.5) / THETA * Math.PI * 2;
          var dx = r * Math.cos(th) - cs[k], dy = r * Math.sin(th);
          if (dx * dx + dy * dy <= tool * tool) hit++;
        }
        acc += hit / THETA * ps[k];
      }
      out.push(acc / STROKE_STEPS * (0.6 + 0.4 * r));
    }
    for (i = 0; i < N; i++) { sum += out[i] * rho(i); wsum += rho(i); }
    var mean = sum / wsum || 1;
    for (i = 0; i < N; i++) out[i] /= mean;
    kcache[key] = out;
    return out;
  }
  /* Apply minutes of grinding. Removal per minute averages RATE of the rim sag difference. */
  var RATE = 0.06;
  function grind(e, c, S, f, minutes) {
    var k = kernel(S, f), d = sagDelta(c), out = e.slice();
    for (var i = 0; i < N; i++) out[i] -= RATE * d * minutes * k[i];
    return out;
  }
  /* Wavefront residual (nm) after removing piston and defocus, area weighted. */
  function residual(e) {
    var s0 = 0, s2 = 0, s4 = 0, y0 = 0, y2 = 0, i, w, r;
    for (i = 0; i < N; i++) {
      r = rho(i); w = r; var q = r * r, y = 2 * e[i];
      s0 += w; s2 += w * q; s4 += w * q * q; y0 += w * y; y2 += w * q * y;
    }
    var det = s0 * s4 - s2 * s2 || 1, a = (y0 * s4 - y2 * s2) / det, b = (s0 * y2 - s2 * y0) / det, res = [];
    for (i = 0; i < N; i++) res.push(2 * e[i] - a - b * rho(i) * rho(i));
    return res;
  }
  function rms(res) {
    var s = 0, ws = 0;
    for (var i = 0; i < N; i++) { s += rho(i) * res[i] * res[i]; ws += rho(i); }
    return Math.sqrt(s / ws);
  }
  function strehlOf(e) { var s = rms(residual(e)); var p = 2 * Math.PI * s / LAMBDA; return Math.exp(-p * p); }
  function zoneErrors(e) {
    var res = residual(e);
    return ZONES.map(function (z) {
      var s = 0, n = 0;
      for (var i = 0; i < N; i++) if (rho(i) >= z[0] && rho(i) < z[1]) { s += res[i]; n++; }
      return n ? s / n : 0;
    });
  }
  /* Longitudinal intercept (in units of a^2/R, the paraboloid rim aberration) of each zone. */
  function intercepts(e, c) {
    var a = c.D / 2, R = 2 * c.f * c.D, i, out = [], L0 = a * a / R;
    for (i = 0; i < N; i++) {
      var r = rho(i), lo = Math.max(0, i - 1), hi = Math.min(N - 1, i + 1);
      var de = (e[hi] - e[lo]) * 1e-6 / ((rho(hi) - rho(lo)) * a);   // nm -> mm per mm
      var y = r * a;
      var dL = -a * a * r * r / R - 2 * R * R * de / y;
      out.push(dL / L0);
    }
    return out;
  }
  function paraboloidIntercepts() { var o = []; for (var i = 0; i < N; i++) o.push(-rho(i) * rho(i)); return o; }
  function shade(lz, k, x, r) {
    var idx = Math.min(N - 1, Math.max(0, r * N - 0.5)), i0 = Math.floor(idx), i1 = Math.min(N - 1, i0 + 1), t = idx - i0;
    var L = lz[i0] * (1 - t) + lz[i1] * t;
    return Math.min(1, Math.max(0, 0.5 + 1.1 * (k - L) * x));
  }
  window.LensGrinder = { COMMISSIONS: COMMISSIONS, initialError: initialError, grind: grind, kernel: kernel, strehlOf: strehlOf, zoneErrors: zoneErrors, intercepts: intercepts, sagDelta: sagDelta, residual: residual };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------ UI ----- */
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'lens-grinder-best-chanchall26';
  var st = { idx: 0, e: null, left: 0, hull: HULL, score: 0, best: 0, over: false, last: null, ops: 0 };
  try { st.best = parseInt(window.localStorage.getItem(KEY), 10) || 0; } catch (err) { /* storage unavailable */ }
  var el = { foucault: $('foucault'), profile: $('profile'), zones: $('zones'), knife: $('knife'), stroke: $('stroke'), lap: $('lap'), mins: $('mins'),
    result: $('result'), help: $('help'), verdict: $('verdict'), grind: $('grind'), submit: $('submit') };
  var lastFocus = null;

  function com() { return COMMISSIONS[st.idx]; }
  function sizeCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function drawDisc(ctx, cx, cy, R, lz, k) {
    var size = Math.max(2, Math.floor(R * 2)), img = ctx.createImageData(size, size), d = img.data, x, y, p = 0;
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
      var nx = (x + 0.5) / size * 2 - 1, ny = (y + 0.5) / size * 2 - 1, r = Math.hypot(nx, ny);
      if (r > 1) { d[p + 3] = 0; p += 4; continue; }
      var s = shade(lz, k, nx, r), edge = r > 0.985 ? 0.75 : 1, v = (35 + 205 * s) * edge;
      d[p] = v * 1.0; d[p + 1] = v * 0.86; d[p + 2] = v * 0.62; d[p + 3] = 255; p += 4;
    }
    var tmp = document.createElement('canvas'); tmp.width = size; tmp.height = size; tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, cx - R, cy - R, R * 2, R * 2);
    ctx.strokeStyle = '#b97b32'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  }
  function drawFoucault() {
    var s = sizeCanvas(el.foucault), ctx = s.ctx, c = com(), k = +el.knife.value;
    ctx.clearRect(0, 0, s.w, s.h); ctx.fillStyle = '#0a0b14'; ctx.fillRect(0, 0, s.w, s.h);
    var R = Math.min(s.w / 4 - 8, s.h / 2 - 22);
    drawDisc(ctx, s.w / 4, s.h / 2 - 6, R, intercepts(st.e, c), k);
    drawDisc(ctx, s.w * 3 / 4, s.h / 2 - 6, R, paraboloidIntercepts(), k);
    ctx.fillStyle = '#e8d3b0'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Your mirror', s.w / 4, s.h - 6); ctx.fillText('True paraboloid', s.w * 3 / 4, s.h - 6); ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(242,180,90,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.w / 2, 8); ctx.lineTo(s.w / 2, s.h - 20); ctx.stroke();
  }
  function drawProfile() {
    var s = sizeCanvas(el.profile), ctx = s.ctx, c = com(), w = s.w, h = s.h, padL = 34, padB = 20, padT = 10, i;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#0a0b14'; ctx.fillRect(0, 0, w, h);
    var res = residual(st.e), kern = kernel(+el.stroke.value / 100, +el.lap.value / 100);
    var peak = 1; for (i = 0; i < N; i++) peak = Math.max(peak, Math.abs(res[i]));
    var sc = Math.max(40, peak * 1.1);
    function X(r) { return padL + r * (w - padL - 6); }
    function Yv(v) { return padT + (h - padT - padB) * (0.5 - v / (2 * sc)); }
    ctx.strokeStyle = 'rgba(232,211,176,.2)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, Yv(0)); ctx.lineTo(w, Yv(0)); ctx.stroke();
    ctx.beginPath(); for (i = 0; i < N; i++) { var y1 = Yv(res[i]); if (i) ctx.lineTo(X(rho(i)), y1); else ctx.moveTo(X(rho(i)), y1); }
    ctx.strokeStyle = '#f2b45a'; ctx.lineWidth = 2.5; ctx.stroke();
    var km = 0; for (i = 0; i < N; i++) km = Math.max(km, kern[i]);
    ctx.beginPath(); for (i = 0; i < N; i++) { var y2 = h - padB - kern[i] / (km || 1) * (h - padT - padB) * 0.4; if (i) ctx.lineTo(X(rho(i)), y2); else ctx.moveTo(X(rho(i)), y2); }
    ctx.strokeStyle = '#6fc3ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8d3b0'; ctx.font = '11px sans-serif';
    ctx.fillText('amber: wavefront figure error vs radius (nm)', padL + 4, padT + 10);
    ctx.fillStyle = '#6fc3ff'; ctx.fillText('blue: Preston removal profile of the current stroke', padL + 4, padT + 24);
    ctx.fillStyle = '#e8d3b0'; ctx.fillText('centre', padL, h - 5); ctx.fillText('rim', w - 24, h - 5);
    ctx.fillText('+' + Math.round(sc), 2, padT + 10); ctx.fillText('-' + Math.round(sc), 2, h - padB - 2);
  }
  function drawZones() {
    var s = sizeCanvas(el.zones), ctx = s.ctx, w = s.w, h = s.h, z = zoneErrors(st.e), i;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#0a0b14'; ctx.fillRect(0, 0, w, h);
    var bw = (w - 20) / ZONES.length, lim = 120;
    ctx.strokeStyle = 'rgba(232,211,176,.25)'; ctx.beginPath(); ctx.moveTo(10, h / 2); ctx.lineTo(w - 10, h / 2); ctx.stroke();
    var okBand = 41; // nm of wavefront that still gives about Strehl 0.8
    ctx.fillStyle = 'rgba(120,220,140,.12)'; ctx.fillRect(10, h / 2 - okBand / lim * (h / 2 - 16), w - 20, okBand * 2 / lim * (h / 2 - 16));
    for (i = 0; i < z.length; i++) {
      var v = Math.max(-lim, Math.min(lim, z[i])), bh = v / lim * (h / 2 - 16), good = Math.abs(z[i]) <= okBand;
      ctx.fillStyle = good ? '#7ee08f' : (z[i] > 0 ? '#f2b45a' : '#6fc3ff');
      ctx.fillRect(10 + i * bw + 6, bh >= 0 ? h / 2 - bh : h / 2, bw - 12, Math.abs(bh) || 1);
      ctx.fillStyle = '#e8d3b0'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Z' + (i + 1), 10 + i * bw + bw / 2, h - 3); ctx.textAlign = 'left';
    }
    ctx.fillStyle = '#e8d3b0'; ctx.font = '11px sans-serif'; ctx.fillText('zonal wavefront error (nm), green band = within tolerance', 12, 12);
  }

  function setVerdict(t, k) { el.verdict.textContent = t; el.verdict.className = 'verdict ' + (k || ''); }
  function updateHud() {
    schedule();
    var c = com(), s = strehlOf(st.e);
    $('hud-com').textContent = (st.idx + 1) + '/' + COMMISSIONS.length; $('hud-min').textContent = st.left;
    $('hud-hull').textContent = st.hull; $('hud-score').textContent = st.score; $('hud-best').textContent = st.best;
    $('strehl').textContent = s.toFixed(3); $('strehl').className = 'big ' + (s >= c.strehl ? 'ok' : '');
    $('target').textContent = 'target ' + c.strehl.toFixed(2);
    $('strehl-bar').style.width = Math.min(100, s * 100) + '%'; $('strehl-tgt').style.left = c.strehl * 100 + '%';
  }
  function loadCommission() {
    var c = com();
    st.e = initialError(c); st.left = c.minutes; st.ops = 0; st.last = null;
    $('brief').textContent = 'Commission ' + (st.idx + 1) + ': ' + c.name + '. ' + c.D + ' mm mirror at f/' + c.f + ' needs a Strehl ratio of ' + c.strehl.toFixed(2) + ' or better. Rim sag difference sphere to paraboloid: ' + Math.round(sagDelta(c)) + ' nm. Grinding budget ' + c.minutes + ' minutes.';
    updateHud(); setVerdict('Start with short centre strokes and a small lap to deepen the middle, then check the shadowgram.', '');
  }
  function readouts() {
    $('stroke-out').textContent = el.stroke.value + '% of diameter'; $('lap-out').textContent = el.lap.value + '% of diameter';
    $('mins-out').textContent = el.mins.value + ' min'; $('knife-out').textContent = (+el.knife.value).toFixed(2);
  }

  function doGrind() {
    if (st.over || !el.result.hidden || !el.help.hidden) return;
    var m = Math.min(+el.mins.value, st.left);
    if (m <= 0) { setVerdict('No grinding minutes left. Submit the mirror for testing.', 'warn'); return; }
    var before = strehlOf(st.e);
    st.e = grind(st.e, com(), +el.stroke.value / 100, +el.lap.value / 100, m); st.left -= m; st.ops++;
    var after = strehlOf(st.e), z = zoneErrors(st.e);
    var over = z.some(function (v) { return v < -41; });
    setVerdict('Ground ' + m + ' min. Strehl ' + before.toFixed(3) + ' to ' + after.toFixed(3) + '.' + (over ? ' Some zones are over-corrected (blue bars): glass cannot be put back, so balance with other strokes.' : ''), after > before ? 'ok' : 'warn');
    updateHud();
    if (st.left <= 0 && after < com().strehl) failCommission('Budget spent. The mirror missed the target Strehl.');
  }
  function failCommission(msg) {
    st.hull--; $('hud-hull').textContent = st.hull;
    if (st.hull <= 0) { st.over = true; if (st.score > st.best) saveBest(); showResult('Workshop closed', msg + ' Final score ' + st.score + '.', 'Start over'); }
    else showResult('Mirror rejected', msg + ' You lose one reputation point and start a new blank. ' + st.hull + ' left.', 'New blank');
  }
  function submitMirror() {
    if (st.over || !el.result.hidden || !el.help.hidden) return;
    var c = com(), s = strehlOf(st.e);
    if (s >= c.strehl) {
      var gain = 300 + st.left * 15 + Math.round((s - c.strehl) * 1000) + (st.idx + 1) * 25;
      st.score += gain; if (st.score > st.best) saveBest(); updateHud(); st.last = 'pass';
      if (st.idx === COMMISSIONS.length - 1) { st.over = true; showResult('Master optician', 'All 12 commissions delivered. Final score ' + st.score + '.', 'Play again'); }
      else showResult('Mirror accepted', 'Strehl ' + s.toFixed(3) + ' against ' + c.strehl.toFixed(2) + '. +' + gain + ' points.', 'Next commission');
    } else { st.last = 'fail'; failCommission('Strehl ' + s.toFixed(3) + ' is below the ' + c.strehl.toFixed(2) + ' target.'); }
  }
  function saveBest() { st.best = st.score; try { window.localStorage.setItem(KEY, String(st.best)); } catch (err) { /* ignore */ } }
  function showResult(t, tx, b) { $('res-title').textContent = t; $('res-text').textContent = tx; $('res-btn').textContent = b; lastFocus = document.activeElement; el.result.hidden = false; $('res-btn').focus(); }
  $('res-btn').addEventListener('click', function () {
    el.result.hidden = true;
    if (st.over) { restart(); return; }
    if (st.last === 'pass') st.idx++;
    loadCommission(); el.grind.focus();
  });
  function restart() { st.idx = 0; st.hull = HULL; st.score = 0; st.over = false; el.result.hidden = true; loadCommission(); }
  $('restart').addEventListener('click', restart);
  el.grind.addEventListener('click', doGrind);
  el.submit.addEventListener('click', submitMirror);

  function openHelp() { lastFocus = document.activeElement; el.help.hidden = false; $('help-close').focus(); }
  function closeHelp() { el.help.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp);
  el.help.addEventListener('click', function (e) { if (e.target === el.help) closeHelp(); });
  ['knife', 'stroke', 'lap', 'mins'].forEach(function (id) { el[id].addEventListener('input', function () { readouts(); schedule(); }); });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') { if (!el.help.hidden) closeHelp(); return; }
    if (!el.help.hidden || !el.result.hidden) return;
    if (e.key === 'h' || e.key === 'H') { openHelp(); return; }
    if ((e.key === 'g' || e.key === 'G') && tag !== 'INPUT') { doGrind(); return; }
    if ((e.key === 's' || e.key === 'S') && tag !== 'INPUT') { submitMirror(); return; }
    if (e.key === 'Enter' && tag !== 'BUTTON') doGrind();
  });
  // drag across the shadowgram to move the knife edge
  var dragK = false;
  function knifeFromPointer(ev) {
    var r = el.foucault.getBoundingClientRect(), t = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    el.knife.value = (0.4 - t * 1.8).toFixed(2); readouts(); schedule();
  }
  el.foucault.addEventListener('pointerdown', function (e) { dragK = true; el.foucault.setPointerCapture(e.pointerId); knifeFromPointer(e); });
  el.foucault.addEventListener('pointermove', function (e) { if (dragK) knifeFromPointer(e); });
  el.foucault.addEventListener('pointerup', function () { dragK = false; });
  el.foucault.addEventListener('pointercancel', function () { dragK = false; });

  function render() { drawFoucault(); drawProfile(); drawZones(); }
  var pending = 0;
  function schedule() { if (!pending) pending = window.requestAnimationFrame(function () { pending = 0; render(); }); }
  window.addEventListener('resize', schedule);

  loadCommission(); readouts(); render();
})();
