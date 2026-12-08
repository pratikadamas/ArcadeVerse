/* Odometer Gear - ArcadeVerse
 * Place carry teeth on mutilated drum gears (Geneva-style intermittent drive),
 * choose base-N drums and the crank gearing, then crank the input shaft so the
 * counter shows the exact target. The mechanism model is pure and exposed as
 * window.OdometerGear. */
(function () {
  'use strict';

  var LIVES = 3;
  var GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  /* Puzzle table. Wheels are listed units first. bases: fixed bases, or choose: list of allowed bases per wheel.
   * sol is a reference solution used only to compute the target digits. */
  var LEVELS = [
    { name: 'Trip meter',            tag: 'decimal',        bases: [10, 10, 10],     init: [0, 0, 0],    N: 137,  steps: [1],             sol: { step: 1, bases: [10, 10, 10], teeth: [[9], [9]] } },
    { name: 'Odometer rollover',     tag: 'decimal',        bases: [10, 10, 10, 10], init: [8, 9, 9, 9], N: 7,    steps: [1],             sol: { step: 1, bases: [10, 10, 10, 10], teeth: [[9], [9], [9]] } },
    { name: 'Hex register',          tag: 'hexadecimal',    bases: [16, 16, 16],     init: [0, 0, 0],    N: 300,  steps: [1],             sol: { step: 1, bases: [16, 16, 16], teeth: [[15], [15]] } },
    { name: 'Stopwatch',             tag: 'decimal and 6',  bases: [10, 6, 10, 6],   init: [0, 0, 0, 0], N: 754,  steps: [1],             sol: { step: 1, bases: [10, 6, 10, 6], teeth: [[9], [5], [9]] } },
    { name: 'Bi-quinary carry',      tag: 'two carries',    bases: [10, 10, 10],     init: [0, 0, 0],    N: 64,   steps: [1],             sol: { step: 1, bases: [10, 10, 10], teeth: [[4, 9], [9]] } },
    { name: 'Double-step crank',     tag: 'gearing',        bases: [10, 10, 10],     init: [0, 0, 0],    N: 77,   steps: [1, 2, 3, 5],    sol: { step: 3, bases: [10, 10, 10], teeth: [[9], [9]] } },
    { name: 'Dozens and grosses',    tag: 'pick the base',  choose: [[10, 12, 16], [10, 12, 16], [10, 12, 16]], init: [0, 0, 0], N: 500, steps: [1], sol: { step: 1, bases: [12, 12, 12], teeth: [[11], [11]] } },
    { name: 'Sexagesimal dial',      tag: 'base 60 and 24', bases: [60, 60, 24],     init: [0, 0, 0],    N: 5025, steps: [1],            sol: { step: 1, bases: [60, 60, 24], teeth: [[59], [59]] } },
    { name: 'Mutilated gear',        tag: 'odd teeth',      bases: [10, 10, 10, 10], init: [3, 0, 0, 0], N: 40,   steps: [1],             sol: { step: 1, bases: [10, 10, 10, 10], teeth: [[2, 9], [9], [4, 9]] } },
    { name: 'Gear train times seven', tag: 'gearing',       bases: [10, 10, 10, 10], init: [0, 0, 0, 0], N: 123,  steps: [1, 2, 3, 4, 5, 7], sol: { step: 7, bases: [10, 10, 10, 10], teeth: [[9], [9], [9]] } },
    { name: 'Mixed registers',       tag: 'pick the base',  choose: [[10, 12, 16, 60], [10, 12, 16, 60], [10, 12, 16, 60]], init: [5, 0, 0], N: 1000, steps: [1, 2], sol: { step: 1, bases: [16, 16, 16], teeth: [[15], [15]] } },
    { name: 'Master calculator',     tag: 'everything',     choose: [[10, 12, 16], [10, 12, 16], [10, 12, 16], [10, 12, 16]], init: [3, 1, 0, 0], N: 220, steps: [1, 2, 3, 4], sol: { step: 3, bases: [12, 12, 12, 12], teeth: [[5, 11], [11], [11]] } }
  ];

  /* One crank turn: the units wheel advances `step` digits; a tooth at slot t carries into the next wheel
   * when its wheel moves from t to t + 1. Returns the new digit array and the number of carries made. */
  function advance(digits, cfg, idx, count, carries) {
    for (var k = 0; k < count; k++) {
      var d = digits[idx], b = cfg.bases[idx];
      var hit = idx < cfg.teeth.length && cfg.teeth[idx].indexOf(d) >= 0;
      digits[idx] = (d + 1) % b;
      if (hit && idx + 1 < digits.length) { carries[idx]++; advance(digits, cfg, idx + 1, 1, carries); }
    }
  }
  function crank(digits, cfg, turns) {
    var d = digits.slice(), carries = digits.map(function () { return 0; });
    for (var i = 0; i < turns; i++) advance(d, cfg, 0, cfg.step, carries);
    return { digits: d, carries: carries };
  }
  function basesOf(l) { return l.bases || l.choose.map(function (c) { return c[0]; }); }
  function targetOf(l) { return crank(l.init, { step: l.sol.step, bases: l.sol.bases, teeth: l.sol.teeth }, l.N).digits; }
  function budgetOf(l) { return l.sol.teeth.map(function (t) { return t.length; }); }
  function glyph(d, b) { return b <= 36 ? GLYPHS.charAt(d) : String(d); }
  function show(d, b) { return b > 16 ? (d < 10 ? '0' : '') + d : GLYPHS.charAt(d); }

  window.OdometerGear = { LEVELS: LEVELS, crank: crank, targetOf: targetOf, budgetOf: budgetOf, basesOf: basesOf };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------ UI ----- */
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'odometer-gear-best-chanchall26';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var st = { idx: 0, cfg: null, cur: null, target: null, energy: 0, lives: LIVES, score: 0, best: 0, over: false, last: null, cursor: [], geneva: [], sel: 0, attempts: 0 };
  try { st.best = parseInt(window.localStorage.getItem(KEY), 10) || 0; } catch (e) { /* storage unavailable */ }
  var el = { wheels: $('wheels'), result: $('result'), help: $('help'), verdict: $('verdict'), steps: $('steps') };
  var lastFocus = null;

  function lv() { return LEVELS[st.idx]; }
  function n() { return lv().init.length; }
  function budget() { return budgetOf(lv()); }

  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function loadLevel() {
    var l = lv();
    st.cfg = { step: l.steps[0], bases: basesOf(l).slice(), teeth: l.init.slice(0, -1).map(function () { return []; }) };
    st.cur = l.init.slice(); st.target = targetOf(l); st.energy = Math.round(l.N * 1.6);
    st.cursor = l.init.map(function () { return 0; }); st.geneva = l.init.map(function () { return 0; }); st.attempts = 0;
    $('brief').textContent = 'Puzzle ' + (st.idx + 1) + ': ' + l.name + ' (' + l.tag + '). Start the drums at ' + readout(l.init, st.cfg.bases) + ', turn the crank exactly ' + l.N + ' times, and make the counter read ' + readout(st.target, st.cfg.bases) + '.';
    buildSteps(); buildWheels(); update();
    setVerdict('Place carry teeth, choose the gearing, test with short cranks, then spend ' + l.N + ' turns on the final run.', '');
  }
  function readout(d, bases) {
    var s = [];
    for (var i = d.length - 1; i >= 0; i--) s.push(show(d[i], bases[i]));
    return s.join(bases.some(function (b) { return b > 16; }) ? ' : ' : ' ');
  }

  function buildSteps() {
    el.steps.innerHTML = '';
    lv().steps.forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = s + (s === 1 ? ' digit per turn' : ' digits per turn'); b.dataset.s = s;
      b.setAttribute('aria-pressed', String(s === st.cfg.step));
      b.addEventListener('click', function () { st.cfg.step = s; update(); });
      el.steps.appendChild(b);
    });
    $('steps-wrap').hidden = lv().steps.length < 2;
  }

  function buildWheels() {
    el.wheels.innerHTML = '';
    var l = lv(), count = n();
    for (var i = count - 1; i >= 0; i--) (function (i) {
      var col = document.createElement('div'); col.className = 'wheel'; col.id = 'w' + i;
      var h = document.createElement('div'); h.className = 'whead';
      h.innerHTML = '<span>Wheel ' + (i + 1) + (i === 0 ? ' (input)' : '') + '</span><b class="tcount" id="tc' + i + '"></b>';
      col.appendChild(h);
      var drum = document.createElement('div'); drum.className = 'drum'; drum.id = 'drum' + i; drum.setAttribute('role', 'img'); col.appendChild(drum);
      var bs = document.createElement('div'); bs.className = 'base'; bs.id = 'base' + i;
      if (l.choose) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'ghost small'; b.id = 'bbtn' + i;
        b.addEventListener('click', function () {
          var opts = l.choose[i], k = opts.indexOf(st.cfg.bases[i]);
          st.cfg.bases[i] = opts[(k + 1) % opts.length];
          if (i < st.cfg.teeth.length) st.cfg.teeth[i] = st.cfg.teeth[i].filter(function (t) { return t < st.cfg.bases[i]; });
          st.cur = l.init.map(function (d, q) { return d % st.cfg.bases[q]; });
          update();
        });
        bs.appendChild(b);
      } else bs.id = 'base' + i;
      col.appendChild(bs);
      if (i < count - 1) {
        var ring = svg('svg', { viewBox: '0 0 120 120', class: 'ring', id: 'ring' + i, tabindex: '0', role: 'group', 'aria-label': 'Carry teeth for wheel ' + (i + 1) + '. Arrow keys move, Enter places or removes a tooth.' });
        ring.addEventListener('pointerdown', function (e) { ringPointer(i, e); });
        ring.addEventListener('keydown', function (e) { ringKey(i, e); });
        col.appendChild(ring);
      } else { var nc = document.createElement('p'); nc.className = 'note'; nc.textContent = 'Last drum: no carry out.'; col.appendChild(nc); }
      el.wheels.appendChild(col);
    })(i);
  }

  function drawRing(i) {
    var ring = $('ring' + i); if (!ring) return;
    while (ring.firstChild) ring.removeChild(ring.firstChild);
    var b = st.cfg.bases[i], cx = 60, cy = 60, R = 42, teeth = st.cfg.teeth[i];
    svg('circle', { cx: cx, cy: cy, r: R, fill: '#2a1d0e', stroke: '#9a6a2c', 'stroke-width': 2 }, ring);
    svg('circle', { cx: cx, cy: cy, r: 16, fill: '#150e06', stroke: '#9a6a2c' }, ring);
    for (var k = 0; k < b; k++) {
      var a = -Math.PI / 2 + k * 2 * Math.PI / b, on = teeth.indexOf(k) >= 0;
      var x1 = cx + Math.cos(a) * (R - 2), y1 = cy + Math.sin(a) * (R - 2), x2 = cx + Math.cos(a) * (on ? R + 12 : R + 4), y2 = cy + Math.sin(a) * (on ? R + 12 : R + 4);
      svg('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: on ? '#ffd27a' : '#6b4a22', 'stroke-width': on ? (b > 30 ? 3 : 5) : 1.2, 'stroke-linecap': 'round' }, ring);
      if (b <= 16 || k % 5 === 0) { var tx = cx + Math.cos(a) * (R - 11), ty = cy + Math.sin(a) * (R - 11) + 3; var t = svg('text', { x: tx, y: ty, 'text-anchor': 'middle', 'font-size': b > 16 ? 7 : 9, fill: '#c9a46a' }, ring); t.textContent = b > 16 ? k : GLYPHS.charAt(k); }
    }
    var cur = st.cur[i], ca = -Math.PI / 2 + cur * 2 * Math.PI / b;
    svg('circle', { cx: cx + Math.cos(ca) * (R - 24), cy: cy + Math.sin(ca) * (R - 24), r: 4, fill: '#7ee0ff' }, ring);
    var cu = st.cursor[i], cuA = -Math.PI / 2 + cu * 2 * Math.PI / b;
    svg('circle', { cx: cx + Math.cos(cuA) * (R + 4), cy: cy + Math.sin(cuA) * (R + 4), r: 5, fill: 'none', stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }, ring);
    var tx2 = svg('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'font-size': 11, fill: '#ffd27a' }, ring); tx2.textContent = 'base ' + b;
  }
  function toggleTooth(i, slot) {
    var teeth = st.cfg.teeth[i], k = teeth.indexOf(slot);
    if (k >= 0) teeth.splice(k, 1);
    else if (teeth.length < budget()[i]) teeth.push(slot);
    else { setVerdict('Wheel ' + (i + 1) + ' can hold only ' + budget()[i] + ' carry tooth' + (budget()[i] === 1 ? '' : 'es') + '. Remove one first.', 'warn'); return; }
    teeth.sort(function (a, b) { return a - b; }); update();
  }
  function ringPointer(i, e) {
    if (!el.result.hidden) return;
    var r = $('ring' + i).getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    var b = st.cfg.bases[i], a = Math.atan2(y, x) + Math.PI / 2; a = (a + 2 * Math.PI) % (2 * Math.PI);
    var slot = Math.round(a / (2 * Math.PI) * b) % b; st.cursor[i] = slot; toggleTooth(i, slot);
  }
  function ringKey(i, e) {
    var b = st.cfg.bases[i];
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { st.cursor[i] = (st.cursor[i] + 1) % b; e.preventDefault(); update(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { st.cursor[i] = (st.cursor[i] + b - 1) % b; e.preventDefault(); update(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTooth(i, st.cursor[i]); }
  }

  function update() {
    var l = lv(), count = n();
    for (var i = 0; i < count; i++) {
      var b = st.cfg.bases[i], dr = $('drum' + i);
      dr.textContent = show(st.cur[i], b); dr.setAttribute('aria-label', 'Drum ' + (i + 1) + ' shows ' + st.cur[i]);
      dr.classList.toggle('ok', st.cur[i] === st.target[i] && JSON.stringify(st.cur) === JSON.stringify(st.target));
      var bb = $('bbtn' + i); if (bb) bb.textContent = 'Base ' + b + ' (tap to change)'; else $('base' + i).textContent = 'Base ' + b;
      var tc = $('tc' + i); if (tc) tc.textContent = st.cfg.teeth[i] ? st.cfg.teeth[i].length + '/' + budget()[i] + ' teeth' : '';
      drawRing(i);
    }
    Array.prototype.forEach.call(el.steps.children, function (c) { c.setAttribute('aria-pressed', String(+c.dataset.s === st.cfg.step)); c.classList.toggle('on', +c.dataset.s === st.cfg.step); });
    $('hud-puz').textContent = (st.idx + 1) + '/' + LEVELS.length; $('hud-en').textContent = st.energy; $('hud-lives').textContent = st.lives;
    $('hud-score').textContent = st.score; $('hud-best').textContent = st.best;
    $('target').textContent = readout(st.target, st.cfg.bases) + '  (after ' + l.N + ' turns from ' + readout(l.init, st.cfg.bases) + ')';
    $('now').textContent = readout(st.cur, st.cfg.bases);
    $('en-bar').style.width = Math.min(100, st.energy / (l.N * 1.6) * 100) + '%';
    var dis = !!st.over;
    ['c1', 'c10', 'c100'].forEach(function (id) { $(id).disabled = dis; }); $('final').disabled = dis; $('final').textContent = 'Final run: ' + l.N + ' turns';
  }

  function setVerdict(t, k) { el.verdict.textContent = t; el.verdict.className = 'verdict ' + (k || ''); }
  function spin() {
    if (reduced) return;
    for (var i = 0; i < n(); i++) { var d = $('drum' + i); d.classList.remove('roll'); void d.offsetWidth; d.classList.add('roll'); }
  }
  function doCrank(turns) {
    if (!el.result.hidden || !el.help.hidden || st.over) return;
    if (turns > st.energy) { setVerdict('Not enough crank energy for ' + turns + ' turns (' + st.energy + ' left).', 'warn'); return; }
    var r = crank(st.cur, st.cfg, turns); st.cur = r.digits; st.energy -= turns; spin(); update();
    setVerdict('Cranked ' + turns + ' turn' + (turns === 1 ? '' : 's') + '. Carries per wheel: ' + r.carries.slice(0, -1).join(', ') + '.', '');
  }
  function finalRun() {
    if (!el.result.hidden || !el.help.hidden || st.over) return;
    var l = lv();
    if (l.N > st.energy) { setVerdict('The final run needs ' + l.N + ' turns of energy but only ' + st.energy + ' remain. Reset the jam to try again.', 'warn'); return; }
    var r = crank(l.init, st.cfg, l.N); st.cur = r.digits; st.energy -= l.N; spin(); update(); st.attempts++;
    if (JSON.stringify(r.digits) === JSON.stringify(st.target)) {
      var gain = 250 + Math.round(st.energy / (l.N * 1.6) * 200) + Math.max(0, 3 - st.attempts) * 40 + (st.idx + 1) * 25;
      st.score += gain; if (st.score > st.best) { st.best = st.score; try { window.localStorage.setItem(KEY, String(st.best)); } catch (e) { /* ignore */ } }
      st.last = 'pass'; update();
      if (st.idx === LEVELS.length - 1) { st.over = true; showResult('Master mechanician', 'All 12 calculators run true. Final score ' + st.score + '.', 'Play again'); }
      else showResult('Counter reads true', 'The drums show ' + readout(r.digits, st.cfg.bases) + '. +' + gain + ' points.', 'Next puzzle');
    } else {
      st.lives--; st.last = 'fail'; update();
      var diffs = []; for (var i = n() - 1; i >= 0; i--) if (r.digits[i] !== st.target[i]) diffs.push('wheel ' + (i + 1) + ' shows ' + show(r.digits[i], st.cfg.bases[i]) + ' instead of ' + show(st.target[i], st.cfg.bases[i]));
      if (st.lives <= 0) { st.over = true; showResult('Workshop jammed', 'The counter read ' + readout(r.digits, st.cfg.bases) + ' (' + diffs.join(', ') + '). Final score ' + st.score + '.', 'Start over'); }
      else showResult('Gear train jammed', 'The counter read ' + readout(r.digits, st.cfg.bases) + ': ' + diffs.join(', ') + '. You lose a mechanic and the crank energy resets. ' + st.lives + ' left.', 'Back to the bench');
    }
  }
  function showResult(t, tx, b) { $('res-title').textContent = t; $('res-text').textContent = tx; $('res-btn').textContent = b; lastFocus = document.activeElement; el.result.hidden = false; $('res-btn').focus(); }
  $('res-btn').addEventListener('click', function () {
    el.result.hidden = true;
    if (st.over) { restart(); return; }
    if (st.last === 'pass') { st.idx++; loadLevel(); }
    else { st.energy = Math.round(lv().N * 1.6); st.cur = lv().init.slice(); update(); }
    $('c1').focus();
  });
  function resetDrums() { st.cur = lv().init.slice(); update(); setVerdict('Drums returned to the starting digits. Crank energy is not refunded.', ''); }
  function clearTeeth() { st.cfg.teeth = st.cfg.teeth.map(function () { return []; }); update(); }
  function restart() { st.idx = 0; st.lives = LIVES; st.score = 0; st.over = false; el.result.hidden = true; loadLevel(); }

  $('c1').addEventListener('click', function () { doCrank(1); }); $('c10').addEventListener('click', function () { doCrank(10); }); $('c100').addEventListener('click', function () { doCrank(100); });
  $('final').addEventListener('click', finalRun); $('reset').addEventListener('click', resetDrums); $('clear').addEventListener('click', clearTeeth); $('restart').addEventListener('click', restart);
  function openHelp() { lastFocus = document.activeElement; el.help.hidden = false; $('help-close').focus(); }
  function closeHelp() { el.help.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp);
  el.help.addEventListener('click', function (e) { if (e.target === el.help) closeHelp(); });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') { if (!el.help.hidden) closeHelp(); return; }
    if (!el.help.hidden || !el.result.hidden) return;
    var k = e.key.toLowerCase();
    if (k === 'h') { openHelp(); return; }
    if (tag === 'svg' || tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (k === 'c') doCrank(1); else if (k === 'x') doCrank(10); else if (k === 'v') doCrank(100); else if (k === 'f') finalRun(); else if (k === 'r') resetDrums();
  });

  window.OdometerGear.state = st;
  loadLevel();
})();
