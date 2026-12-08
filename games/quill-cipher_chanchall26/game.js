/* Quill Cipher - cut a rotating Cardano grille so four quarter-turns read a hidden courier message. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------- engine */
  var DISPATCHES = [
    { from: 'Envoy at Lisbon', brief: 'The letter in the strongbox must not be found.', n: 4, mode: 'rows', msg: 'BURN THE LETTER', decoy: 'YOUR HUMBLE SERVANT' },
    { from: 'Consul at Genoa', brief: 'A river crossing needs to be held.', n: 4, mode: 'rows', msg: 'HOLD THE BRIDGE', decoy: 'WITH THE KINDEST REGARDS' },
    { from: 'Page at Court', brief: 'News of the sovereign. Columns are read downward.', n: 4, mode: 'cols', msg: 'KING IS SAFE', decoy: 'WRITTEN IN HASTE FROM THE COAST' },
    { from: 'Ambassador at Vienna', brief: 'Expect a traveller. A longer cut grille, nine holes.', n: 6, mode: 'rows', msg: 'THE ENVOY CROSSES AT DAWN', decoy: 'WITH GREAT RESPECT AND THE WARMEST WISHES' },
    { from: 'Spy at the Border', brief: 'Troop movements on the northern road.', n: 6, mode: 'rows', msg: 'ALLIES MARCH FROM THE NORTH GATE', decoy: 'PRAY FORGIVE MY HASTE AND POOR HAND' },
    { from: 'Chancellor of the Seal', brief: 'Timing of a signature. Columns are read downward.', n: 6, mode: 'cols', msg: 'SEAL THE TREATY BEFORE NOON', decoy: 'THE HARVEST WAS KIND THIS YEAR AND THE VINES HEAVY' },
    { from: 'Treasurer in Exile', brief: 'A betrayal in the navy. Columns downward.', n: 6, mode: 'cols', msg: 'THE DUKE HAS SOLD THE FLEET', decoy: 'MY HEALTH HOLDS THOUGH THE WINTER WAS LONG AND COLD' },
    { from: 'Courier of the Mill', brief: 'A rendezvous at dusk.', n: 6, mode: 'rows', msg: 'MEET ME AT THE OLD MILL', decoy: 'THE LORD KEEP YOU IN HIS GRACE AND FAVOUR ALWAYS' },
    { from: 'Keeper of Records', brief: 'Records to be destroyed. Columns downward.', n: 6, mode: 'cols', msg: 'BURN THE ARCHIVE TONIGHT', decoy: 'I REMAIN YOUR LOYAL FRIEND IN ALL THINGS GREAT AND SMALL' },
    { from: 'Harbour Master', brief: 'A ship and a seal. Sixteen holes to cut.', n: 8, mode: 'rows', msg: 'THE ENVOY WILL ARRIVE BY SEA ON THE THIRD DAY WITH THE SECOND SEAL', decoy: 'GOD SAVE THE KING AND ALL HIS FAITHFUL SERVANTS' },
    { from: 'Lady in Waiting', brief: 'A plot at the feast. Columns downward.', n: 8, mode: 'cols', msg: 'THE QUEEN KNOWS OF THE PLOT AND WILL ACT BEFORE THE FEAST', decoy: 'OF SAINT MARK WHEN ALL THE COURT IS GATHERED' },
    { from: 'Quartermaster', brief: 'Where the gold goes.', n: 8, mode: 'rows', msg: 'MOVE THE GOLD TO THE NORTH TOWER AND DESTROY THE LOAN RECORDS', decoy: 'NOTHING MORE TO REPORT FROM THIS QUIET POST' },
    { from: 'Agent at Venice', brief: 'Payment for the fleet. Columns downward.', n: 8, mode: 'cols', msg: 'THE ADMIRAL WILL NOT SAIL UNTIL THE PAYMENT ARRIVES FROM VENICE', decoy: 'THE CARNIVAL SEASON IS UPON US AND THE CANALS ARE BUSY' },
    { from: 'Captain of the Guard', brief: 'Defences on the eastern road.', n: 8, mode: 'rows', msg: 'DOUBLE THE GUARD ON THE EASTERN ROAD BEFORE THE NEW MOON', decoy: 'THE WEATHER HERE REMAINS FAIR AND THE ROADS DRY' },
    { from: 'Master of the Post', brief: 'The last dispatch. Columns downward.', n: 8, mode: 'cols', msg: 'SEND THE SECOND COURIER BY THE SALT ROAD AND TRUST NO ONE AT THE INN', decoy: 'MAY PROVIDENCE GUIDE YOUR HAND IN THE DAYS TO COME' }
  ];

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rot(n, c) { var r = (c / n) | 0, k = c % n; return k * n + (n - 1 - r); }
  function mirror(n, c) { var r = (c / n) | 0, k = c % n; return r * n + (n - 1 - k); }
  function rotK(n, c, k) { for (var i = 0; i < k; i++) { c = rot(n, c); } return c; }
  function orbit(n, c) { return [c, rot(n, c), rot(n, rot(n, c)), rot(n, rot(n, rot(n, c)))]; }
  function orbitId(n, c) { return Math.min.apply(null, orbit(n, c)); }
  function orderKey(n, mode, c) { return mode === 'cols' ? (c % n) * n + ((c / n) | 0) : c; }

  /* cells exposed at each of the four quarter-turns, listed in reading order */
  function exposure(n, holes, mode) {
    var blocks = [];
    for (var k = 0; k < 4; k++) {
      blocks.push(holes.map(function (h) { return rotK(n, h, k); }).sort(function (a, b) { return orderKey(n, mode, a) - orderKey(n, mode, b); }));
    }
    return blocks;
  }
  /* coverage[c] = how many times the four turns expose cell c; turn[c] = the first turn that does */
  function coverage(n, holes) {
    var cov = [], turn = [], i;
    for (i = 0; i < n * n; i++) { cov.push(0); turn.push(-1); }
    for (var k = 0; k < 4; k++) {
      holes.forEach(function (h) { var c = rotK(n, h, k); cov[c]++; if (turn[c] < 0) { turn[c] = k; } });
    }
    return { cov: cov, turn: turn };
  }
  function readText(letters, blocks) {
    return blocks.map(function (b) { return b.map(function (c) { return letters[c]; }).join(''); });
  }
  function cleanText(s) { return s.toUpperCase().replace(/[^A-Z]/g, ''); }

  function makePuzzle(i) {
    var d = DISPATCHES[i], n = d.n, total = n * n, rand = rng(7919 * (i + 3) + 101);
    var msg = cleanText(d.msg), t = (msg + cleanText(d.decoy));
    while (t.length < total) { t += 'X'; }
    t = t.slice(0, total);
    var seen = {}, hidden = [];
    for (var c = 0; c < total; c++) {
      var id = orbitId(n, c);
      if (!seen[id]) { seen[id] = true; hidden.push(orbit(n, id)[Math.floor(rand() * 4)]); }
    }
    var blocks = exposure(n, hidden, d.mode), letters = [], pos = 0;
    blocks.forEach(function (b) { b.forEach(function (cell) { letters[cell] = t[pos++]; }); });
    return { index: i, n: n, mode: d.mode, target: t, msgLen: msg.length, letters: letters, hidden: hidden, spec: d };
  }

  function evaluate(p, holes) {
    var n = p.n, cv = coverage(n, holes), gaps = 0, overs = 0, i;
    for (i = 0; i < n * n; i++) { if (cv.cov[i] === 0) { gaps++; } else if (cv.cov[i] > 1) { overs++; } }
    var blocks = exposure(n, holes, p.mode), parts = readText(p.letters, blocks), str = parts.join(''), match = 0;
    for (i = 0; i < str.length; i++) { if (str[i] === p.target[i]) { match++; } }
    var complete = holes.length === n * n / 4;
    return { cov: cv.cov, turn: cv.turn, gaps: gaps, overs: overs, blocks: blocks, parts: parts, str: str, match: match,
      complete: complete, valid: gaps === 0 && overs === 0 && complete, solved: gaps === 0 && overs === 0 && complete && str === p.target };
  }

  function hintCell(p, holes) {
    var n = p.n, best = null, bestKey = 1e9;
    var blocks = exposure(n, p.hidden, p.mode);
    var order = [];
    blocks[0].forEach(function (c) { order.push(c); });
    order.forEach(function (c, idx) {
      var hh = null;
      p.hidden.forEach(function (h) { if (rotK(n, h, 0) === c) { hh = h; } });
      if (hh !== null && holes.indexOf(hh) < 0 && idx < bestKey) { best = hh; bestKey = idx; }
    });
    return best;
  }

  root.QuillCipher = { DISPATCHES: DISPATCHES, rot: rot, mirror: mirror, rotK: rotK, orbit: orbit, orbitId: orbitId, exposure: exposure,
    coverage: coverage, makePuzzle: makePuzzle, evaluate: evaluate, hintCell: hintCell };

  if (typeof document === 'undefined' || !document.getElementById('grid')) { return; }

  /* ----------------------------------------------------------------------- UI */
  var $ = function (id) { return document.getElementById(id); };
  var STORE = 'quillCipherProgressV1';
  var progress = { unlocked: 1, stars: [], total: 0 };
  try {
    var raw = window.localStorage.getItem(STORE);
    if (raw) { var pr = JSON.parse(raw); if (pr && typeof pr.unlocked === 'number') { progress = { unlocked: Math.max(1, Math.min(DISPATCHES.length, pr.unlocked | 0)), stars: Array.isArray(pr.stars) ? pr.stars : [], total: pr.total | 0 }; } }
  } catch (e) { progress = { unlocked: 1, stars: [], total: 0 }; }
  function save() { try { window.localStorage.setItem(STORE, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ } }

  var cur = 0, puz = null, holes = [], history = [], fails = 0, hints = 0, solved = false, focusCell = 0, hintFlash = -1;
  var TURNS = ['I', 'II', 'III', 'IV'];
  var STAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"></polygon></svg>';
  function starsHtml(k) { var h = '<span class="stars" aria-label="' + k + ' of 3 stars">'; for (var i = 0; i < 3; i++) { h += i < k ? STAR : STAR.replace('<svg ', '<svg class="off" '); } return h + '</span>'; }

  function setMsg(t, cls) { var m = $('msg'); m.textContent = t; m.className = 'msg ' + (cls || ''); }
  function score() { return Math.max(20, 100 * puz.n / 2 - fails * 25 - hints * 45); }

  function overlay(title, desc, body, buttons, cls) {
    $('ov-title').textContent = title; $('ov-title').className = 'overlay-title ' + (cls || ''); $('ov-desc').textContent = desc; $('ov-body').innerHTML = body || '';
    var row = $('ov-btns'); row.innerHTML = '';
    buttons.forEach(function (b, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-secondary'); el.textContent = b.label;
      el.addEventListener('click', b.fn); row.appendChild(el); if (i === 0) { setTimeout(function () { el.focus(); }, 0); }
    });
    $('overlay').classList.remove('hidden');
  }
  function closeOverlay() { $('overlay').classList.add('hidden'); }

  function showMenu() {
    var h = '<div class="level-grid">';
    DISPATCHES.forEach(function (d, i) {
      var open = i < progress.unlocked;
      h += '<button type="button" class="chip-btn" data-i="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Dispatch ' + (i + 1) + ', ' + d.n + ' by ' + d.n + (open ? '' : ', locked') + '">' + (i + 1) + '<small>' + d.n + 'x' + d.n + ' grille</small>' + starsHtml(progress.stars[i] || 0) + '</button>';
    });
    overlay('Diplomatic dispatches', 'Seal a dispatch to open the next one. Total score ' + progress.total + '.', h + '</div>', [{ label: 'Back to dispatch ' + (cur + 1), primary: true, fn: closeOverlay }]);
    Array.prototype.forEach.call($('ov-body').querySelectorAll('.chip-btn'), function (b) { b.addEventListener('click', function () { load(+b.getAttribute('data-i')); }); });
  }

  function load(i) {
    cur = i; puz = makePuzzle(i); holes = []; history = []; fails = 0; hints = 0; solved = false; focusCell = 0; hintFlash = -1;
    closeOverlay(); buildGrid(); render();
    var d = puz.spec;
    $('brief-from').textContent = d.from; $('brief-text').textContent = d.brief;
    $('brief-len').textContent = puz.msgLen + ' letters, then decoy prose';
    $('brief-mode').textContent = d.mode === 'cols' ? 'Down each column, left to right' : 'Along each row, top to bottom';
    setMsg('Click cells to punch holes. Each cell must be exposed exactly once across the four turns.', '');
  }

  function buildGrid() {
    var g = $('grid'); g.innerHTML = ''; g.style.setProperty('--n', puz.n); g.setAttribute('data-n', puz.n);
    g.setAttribute('aria-label', puz.n + ' by ' + puz.n + ' parchment. Press a cell to punch or fill a hole.');
    for (var c = 0; c < puz.n * puz.n; c++) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cell'; b.setAttribute('role', 'gridcell'); b.dataset.c = c;
      b.addEventListener('click', onCell); b.addEventListener('focus', onFocusCell); g.appendChild(b);
    }
  }
  function onFocusCell(e) { focusCell = +e.currentTarget.dataset.c; }

  function push() { history.push(holes.slice()); if (history.length > 120) { history.shift(); } }
  function onCell(e) {
    if (solved) { return; }
    var c = +e.currentTarget.dataset.c; focusCell = c; push();
    var at = holes.indexOf(c);
    if (at >= 0) { holes.splice(at, 1); } else { holes.push(c); }
    render(); keepFocus();
  }
  function keepFocus() { var el = $('grid').children[focusCell]; if (el) { el.focus(); } }

  function render() {
    var ev = evaluate(puz, holes), n = puz.n, total = n * n, cells = $('grid').children;
    for (var c = 0; c < total; c++) {
      var el = cells[c], cl = 'cell', badge = '';
      var isHole = holes.indexOf(c) >= 0;
      if (ev.cov[c] === 0) { cl += ' gap'; } else if (ev.cov[c] > 1) { cl += ' over'; badge = 'x' + ev.cov[c]; } else { cl += ' e' + ev.turn[c]; badge = TURNS[ev.turn[c]]; }
      if (isHole) { cl += ' hole'; }
      if (c === hintFlash) { cl += ' hint'; }
      el.className = cl;
      el.innerHTML = puz.letters[c] + (badge ? '<span class="badge" aria-hidden="true">' + badge + '</span>' : '');
      el.setAttribute('aria-label', 'Row ' + (((c / n) | 0) + 1) + ' column ' + (c % n + 1) + ' letter ' + puz.letters[c] + (isHole ? ', hole' : '') + (ev.cov[c] === 0 ? ', not covered by any turn' : (ev.cov[c] > 1 ? ', covered ' + ev.cov[c] + ' times' : ', exposed on turn ' + TURNS[ev.turn[c]])));
      el.setAttribute('aria-pressed', isHole ? 'true' : 'false');
      el.tabIndex = c === focusCell ? 0 : -1;
    }
    $('hud-dispatch').textContent = (cur + 1) + '/' + DISPATCHES.length;
    $('hud-grid').textContent = n + 'x' + n;
    $('hud-holes').textContent = holes.length + '/' + (total / 4);
    $('hud-gaps').textContent = ev.gaps; $('hud-over').textContent = ev.overs;
    $('card-gaps').className = 'hud-card' + (ev.gaps && holes.length ? ' warn' : ''); $('card-over').className = 'hud-card' + (ev.overs ? ' bad' : '');
    $('hud-score').textContent = progress.total;
    var rd = $('reading'); rd.innerHTML = '';
    var pos = 0;
    ev.parts.forEach(function (part, k) {
      var blk = document.createElement('div'); blk.className = 'block b' + k; blk.innerHTML = '<small>' + TURNS[k] + '</small>';
      for (var j = 0; j < part.length; j++) {
        var s = document.createElement('span'); s.className = 'ltr' + (pos >= puz.msgLen ? ' decoy' : '') + (ev.complete && ev.valid && part[j] === puz.target[pos] ? ' ok' : ''); s.textContent = part[j]; blk.appendChild(s); pos++;
      }
      if (!part.length) { var e2 = document.createElement('span'); e2.className = 'ltr decoy'; e2.textContent = '-'; blk.appendChild(e2); }
      rd.appendChild(blk);
    });
    $('meter').style.width = Math.round(ev.match / total * 100) + '%';
    $('meter-text').textContent = ev.match + ' of ' + total + ' letters in place';
    $('seal-btn').disabled = solved; $('hint-btn').disabled = solved;
    $('undo-btn').disabled = !history.length || solved;
    return ev;
  }

  function seal() {
    if (solved) { return; }
    var ev = evaluate(puz, holes);
    if (!ev.complete) { fails++; setMsg('The grille needs ' + (puz.n * puz.n / 4) + ' holes; you have ' + holes.length + '.', 'bad'); return; }
    if (ev.gaps || ev.overs) { fails++; setMsg('The four turns must cover every cell once. ' + ev.gaps + ' uncovered and ' + ev.overs + ' covered twice or more.', 'bad'); return; }
    if (!ev.solved) { fails++; setMsg('The grille is clean, but the text it reveals is not the courier message. Try turning or flipping the mask, or move a hole.', 'bad'); return; }
    solved = true;
    var pts = score(), st = (hints === 0 && fails <= 1) ? 3 : (hints <= 1 && fails <= 3 ? 2 : 1);
    var prevBest = progress.stars[cur] || 0, prevScore = (progress.best && progress.best[cur]) || 0;
    if (!progress.best) { progress.best = []; }
    if (pts > prevScore) { progress.total += pts - prevScore; progress.best[cur] = pts; }
    progress.stars[cur] = Math.max(prevBest, st);
    progress.unlocked = Math.max(progress.unlocked, Math.min(DISPATCHES.length, cur + 2)); save();
    render(); setMsg('Sealed. The message reads: ' + puz.target.slice(0, puz.msgLen), 'good');
    var rows = '<div class="stat-list"><div class="stat-row"><span>Message</span><strong>' + puz.target.slice(0, puz.msgLen) + '</strong></div>' +
      '<div class="stat-row"><span>Failed seals</span><strong>' + fails + '</strong></div><div class="stat-row"><span>Hints used</span><strong>' + hints + '</strong></div>' +
      '<div class="stat-row"><span>Dispatch score</span><strong>' + pts + '</strong></div><div class="stat-row"><span>Rating</span>' + starsHtml(st) + '</div></div>';
    var btns = [];
    if (cur + 1 < DISPATCHES.length) { btns.push({ label: 'Next dispatch', primary: true, fn: function () { load(cur + 1); } }); }
    btns.push({ label: 'Review grille', primary: btns.length === 0, fn: closeOverlay }); btns.push({ label: 'Dispatch list', fn: showMenu });
    overlay(cur + 1 === DISPATCHES.length ? 'All dispatches sealed' : 'Dispatch sealed', puz.spec.from, rows, btns, 'good');
  }

  function transform(fn, label) {
    if (solved || !holes.length) { return; }
    push(); holes = holes.map(fn); render(); setMsg(label, ''); keepFocus();
  }
  function hint() {
    if (solved) { return; }
    var h = hintCell(puz, holes);
    if (h === null) { setMsg('Every hole of the first turn already matches the true grille.', ''); return; }
    push(); var id = orbitId(puz.n, h);
    holes = holes.filter(function (x) { return orbitId(puz.n, x) !== id; }); holes.push(h); hints++; hintFlash = h; focusCell = h;
    render(); setMsg('Hint: a hole was set in the first turn. Each hint costs 45 points.', ''); keepFocus();
    setTimeout(function () { hintFlash = -1; if (puz && !solved) { render(); } }, 2000);
  }
  function undo() { if (!history.length || solved) { return; } holes = history.pop(); render(); setMsg('Undone.', ''); keepFocus(); }
  function clearAll() { if (solved || !holes.length) { return; } push(); holes = []; render(); setMsg('Grille cleared.', ''); keepFocus(); }

  $('rot-btn').addEventListener('click', function () { transform(function (h) { return rot(puz.n, h); }, 'Mask turned a quarter-turn clockwise. This shifts which turn reads first.'); });
  $('flip-btn').addEventListener('click', function () { transform(function (h) { return mirror(puz.n, h); }, 'Mask flipped left to right.'); });
  $('undo-btn').addEventListener('click', undo); $('clear-btn').addEventListener('click', clearAll);
  $('hint-btn').addEventListener('click', hint); $('seal-btn').addEventListener('click', seal);
  $('menu-btn').addEventListener('click', showMenu); $('restart-btn').addEventListener('click', function () { load(cur); });
  function openHelp() { $('help-modal').classList.remove('hidden'); $('help-ok').focus(); }
  function closeHelp() { $('help-modal').classList.add('hidden'); keepFocus(); }
  $('help-btn').addEventListener('click', openHelp); $('help-close').addEventListener('click', closeHelp); $('help-ok').addEventListener('click', closeHelp);

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) { return; }
    var modal = !$('help-modal').classList.contains('hidden'), ov = !$('overlay').classList.contains('hidden');
    if (e.code === 'Escape') { if (modal) { closeHelp(); } else if (ov) { closeOverlay(); } return; }
    if (modal || ov) { return; }
    var onCellEl = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('cell');
    var n = puz.n, r = (focusCell / n) | 0, k = focusCell % n, moved = false;
    if (onCellEl) {
      if (e.code === 'ArrowRight' && k < n - 1) { focusCell++; moved = true; } else if (e.code === 'ArrowLeft' && k > 0) { focusCell--; moved = true; }
      else if (e.code === 'ArrowDown' && r < n - 1) { focusCell += n; moved = true; } else if (e.code === 'ArrowUp' && r > 0) { focusCell -= n; moved = true; }
      if (moved) { e.preventDefault(); render(); keepFocus(); return; }
    }
    if (e.code === 'KeyR') { $('rot-btn').click(); } else if (e.code === 'KeyF') { $('flip-btn').click(); } else if (e.code === 'KeyZ' || e.code === 'Backspace') { undo(); }
    else if (e.code === 'KeyC') { clearAll(); } else if (e.code === 'KeyS' || e.code === 'Enter' && !onCellEl) { seal(); } else if (e.code === 'KeyT') { hint(); }
    else if (e.code === 'KeyH') { openHelp(); } else if (e.code === 'KeyL') { showMenu(); }
  });

  load(0);
  showMenu();
}(typeof window !== 'undefined' ? window : globalThis));
