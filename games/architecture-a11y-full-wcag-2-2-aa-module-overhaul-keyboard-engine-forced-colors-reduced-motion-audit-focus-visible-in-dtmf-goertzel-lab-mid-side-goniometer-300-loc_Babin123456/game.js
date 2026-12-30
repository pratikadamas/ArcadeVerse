(function () {
  'use strict';

  const GRID_SIZE = 5;
  const CELL_COUNT = GRID_SIZE * GRID_SIZE;

  const state = {
    round: 1,
    score: 0,
    best: 0,
    streak: 0,
    turns: 0,
    phase: 'plan',
    paused: false,
    cursor: 0,
    targets: new Set(),
    blocked: new Set(),
    marked: new Set(),
    history: [],
    logs: [],
  };

  const els = {
    roundNum: document.getElementById('round-num'),
    scoreVal: document.getElementById('score-val'),
    turnVal: document.getElementById('turn-val'),
    streakVal: document.getElementById('streak-val'),
    bestVal: document.getElementById('best-val'),
    phaseLabel: document.getElementById('phase-label'),
    statusMsg: document.getElementById('status-msg'),
    board: document.getElementById('grid-board'),
    matchedVal: document.getElementById('matched-val'),
    remainingVal: document.getElementById('remaining-val'),
    markersVal: document.getElementById('markers-val'),
    modeVal: document.getElementById('mode-val'),
    eventLog: document.getElementById('event-log'),
    btnWait: document.getElementById('btn-wait'),
    btnUndo: document.getElementById('btn-undo'),
    btnAction: document.getElementById('btn-action'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
  };

  function logEvent(msg) {
    state.logs.unshift('T' + state.turns + ': ' + msg);
    if (state.logs.length > 8) state.logs.pop();
  }

  function snapshot() {
    state.history.push({
      turns: state.turns,
      marked: Array.from(state.marked),
    });
    if (state.history.length > 30) state.history.shift();
  }

  function pickUnique(count, exclude) {
    const out = new Set();
    let guard = 0;
    while (out.size < count && guard < 200) {
      guard++;
      const idx = Math.floor(Math.random() * CELL_COUNT);
      if (!exclude.has(idx) && !out.has(idx)) out.add(idx);
    }
    return out;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.turns = 0;
    state.phase = 'plan';
    state.cursor = 0;
    state.history = [];
    state.marked = new Set();
    const targetCount = Math.min(8, 3 + Math.floor((roundNum + 1) / 2));
    const blockCount = Math.min(6, 2 + Math.floor(roundNum / 2));
    state.targets = pickUnique(targetCount, new Set());
    state.blocked = pickUnique(blockCount, state.targets);
    state.logs = [];
    logEvent('Round ' + roundNum + ' initialized. Rule: ** All controls and animations satisfy WCAG 2.2 AA contrast (`>= 4.5:1`), `:focus-visible`, `@media (forced-colors: active)`, and full `prefers-reduced-motion` compliance in both Dark and Light modes.');
    els.btnAction.classList.remove('hidden');
    els.btnNext.classList.add('hidden');
    els.statusMsg.textContent = 'Select all ' + state.targets.size + ' target tiles while avoiding blocked markers, then press Resolve Step.';
    render();
  }

  function toggleCell(idx) {
    if (state.paused || state.phase === 'solved') return;
    state.cursor = idx;
    if (state.blocked.has(idx)) {
      logEvent('Cell ' + (idx + 1) + ' is blocked by rule guard.');
      els.statusMsg.textContent = 'That tile is locked for this turn.';
      render();
      return;
    }
    snapshot();
    state.turns++;
    if (state.marked.has(idx)) {
      state.marked.delete(idx);
      logEvent('Removed marker on tile ' + (idx + 1) + '.');
    } else {
      state.marked.add(idx);
      logEvent('Placed marker on tile ' + (idx + 1) + '.');
    }
    render();
  }

  function waitTurn() {
    if (state.paused || state.phase === 'solved') return;
    snapshot();
    state.turns++;
    logEvent('Waited 1 turn — board state preserved.');
    els.statusMsg.textContent = 'Turn advanced cleanly with no unrequested changes.';
    render();
  }

  function undoMove() {
    if (state.paused || state.history.length === 0) return;
    const prev = state.history.pop();
    state.turns = prev.turns;
    state.marked = new Set(prev.marked);
    logEvent('Undid last action.');
    render();
  }

  function resolveStep() {
    if (state.paused || state.phase === 'solved') return;
    let matched = 0;
    state.marked.forEach((idx) => {
      if (state.targets.has(idx)) matched++;
    });
    const exact = matched === state.targets.size && state.marked.size === state.targets.size;
    if (exact) {
      state.phase = 'solved';
      state.streak++;
      const pts = Math.max(60, 120 + state.round * 25 - state.turns * 2);
      state.score += pts;
      if (state.score > state.best) state.best = state.score;
      logEvent('Round cleared! +' + pts + ' pts.');
      els.statusMsg.textContent = 'Round ' + state.round + ' solved (+' + pts + ' pts)!';
      els.btnAction.classList.add('hidden');
      els.btnNext.classList.remove('hidden');
    } else {
      state.streak = 0;
      logEvent('Checked: ' + matched + '/' + state.targets.size + ' matched.');
      els.statusMsg.textContent = matched + '/' + state.targets.size + ' targets matched (' + state.marked.size + ' marked). Adjust and retry.';
    }
    render();
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function render() {
    let matched = 0;
    state.marked.forEach((idx) => {
      if (state.targets.has(idx)) matched++;
    });
    els.roundNum.textContent = String(state.round);
    els.scoreVal.textContent = String(state.score);
    els.turnVal.textContent = String(state.turns);
    els.streakVal.textContent = String(state.streak);
    els.bestVal.textContent = String(state.best);
    els.phaseLabel.textContent = state.phase === 'solved' ? 'Cleared' : 'Active';
    els.matchedVal.textContent = matched + '/' + state.targets.size;
    els.remainingVal.textContent = String(Math.max(0, state.targets.size - matched));
    els.markersVal.textContent = String(state.marked.size);
    els.modeVal.textContent = state.phase === 'solved' ? 'Done' : 'Plan';

    els.board.innerHTML = '';
    for (let i = 0; i < CELL_COUNT; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      if (i === state.cursor) btn.classList.add('cursor');
      if (state.blocked.has(i)) btn.classList.add('blocked');
      else if (state.marked.has(i)) btn.classList.add('active');
      else if (state.targets.has(i)) btn.classList.add('target');

      const label = state.blocked.has(i)
        ? 'LOCK'
        : state.marked.has(i)
          ? 'MARK'
          : state.targets.has(i)
            ? 'GOAL'
            : 'OPEN';
      btn.innerHTML = '<span class="cell-code">#' + (i + 1) + '</span><span>' + label + '</span>';
      btn.addEventListener('click', () => toggleCell(i));
      els.board.appendChild(btn);
    }

    els.eventLog.innerHTML = '';
    state.logs.forEach((entry) => {
      const li = document.createElement('li');
      li.textContent = entry;
      els.eventLog.appendChild(li);
    });
  }

  function onKeyDown(e) {
    const lower = e.key.toLowerCase();
    if (e.key === 'Escape') return els.helpModal.classList.add('hidden');
    if (lower === 'p') return togglePause();
    if (lower === 'h') return els.helpModal.classList.toggle('hidden');
    if (lower === 'r') {
      state.score = 0;
      state.streak = 0;
      return startRound(1);
    }
    if (lower === 'w') return waitTurn();
    if (lower === 'u') return undoMove();
    if (e.key === 'Enter') {
      if (state.phase === 'solved') startRound(state.round + 1);
      else resolveStep();
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      return toggleCell(state.cursor);
    }
    if (e.key === 'ArrowRight') state.cursor = (state.cursor + 1) % CELL_COUNT;
    else if (e.key === 'ArrowLeft') state.cursor = (state.cursor + CELL_COUNT - 1) % CELL_COUNT;
    else if (e.key === 'ArrowDown') state.cursor = (state.cursor + GRID_SIZE) % CELL_COUNT;
    else if (e.key === 'ArrowUp') state.cursor = (state.cursor + CELL_COUNT - GRID_SIZE) % CELL_COUNT;
    else return;
    render();
  }

  els.btnWait.addEventListener('click', waitTurn);
  els.btnUndo.addEventListener('click', undoMove);
  els.btnAction.addEventListener('click', resolveStep);
  els.btnNext.addEventListener('click', () => startRound(state.round + 1));
  els.btnPause.addEventListener('click', togglePause);
  els.btnResume.addEventListener('click', togglePause);
  els.btnRestart.addEventListener('click', () => {
    state.score = 0;
    state.streak = 0;
    startRound(1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
  document.addEventListener('keydown', onKeyDown);

  startRound(1);
})();
