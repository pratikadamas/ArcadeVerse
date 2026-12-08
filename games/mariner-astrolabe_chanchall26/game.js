/* Mariner Astrolabe - ArcadeVerse
 * Cross-staff noon sights: slide the transom so its tips meet the horizon and the
 * sun's lower limb, time the shutter against the ship's pitch, reduce the sight
 * with a declination table and steer to a port's latitude.
 * Pure maths is exposed as window.MarinerAstrolabe. */
(function () {
  'use strict';

  var T = 60;                       // transom length, cm
  var SD = 0.27;                    // sun semi-diameter, degrees
  var D_MIN = 30, D_MAX = 170;      // staff travel, cm
  var SHIPS = 3, RETAKES = 3, STEER_MAX = 2;
  var MONTHS = [['Jan', 31], ['Feb', 28], ['Mar', 31], ['Apr', 30], ['May', 31], ['Jun', 30], ['Jul', 31], ['Aug', 31], ['Sep', 30], ['Oct', 31], ['Nov', 30], ['Dec', 31]];
  var RAD = Math.PI / 180;

  /* Voyage table. N = day of year of the first noon, lat0 and port in degrees (north positive),
   * A pitch amplitude (deg), Tw wave period (s), drift = trade-wind set per day (deg). */
  var VOYAGES = [
    { name: 'Lisbon to Madeira',       N: 100, lat0: 39.0, port: 32.7, A: 0.25, Tw: 5.0, drift: 0.20, days: 7, tol: 0.50 },
    { name: 'Madeira to Canaries',     N: 112, lat0: 32.7, port: 28.1, A: 0.28, Tw: 5.0, drift: 0.22, days: 6, tol: 0.45 },
    { name: 'Canaries to Cape Verde',  N: 125, lat0: 28.1, port: 14.9, A: 0.30, Tw: 4.8, drift: 0.25, days: 8, tol: 0.42 },
    { name: 'Guinea coast run',        N: 140, lat0: 14.9, port: 6.3,  A: 0.35, Tw: 4.6, drift: 0.28, days: 7, tol: 0.40 },
    { name: 'Crossing the Line',       N: 172, lat0: 6.3,  port: -3.2, A: 0.40, Tw: 4.5, drift: 0.30, days: 7, tol: 0.38 },
    { name: 'Brazil approach',         N: 20,  lat0: -3.2, port: -12.9, A: 0.45, Tw: 4.3, drift: 0.32, days: 7, tol: 0.35 },
    { name: 'Southern trades',         N: 45,  lat0: -12.9, port: -22.9, A: 0.50, Tw: 4.2, drift: 0.34, days: 8, tol: 0.33 },
    { name: 'Roaring forties edge',    N: 300, lat0: -22.9, port: -33.9, A: 0.55, Tw: 4.0, drift: 0.36, days: 8, tol: 0.30 },
    { name: 'Cape rounding',           N: 335, lat0: -33.9, port: -26.2, A: 0.60, Tw: 3.9, drift: 0.38, days: 6, tol: 0.28 },
    { name: 'Spice islands passage',   N: 70,  lat0: -26.2, port: -8.5,  A: 0.65, Tw: 3.8, drift: 0.40, days: 10, tol: 0.26 },
    { name: 'Pacific crossing',        N: 250, lat0: -8.5,  port: 13.0,  A: 0.70, Tw: 3.6, drift: 0.42, days: 12, tol: 0.24 },
    { name: 'Manila galleon landfall', N: 190, lat0: 13.0,  port: 28.5,  A: 0.80, Tw: 3.4, drift: 0.45, days: 10, tol: 0.22 }
  ];

  function altFromD(d) { return 2 * Math.atan(T / (2 * d)) / RAD; }
  function dFromAlt(a) { return T / (2 * Math.tan(a * RAD / 2)); }
  function decl(N) { return 23.44 * Math.sin(2 * Math.PI * (284 + N) / 365); }
  function dateLabel(N) {
    var n = ((N - 1) % 365 + 365) % 365 + 1, i = 0;
    while (n > MONTHS[i][1]) { n -= MONTHS[i][1]; i++; }
    return n + ' ' + MONTHS[i][0];
  }
  function sunAltitude(lat, dec) { return 90 - Math.abs(lat - dec); }
  function sunBearsSouth(lat, dec) { return lat > dec; }
  /* formula 0: sun south of ship, lat = dec + zenith distance. formula 1: sun north, lat = dec - zenith distance. */
  function latFromSight(H, dec, formula) { var z = 90 - H; return formula === 0 ? dec + z : dec - z; }
  function fmtLat(l) { return Math.abs(l).toFixed(2) + (l >= 0 ? ' N' : ' S'); }
  function driftOf(v, vi, day, attempt) { return v.drift * Math.sin(day * 2.3 + vi * 1.7 + attempt * 0.9); }
  /* Reading error of a shutter press: staff reading minus true limb altitude. */
  function sightError(alphaVane, alphaLimb) { return alphaVane - alphaLimb; }

  window.MarinerAstrolabe = { VOYAGES: VOYAGES, altFromD: altFromD, dFromAlt: dFromAlt, decl: decl, sunAltitude: sunAltitude, latFromSight: latFromSight, sunBearsSouth: sunBearsSouth, dateLabel: dateLabel, driftOf: driftOf, sightError: sightError, T: T, SD: SD };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------ UI ----- */
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'mariner-astrolabe-best-chanchall26';
  var st = { vi: 0, day: 1, lat: 0, dr: 0, fix: null, retakes: RETAKES, ships: SHIPS, score: 0, best: 0, over: false,
    phase: 'sight', H: null, err: 0, row: null, formula: null, attempt: 0, sightErrs: [], last: null };
  try { st.best = parseInt(window.localStorage.getItem(KEY), 10) || 0; } catch (e) { /* storage unavailable */ }
  var el = { staff: $('staff'), view: $('view'), coarse: $('coarse'), fine: $('fine'), shutter: $('shutter'), retake: $('retake'), table: $('table'),
    f0: $('f0'), f1: $('f1'), reduce: $('reduce'), steer: $('steer'), sail: $('sail'), run: $('run'), log: $('log'), result: $('result'), help: $('help'), verdict: $('verdict') };
  var lastFocus = null, t0 = performance.now(), clock = 0;

  function voy() { return VOYAGES[st.vi]; }
  function dec() { return decl(voy().N + st.day - 1); }
  function vaneD() { return +el.coarse.value + +el.fine.value; }
  function alpha() { return altFromD(vaneD()); }
  function limb() { return sunAltitude(st.lat, dec()) - SD; }
  function wave() { var v = voy(), k = reduced ? 0.5 : 1; return v.A * k * Math.sin(2 * Math.PI * clock / (v.Tw * (reduced ? 2 : 1))); }
  function offset() { return alpha() - limb() + wave(); }

  function sizeCanvas(cv) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function drawStaff() {
    var s = sizeCanvas(el.staff), ctx = s.ctx, w = s.w, h = s.h, padL = 40, padR = 14, cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1b2a3c'; ctx.fillRect(0, 0, w, h);
    function X(d) { return padL + (d - D_MIN) / (D_MAX - D_MIN) * (w - padL - padR); }
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(padL - 20, cy - 5, w - padL - padR + 20, 10);
    ctx.fillStyle = '#e8d6b0'; ctx.font = '10px sans-serif';
    [20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90].forEach(function (a) {
      var x = X(dFromAlt(a)); if (x < padL - 2 || x > w - padR) return;
      ctx.fillRect(x - 0.5, cy - 11, 1, 6); ctx.fillText(a, x - 6, cy - 14);
    });
    ctx.fillStyle = '#e8d6b0'; ctx.fillText('altitude scale (degrees)', padL, 12);
    var x = X(vaneD()), half = Math.min(T / 2 * 0.75, h / 2 - 8);
    ctx.fillStyle = '#c9965a'; ctx.fillRect(x - 3, cy - half, 6, half * 2);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(x, cy - half, 4, 0, 7); ctx.arc(x, cy + half, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,.55)'; ctx.setLineDash([4, 4]); ctx.beginPath();
    ctx.moveTo(8, cy); ctx.lineTo(x, cy - half); ctx.moveTo(8, cy); ctx.lineTo(x, cy + half); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(8, cy, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8d6b0'; ctx.fillText('eye', 2, cy + 20);
  }

  function drawView() {
    var s = sizeCanvas(el.view), ctx = s.ctx, w = s.w, h = s.h, sc = h / 2 / 1.5 * 0.9;     // px per degree
    ctx.clearRect(0, 0, w, h);
    var half = w / 2;
    // top window: upper tip against the sun's lower limb
    var skyG = ctx.createLinearGradient(0, 0, 0, h); skyG.addColorStop(0, '#2d5d8c'); skyG.addColorStop(1, '#7fb1d6');
    ctx.fillStyle = skyG; ctx.fillRect(0, 0, half - 3, h);
    var o = offset(), cyL = h * 0.62;
    ctx.fillStyle = '#ffe58a'; ctx.beginPath(); ctx.arc((half - 3) / 2, cyL - 52, 52, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff6c9'; ctx.lineWidth = 2; ctx.stroke();
    var ty = cyL - o * sc;
    if (ty < 44 || ty > h - 6) {
      var up = ty < 44; ctx.fillStyle = '#10243a'; ctx.font = 'bold 13px sans-serif';
      ctx.fillText((up ? 'Tip is ' + o.toFixed(1) + ' deg ABOVE the sun: slide the transom out' : 'Tip is ' + (-o).toFixed(1) + ' deg BELOW the sun: slide the transom in'), 8, h - 12);
      ty = up ? 44 : h - 6;
    }
    ctx.strokeStyle = Math.abs(o) < 0.06 ? '#7ee08f' : '#1b1b1b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, ty); ctx.lineTo(half - 13, ty); ctx.stroke();
    ctx.fillStyle = '#10243a'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('Upper vane tip vs sun limb', 8, 16);
    ctx.fillText('offset ' + (o >= 0 ? '+' : '') + o.toFixed(2) + ' deg', 8, 32);
    // bottom window: lower tip against the swaying horizon
    ctx.save(); ctx.translate(half + 3, 0);
    var ww = half - 3;
    ctx.fillStyle = '#9ec9e6'; ctx.fillRect(0, 0, ww, h);
    var p = wave(), hy = h / 2 + p * sc * -1;
    ctx.fillStyle = '#134a6e'; ctx.fillRect(0, hy, ww, h - hy);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(ww, hy); ctx.stroke();
    ctx.strokeStyle = Math.abs(p) < 0.05 ? '#7ee08f' : '#1b1b1b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, h / 2); ctx.lineTo(ww - 10, h / 2); ctx.stroke();
    ctx.fillStyle = '#10243a'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('Lower vane tip vs horizon', 8, 16);
    ctx.fillStyle = '#fff'; ctx.fillText('swell ' + (p >= 0 ? '+' : '') + p.toFixed(2) + ' deg', 8, h - 8);
    ctx.restore();
  }

  function setVerdict(t, k) { el.verdict.textContent = t; el.verdict.className = 'verdict ' + (k || ''); }
  function addLog(t) { var li = document.createElement('li'); li.textContent = t; el.log.insertBefore(li, el.log.firstChild); while (el.log.children.length > 6) el.log.removeChild(el.log.lastChild); }
  function updateHud() {
    var v = voy();
    $('hud-voy').textContent = (st.vi + 1) + '/' + VOYAGES.length; $('hud-day').textContent = st.day + '/' + v.days;
    $('hud-ret').textContent = st.retakes; $('hud-ships').textContent = st.ships; $('hud-score').textContent = st.score; $('hud-best').textContent = st.best;
  }
  function setPhase(p) {
    st.phase = p;
    el.shutter.disabled = p !== 'sight'; el.retake.disabled = p === 'sight' || st.retakes <= 0;
    var reduceOn = p === 'reduce'; el.reduce.disabled = !reduceOn;
    var steerOn = p === 'steer'; el.steer.disabled = !steerOn; el.sail.disabled = !steerOn; el.run.disabled = !steerOn;
    el.coarse.disabled = el.fine.disabled = p !== 'sight';
    $('step-1').classList.toggle('active', p === 'sight'); $('step-2').classList.toggle('active', p === 'reduce'); $('step-3').classList.toggle('active', p === 'steer');
  }
  function buildTable() {
    el.table.innerHTML = '';
    var base = voy().N + st.day - 1;
    for (var k = -2; k <= 3; k++) {
      var N = base + k, b = document.createElement('button');
      b.type = 'button'; b.className = 'row'; b.dataset.n = N;
      b.innerHTML = '<span>' + dateLabel(N) + '</span><b>' + (decl(N) >= 0 ? 'N ' : 'S ') + Math.abs(decl(N)).toFixed(2) + '</b>';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function (e) { var n = +e.currentTarget.dataset.n; st.row = n; Array.prototype.forEach.call(el.table.children, function (c) { c.setAttribute('aria-pressed', String(+c.dataset.n === n)); c.classList.toggle('on', +c.dataset.n === n); }); });
      el.table.appendChild(b);
    }
  }
  function setFormula(f) { st.formula = f; el.f0.classList.toggle('on', f === 0); el.f1.classList.toggle('on', f === 1); el.f0.setAttribute('aria-pressed', String(f === 0)); el.f1.setAttribute('aria-pressed', String(f === 1)); }

  function startDay() {
    var v = voy();
    st.H = null; st.row = null; st.formula = null; st.fix = null; setFormula(null);
    el.coarse.value = 100; el.fine.value = 0;
    buildTable();
    var south = sunBearsSouth(st.lat, dec());
    $('brief').textContent = 'Voyage ' + (st.vi + 1) + ': ' + v.name + '. Noon of ' + dateLabel(v.N + st.day - 1) + '. Dead-reckoned latitude ' + fmtLat(st.dr) + ', port at ' + fmtLat(v.port) + '. The sun bears ' + (south ? 'South' : 'North') + ' of the ship. Arrive within ' + v.tol.toFixed(2) + ' degrees.';
    $('sunside').textContent = south ? 'Sun bears South: use latitude = declination + zenith distance' : 'Sun bears North: use latitude = declination - zenith distance';
    $('fix-read').textContent = 'No fix yet today.';
    setPhase('sight'); updateHud();
    setVerdict('Slide the transom until the upper tip meets the sun, then press the shutter when the swell is level.', '');
  }
  function loadVoyage() {
    var v = voy();
    st.day = 1; st.lat = v.lat0; st.attempt = st.attempt || 0;
    st.dr = v.lat0 + (st.vi % 2 ? -0.6 : 0.7); st.retakes = RETAKES; st.sightErrs = [];
    el.steer.value = 0; $('steer-out').textContent = '0.0';
    el.log.innerHTML = ''; addLog('Departed ' + fmtLat(v.lat0) + ' by last port fix (DR ' + fmtLat(st.dr) + ').');
    startDay();
  }

  function shutter() {
    if (st.phase !== 'sight' || !el.result.hidden || !el.help.hidden) return;
    var err = sightError(alpha(), limb()), o = offset(), p = wave();
    // the sight is only valid if the tip is on the limb in the picture; otherwise the reading is taken off a misaligned image
    var reading = alpha() + SD;
    st.H = reading; st.err = err;
    st.sightErrs.push(Math.abs(err));
    $('fix-read').textContent = 'Staff reading ' + alpha().toFixed(2) + ' deg + semi-diameter ' + SD.toFixed(2) + ' = altitude H ' + reading.toFixed(2) + ' deg (staff at ' + vaneD().toFixed(2) + ' cm).';
    addLog('Day ' + st.day + ': shutter at offset ' + o.toFixed(2) + ', swell ' + p.toFixed(2) + '. H = ' + reading.toFixed(2) + '.');
    setPhase('reduce'); el.retake.disabled = st.retakes <= 0;
    setVerdict('Sight taken. Pick today\'s declination row and the formula for the sun\'s side, then reduce.', '');
  }
  function doRetake() {
    if (st.phase === 'sight' || st.retakes <= 0) return;
    st.retakes--; st.sightErrs.pop(); st.H = null; st.fix = null; updateHud();
    setPhase('sight'); setVerdict('Retaking the sight. ' + st.retakes + ' retakes left this voyage.', 'warn');
  }
  function reduceSight() {
    if (st.phase !== 'reduce') return;
    if (st.row === null) { setVerdict('Choose a declination row from the table first.', 'warn'); return; }
    if (st.formula === null) { setVerdict('Choose which latitude formula applies.', 'warn'); return; }
    var d = decl(st.row), fix = latFromSight(st.H, d, st.formula);
    st.fix = fix;
    var rowOk = st.row === voy().N + st.day - 1, fOk = (st.formula === 0) === sunBearsSouth(st.lat, dec());
    $('fix-read').textContent = 'Declination ' + d.toFixed(2) + ', zenith distance ' + (90 - st.H).toFixed(2) + ' gives latitude fix ' + fmtLat(fix) + '. DR was ' + fmtLat(st.dr) + '.';
    addLog('Day ' + st.day + ': fix ' + fmtLat(fix) + (rowOk ? '' : ' (check the date row)') + (fOk ? '' : ' (check the formula)') + '.');
    setPhase('steer'); el.retake.disabled = st.retakes <= 0;
    var need = voy().port - fix; el.steer.value = Math.max(-STEER_MAX, Math.min(STEER_MAX, Math.round(need * 10) / 10)); readSteer();
    setVerdict('Fix ' + fmtLat(fix) + '. Set the steering for the latitude to gain or lose, then sail or run down the parallel.', rowOk && fOk ? 'ok' : 'warn');
  }
  function readSteer() { var v = +el.steer.value; $('steer-out').textContent = (v >= 0 ? '+' : '') + v.toFixed(1) + ' deg ' + (v >= 0 ? 'north' : 'south'); }

  function sail() {
    if (st.phase !== 'steer') return;
    var v = voy(), s = +el.steer.value;
    st.lat += s + driftOf(v, st.vi, st.day, st.attempt); st.dr = st.fix + s; st.day++;
    if (st.day > v.days) { failVoyage('The provisions ran out before you reached the parallel.'); return; }
    addLog('Sailed ' + (s >= 0 ? 'north ' : 'south ') + Math.abs(s).toFixed(1) + ' deg. Trade-wind set moved you off course.');
    startDay();
  }
  function runDown() {
    if (st.phase !== 'steer') return;
    var v = voy(), s = +el.steer.value, finalLat = st.lat + s, miss = Math.abs(finalLat - v.port);
    if (miss <= v.tol) {
      var avg = st.sightErrs.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, st.sightErrs.length);
      var gain = 200 + (v.days - st.day) * 30 + Math.round((1 - miss / v.tol) * 150) + Math.max(0, Math.round((0.3 - avg) * 200)) + (st.vi + 1) * 20;
      st.score += gain; save(); updateHud(); st.last = 'pass';
      if (st.vi === VOYAGES.length - 1) { st.over = true; showResult('Master navigator', 'All 12 voyages made landfall. Final score ' + st.score + '.', 'Play again'); }
      else showResult('Landfall', 'You struck the parallel ' + miss.toFixed(2) + ' deg from the port, inside the ' + v.tol.toFixed(2) + ' deg limit. +' + gain + ' points.', 'Next voyage');
    } else failVoyage('You turned onto the parallel ' + miss.toFixed(2) + ' deg ' + (finalLat > v.port ? 'north' : 'south') + ' of the port (limit ' + v.tol.toFixed(2) + ').');
  }
  function failVoyage(msg) {
    st.ships--; st.attempt++; st.last = 'fail'; updateHud();
    if (st.ships <= 0) { st.over = true; save(); showResult('Fleet lost', msg + ' Final score ' + st.score + '.', 'Start over'); }
    else showResult('Voyage failed', msg + ' You lose a ship and set out again. ' + st.ships + ' left.', 'Set sail again');
  }
  function save() { if (st.score > st.best) { st.best = st.score; try { window.localStorage.setItem(KEY, String(st.best)); } catch (e) { /* ignore */ } } }
  function showResult(t, tx, b) { $('res-title').textContent = t; $('res-text').textContent = tx; $('res-btn').textContent = b; lastFocus = document.activeElement; el.result.hidden = false; $('res-btn').focus(); }
  $('res-btn').addEventListener('click', function () {
    el.result.hidden = true;
    if (st.over) { restart(); return; }
    if (st.last === 'pass') st.vi++;
    loadVoyage(); el.shutter.focus();
  });
  function restart() { st.vi = 0; st.ships = SHIPS; st.score = 0; st.over = false; st.attempt = 0; el.result.hidden = true; loadVoyage(); }

  function openHelp() { lastFocus = document.activeElement; el.help.hidden = false; $('help-close').focus(); }
  function closeHelp() { el.help.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp);
  el.help.addEventListener('click', function (e) { if (e.target === el.help) closeHelp(); });
  el.shutter.addEventListener('click', shutter); el.retake.addEventListener('click', doRetake); el.reduce.addEventListener('click', reduceSight);
  el.f0.addEventListener('click', function () { setFormula(0); }); el.f1.addEventListener('click', function () { setFormula(1); });
  el.steer.addEventListener('input', readSteer); el.sail.addEventListener('click', sail); el.run.addEventListener('click', runDown);
  $('restart').addEventListener('click', restart);
  function readVane() { $('d-out').textContent = vaneD().toFixed(2) + ' cm'; $('alt-out').textContent = alpha().toFixed(2) + ' deg'; }
  el.coarse.addEventListener('input', readVane); el.fine.addEventListener('input', readVane);

  // drag along the staff canvas to slide the transom
  var dragS = false;
  function staffPointer(e) {
    var r = el.staff.getBoundingClientRect(), padL = 40, padR = 14, f = Math.min(1, Math.max(0, (e.clientX - r.left - padL) / (r.width - padL - padR)));
    el.coarse.value = (D_MIN + f * (D_MAX - D_MIN)).toFixed(1); readVane();
  }
  el.staff.addEventListener('pointerdown', function (e) { if (el.coarse.disabled) return; dragS = true; el.staff.setPointerCapture(e.pointerId); staffPointer(e); });
  el.staff.addEventListener('pointermove', function (e) { if (dragS) staffPointer(e); });
  el.staff.addEventListener('pointerup', function () { dragS = false; });
  el.staff.addEventListener('pointercancel', function () { dragS = false; });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') { if (!el.help.hidden) closeHelp(); return; }
    if (!el.help.hidden || !el.result.hidden) return;
    if (e.key === 'h' || e.key === 'H') { openHelp(); return; }
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'INPUT') { e.preventDefault(); shutter(); return; }
    if (st.phase === 'sight' && tag !== 'INPUT') {
      var step = e.shiftKey ? 0.01 : 0.2, hit = true;
      if (e.key === 'ArrowLeft') el.coarse.value = Math.max(D_MIN, +el.coarse.value - step * 5);
      else if (e.key === 'ArrowRight') el.coarse.value = Math.min(D_MAX, +el.coarse.value + step * 5);
      else if (e.key === 'ArrowUp') el.fine.value = Math.min(1, +el.fine.value + 0.01);
      else if (e.key === 'ArrowDown') el.fine.value = Math.max(-1, +el.fine.value - 0.01);
      else hit = false;
      if (hit) { e.preventDefault(); readVane(); }
    }
  });
  el.staff.setAttribute('tabindex', '0');

  function frame(ts) {
    clock = (ts - t0) / 1000;
    drawStaff(); drawView();
    window.requestAnimationFrame(frame);
  }
  window.MarinerAstrolabe.state = st; window.MarinerAstrolabe.wave = function () { return wave(); }; window.MarinerAstrolabe.limb = function () { return limb(); };
  loadVoyage(); readVane(); readSteer();
  window.requestAnimationFrame(frame);
})();
