/* Neon Checkers - pure vanilla JS, fully offline. The AI is a local minimax search. */
(() => {
  'use strict';

  const CYAN = 1, MAG = -1;
  const STORE = 'neonCheckersRecords_v1';
  const NO_PROGRESS_LIMIT = 80; // plies = 40 moves each
  const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5z"/><path d="M5 21h14"/></svg>';
  const $ = id => document.getElementById(id);
  const sgn = Math.sign;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- Rules engine (pure functions) ---------- */
  // board: 64 ints. 0 empty, +1 cyan man, +2 cyan king, -1 magenta man, -2 magenta king.
  // Cyan starts at the bottom and moves up (row decreases).
  const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const kingRow = s => (s === CYAN ? 0 : 7);

  function newBoard() {
    const b = new Array(64).fill(0);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 1) b[r * 8 + c] = r < 3 ? MAG : r > 4 ? CYAN : 0;
      }
    }
    return b;
  }

  function dirsFor(p) {
    const f = sgn(p) === CYAN ? -1 : 1;
    return Math.abs(p) === 2 ? [[f, -1], [f, 1], [-f, -1], [-f, 1]] : [[f, -1], [f, 1]];
  }

  // Collects every complete jump chain starting at square i (own start square already cleared in b).
  function jumpChains(b, i, p, caps, path, out) {
    const s = sgn(p), r0 = i >> 3, c0 = i & 7;
    let found = false;
    for (const [dr, dc] of dirsFor(p)) {
      const lr = r0 + 2 * dr, lc = c0 + 2 * dc;
      if (!inB(lr, lc)) continue;
      const mid = (r0 + dr) * 8 + (c0 + dc), land = lr * 8 + lc;
      if (sgn(b[mid]) === -s && !caps.includes(mid) && b[land] === 0) {
        found = true;
        const nc = caps.concat(mid), np = path.concat(land);
        if (Math.abs(p) === 1 && lr === kingRow(s)) out.push({ from: path[0], to: land, caps: nc, path: np }); // crowning ends the turn
        else jumpChains(b, land, p, nc, np, out);
      }
    }
    if (!found && caps.length) out.push({ from: path[0], to: i, caps, path });
  }

  function getMoves(b, s) {
    const jumps = [], steps = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (sgn(p) !== s) continue;
      const t = b.slice();
      t[i] = 0;
      jumpChains(t, i, p, [], [i], jumps);
      if (!jumps.length) {
        for (const [dr, dc] of dirsFor(p)) {
          const rr = (i >> 3) + dr, cc = (i & 7) + dc;
          if (inB(rr, cc) && b[rr * 8 + cc] === 0) steps.push({ from: i, to: rr * 8 + cc, caps: [], path: [i, rr * 8 + cc] });
        }
      }
    }
    return jumps.length ? jumps : steps; // captures are mandatory
  }

  function applyMove(b, m) {
    const n = b.slice();
    let p = n[m.from];
    n[m.from] = 0;
    for (const c of m.caps) n[c] = 0;
    if (Math.abs(p) === 1 && (m.to >> 3) === kingRow(sgn(p))) p = sgn(p) * 2;
    n[m.to] = p;
    return n;
  }

  /* ---------- Local AI: negamax with alpha-beta pruning ---------- */
  function evaluate(b, s) {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p) continue;
      const q = sgn(p), r = i >> 3, c = i & 7;
      let w = Math.abs(p) === 2 ? 170 : 100;
      if (Math.abs(p) === 1) {
        const adv = q === CYAN ? 7 - r : r;
        w += adv * 4 + (adv === 0 ? 6 : 0);
      }
      w += (3.5 - Math.abs(3.5 - c)) + (3.5 - Math.abs(3.5 - r));
      v += q === s ? w : -w;
    }
    return v;
  }

  function search(b, s, depth, alpha, beta) {
    const mv = getMoves(b, s);
    if (!mv.length) return -9999 - depth; // side to move has lost
    if (depth === 0) return evaluate(b, s);
    let best = -Infinity;
    for (const m of mv) {
      const v = -search(applyMove(b, m), -s, depth - 1, -beta, -alpha);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  function chooseAI(b, level) {
    const mv = getMoves(b, MAG);
    if (level === 'easy') return mv[(Math.random() * mv.length) | 0];
    const depth = level === 'medium' ? 2 : 5;
    let best = -Infinity, pick = [];
    for (const m of mv) {
      const v = -search(applyMove(b, m), CYAN, depth - 1, -Infinity, Infinity);
      if (v > best) { best = v; pick = [m]; } else if (v === best) pick.push(m);
    }
    return pick[(Math.random() * pick.length) | 0];
  }

  /* ---------- State ---------- */
  let board, turn, mode = 'ai', level = 'medium', history, moves, sinceProgress, captured;
  let selected, legal, cur, lock, over, lastPath, kbd = false, soundOn = true, audio = null, aiTimer = null;

  const boardEl = $('board'), statusEl = $('status');
  const cells = [];
  for (let i = 0; i < 64; i++) {
    const d = document.createElement('div');
    d.dataset.i = i;
    boardEl.appendChild(d);
    cells.push(d);
  }

  /* ---------- Records (localStorage, always guarded) ---------- */
  function loadRec() {
    try {
      const r = JSON.parse(localStorage.getItem(STORE));
      if (r && typeof r === 'object') return r;
    } catch (e) { /* storage blocked or corrupted */ }
    return {};
  }
  function saveRec(r) {
    try { localStorage.setItem(STORE, JSON.stringify(r)); } catch (e) { /* ignore */ }
  }
  function showRecords() {
    const r = loadRec(), ul = $('records');
    ul.innerHTML = '';
    ['easy', 'medium', 'hard'].forEach(k => {
      const x = r[k] || { w: 0, l: 0, d: 0 };
      const li = document.createElement('li');
      li.textContent = cap(k) + ': ' + (x.w | 0) + ' W / ' + (x.l | 0) + ' L / ' + (x.d | 0) + ' D' + (x.best ? ' - fastest win ' + x.best + ' moves' : '');
      ul.appendChild(li);
    });
  }
  function recordResult(w) {
    const r = loadRec();
    const x = r[level] = Object.assign({ w: 0, l: 0, d: 0, best: 0 }, r[level]);
    if (w === CYAN) { x.w++; if (!x.best || Math.ceil(moves / 2) < x.best) x.best = Math.ceil(moves / 2); }
    else if (w === MAG) x.l++;
    else x.d++;
    saveRec(r);
  }

  /* ---------- Sound (Web Audio, no files) ---------- */
  function tone(f, d, type, v, delay) {
    if (!soundOn) return;
    try {
      if (!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + (delay || 0);
      o.type = type || 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(v || 0.06, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(audio.destination);
      o.start(t0); o.stop(t0 + d);
    } catch (e) { /* audio unavailable */ }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (aiTimer) clearTimeout(aiTimer);
        if (audio && audio.state !== 'closed') {
          try { audio.close(); } catch (_) {}
        }
        audio = null;
      }
    });
  }
  function sfx(k) {
    if (k === 'move') tone(330, 0.09, 'triangle');
    else if (k === 'select') tone(520, 0.05, 'sine', 0.04);
    else if (k === 'capture') { tone(220, 0.12, 'sawtooth', 0.05); tone(165, 0.16, 'sawtooth', 0.05, 0.08); }
    else if (k === 'king') { tone(523, 0.1, 'square', 0.04, 0.1); tone(784, 0.16, 'square', 0.04, 0.2); }
    else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, i * 0.12));
    else if (k === 'lose') { tone(196, 0.3, 'sawtooth', 0.05); tone(147, 0.4, 'sawtooth', 0.05, 0.2); }
  }

  /* ---------- Rendering ---------- */
  const humanCanAct = () => !over && !lock && !(mode === 'ai' && turn === MAG);
  const sq = i => 'ABCDEFGH'[i & 7] + (8 - (i >> 3));

  function render() {
    const dest = new Set(selected >= 0 ? legal.filter(m => m.from === selected).map(m => m.to) : []);
    const mustTake = humanCanAct() && legal.length && legal[0].caps.length;
    const must = new Set(mustTake ? legal.map(m => m.from) : []);
    const last = new Set(lastPath);
    for (let i = 0; i < 64; i++) {
      const p = board[i], king = Math.abs(p) === 2;
      let cls = 'cell ' + (((i >> 3) + (i & 7)) % 2 ? 'play' : 'void');
      if (i === selected) cls += ' sel';
      if (dest.has(i)) cls += ' dest';
      if (last.has(i)) cls += ' last';
      if (must.has(i)) cls += ' must';
      if (kbd && i === cur) cls += ' cur';
      cells[i].className = cls;
      cells[i].innerHTML = p ? '<div class="piece ' + (p > 0 ? 'cy' : 'mg') + (king ? ' king' : '') + '">' + (king ? CROWN : '') + '</div>' : '';
      cells[i].setAttribute('aria-label', sq(i) + (p ? ', ' + (p > 0 ? 'cyan' : 'magenta') + (king ? ' king' : ' piece') : ''));
    }
    const left = { [CYAN]: 0, [MAG]: 0 };
    board.forEach(p => { if (p) left[sgn(p)]++; });
    $('left-c').textContent = left[CYAN]; $('left-m').textContent = left[MAG];
    $('cap-c').textContent = captured[CYAN]; $('cap-m').textContent = captured[MAG];
    $('nm-c').textContent = mode === 'ai' ? 'You' : 'Cyan';
    $('nm-m').textContent = mode === 'ai' ? 'AI ' + cap(level) : 'Magenta';
    $('chip-c').classList.toggle('on', !over && turn === CYAN);
    $('chip-m').classList.toggle('on', !over && turn === MAG);
    $('moves').textContent = moves;
    $('btn-undo').disabled = lock || !history.length;
    if (!over) {
      let t;
      if (mode === 'ai') t = turn === MAG ? 'AI is thinking...' : 'Your move';
      else t = (turn === CYAN ? 'Cyan' : 'Magenta') + ' to move';
      if (humanCanAct() && mustTake) t += ' - capture required';
      statusEl.textContent = t;
    }
  }
  const flash = t => { statusEl.textContent = t; };

  /* ---------- Game flow ---------- */
  function reset() {
    clearTimeout(aiTimer);
    board = newBoard(); turn = CYAN; history = []; moves = 0; sinceProgress = 0;
    captured = { [CYAN]: 0, [MAG]: 0 };
    selected = -1; lastPath = []; over = false; lock = false; cur = 40;
    legal = getMoves(board, turn);
    render();
  }

  function play(m) {
    history.push({ board: board.slice(), turn, moves, sinceProgress, cap: Object.assign({}, captured), last: lastPath.slice() });
    const before = board[m.from];
    board = applyMove(board, m);
    const crowned = Math.abs(before) === 1 && Math.abs(board[m.to]) === 2;
    moves++;
    captured[turn] += m.caps.length;
    sinceProgress = m.caps.length || crowned ? 0 : sinceProgress + 1;
    lastPath = m.path; selected = -1; cur = m.to;
    sfx(m.caps.length ? 'capture' : 'move');
    if (crowned) sfx('king');
    const mover = turn;
    turn = -turn;
    legal = getMoves(board, turn);
    if (!legal.length) return finish(mover);
    if (sinceProgress >= NO_PROGRESS_LIMIT) return finish(0);
    if (mode === 'ai' && turn === MAG) {
      lock = true; render();
      aiTimer = setTimeout(() => { const mv = chooseAI(board, level); lock = false; play(mv); }, 450);
    } else render();
  }

  function finish(w) {
    over = true; legal = []; selected = -1; lock = false;
    render();
    let title, text;
    if (w === 0) { title = 'Draw'; text = 'No capture or crowning in 40 moves each.'; }
    else if (mode === 'ai') { title = w === CYAN ? 'You win' : 'AI wins'; text = (w === CYAN ? 'Magenta' : 'Cyan') + ' has no legal move left.'; }
    else { title = (w === CYAN ? 'Cyan' : 'Magenta') + ' wins'; text = (w === CYAN ? 'Magenta' : 'Cyan') + ' has no legal move left.'; }
    text += ' Total moves: ' + moves + '.';
    $('over-title').textContent = title; $('over-text').textContent = text;
    statusEl.textContent = title + '.';
    if (mode === 'ai') { recordResult(w); sfx(w === CYAN ? 'win' : 'lose'); }
    else if (w) sfx('win');
    setTimeout(() => { if (over) showOverlay('ov-over'); }, 700);
  }

  function undo() {
    if (lock || !history.length) return;
    let s;
    do {
      s = history.pop();
      board = s.board; turn = s.turn; moves = s.moves; sinceProgress = s.sinceProgress; captured = s.cap; lastPath = s.last;
    } while (mode === 'ai' && turn !== CYAN && history.length);
    over = false; selected = -1; legal = getMoves(board, turn);
    showOverlay(null);
    render();
  }

  function onCell(i) {
    if (!humanCanAct()) return;
    cur = i;
    let msg = '';
    if (selected >= 0) {
      const m = legal.find(x => x.from === selected && x.to === i);
      if (m) return play(m);
    }
    if (sgn(board[i]) === turn) {
      if (legal.some(x => x.from === i)) { selected = i; sfx('select'); }
      else {
        selected = -1;
        msg = legal.length && legal[0].caps.length ? 'A capture is required with another piece.' : 'That piece has no moves.';
      }
    } else selected = -1;
    render();
    if (msg) flash(msg);
  }

  /* ---------- Overlays and input ---------- */
  function showOverlay(id) {
    ['ov-menu', 'ov-help', 'ov-over'].forEach(o => { $(o).hidden = o !== id; });
    if (id === 'ov-menu') { showRecords(); $('btn-resume').hidden = over || !history.length; }
    if (id) { const b = $(id).querySelector('button:not([hidden])'); if (b) b.focus(); }
  }
  const openOverlay = () => ['ov-menu', 'ov-help', 'ov-over'].some(o => !$(o).hidden);

  function startGame(m, l) { mode = m; level = l; showOverlay(null); reset(); }

  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => startGame(b.dataset.mode, b.dataset.level || level)));
  $('btn-resume').addEventListener('click', () => showOverlay(null));
  $('btn-help').addEventListener('click', () => showOverlay('ov-help'));
  $('btn-help2').addEventListener('click', () => showOverlay('ov-help'));
  $('btn-help-close').addEventListener('click', () => showOverlay(over ? 'ov-over' : (history.length ? null : 'ov-menu')));
  $('btn-menu').addEventListener('click', () => showOverlay('ov-menu'));
  $('btn-restart').addEventListener('click', () => reset());
  $('btn-again').addEventListener('click', () => { showOverlay(null); reset(); });
  $('btn-over-undo').addEventListener('click', undo);
  $('btn-over-menu').addEventListener('click', () => showOverlay('ov-menu'));
  $('btn-undo').addEventListener('click', undo);
  $('btn-sound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('btn-sound').classList.toggle('muted', !soundOn);
    if (soundOn) sfx('select');
  });

  boardEl.addEventListener('pointerdown', e => {
    const c = e.target.closest ? e.target.closest('.cell') : null;
    if (!c) return;
    kbd = false;
    onCell(+c.dataset.i);
  });

  document.addEventListener('keydown', e => {
    const k = e.key;
    if (openOverlay()) {
      if (k === 'Escape' && !$('ov-help').hidden) $('btn-help-close').click();
      return;
    }
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (step) {
      e.preventDefault(); kbd = true;
      cur = Math.max(0, Math.min(7, (cur >> 3) + step[0])) * 8 + Math.max(0, Math.min(7, (cur & 7) + step[1]));
      render();
    } else if (k === 'Enter' || k === ' ') {
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault(); kbd = true; onCell(cur);
    } else if (k === 'u' || k === 'U') undo();
    else if (k === 'r' || k === 'R') reset();
    else if (k === 'h' || k === 'H') showOverlay('ov-help');
    else if (k === 'Escape') { selected = -1; render(); }
  });

  reset();
  showOverlay('ov-menu');
})();
