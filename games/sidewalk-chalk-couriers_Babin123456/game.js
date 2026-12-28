(function () {
  'use strict';

  const LEVELS = [
    {
      size: 6,
      amberBudget: 8,
      tealBudget: 8,
      amberStart: [0, 0],
      amberGoal: [5, 4],
      tealStart: [5, 0],
      tealGoal: [0, 4],
      puddles: [[2, 1], [3, 4], [1, 3]],
    },
    {
      size: 6,
      amberBudget: 9,
      tealBudget: 9,
      amberStart: [0, 1],
      amberGoal: [5, 5],
      tealStart: [4, 0],
      tealGoal: [1, 5],
      puddles: [[2, 2], [2, 3], [4, 3], [0, 4]],
    },
    {
      size: 7,
      amberBudget: 11,
      tealBudget: 11,
      amberStart: [0, 0],
      amberGoal: [6, 5],
      tealStart: [6, 0],
      tealGoal: [0, 6],
      puddles: [[1, 2], [3, 1], [3, 3], [4, 5], [5, 2]],
    },
    {
      size: 7,
      amberBudget: 12,
      tealBudget: 12,
      amberStart: [1, 0],
      amberGoal: [5, 6],
      tealStart: [6, 2],
      tealGoal: [0, 4],
      puddles: [[2, 1], [2, 4], [3, 2], [4, 4], [5, 1]],
    },
  ];

  const keyOf = (r, c) => `${r},${c}`;
  const isAdjacent = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

  const state = {
    levelIndex: 0,
    score: 0,
    activePartner: 'amber',
    paused: false,
    solved: false,
    amberTrail: [],
    tealTrail: [],
    puddleSet: new Set(),
    crossingSet: new Set(),
  };

  const els = {
    board: document.getElementById('grid-board'),
    levelNum: document.getElementById('level-num'),
    scoreVal: document.getElementById('score-val'),
    amberLeft: document.getElementById('amber-left'),
    tealLeft: document.getElementById('teal-left'),
    crossingsVal: document.getElementById('crossings-val'),
    statusMsg: document.getElementById('status-msg'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
    selectAmber: document.getElementById('select-amber'),
    selectTeal: document.getElementById('select-teal'),
    btnUndoAmber: document.getElementById('btn-undo-amber'),
    btnUndoTeal: document.getElementById('btn-undo-teal'),
    btnDispatch: document.getElementById('btn-dispatch'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
  };

  function currentLevel() {
    return LEVELS[state.levelIndex];
  }

  function loadLevel(idx) {
    state.levelIndex = idx % LEVELS.length;
    const lvl = currentLevel();
    state.amberTrail = [lvl.amberStart.slice()];
    state.tealTrail = [lvl.tealStart.slice()];
    state.puddleSet = new Set(lvl.puddles.map(([r, c]) => keyOf(r, c)));
    state.solved = false;
    state.paused = false;
    els.pauseOverlay.classList.add('hidden');
    els.btnNext.classList.add('hidden');
    els.btnDispatch.classList.remove('hidden');
    setStatus('Draw both chalk paths to their mailboxes. Crossings are marked for both partners.');
    recomputeCrossings();
    render();
  }

  function setStatus(msg) {
    els.statusMsg.textContent = msg;
  }

  function recomputeCrossings() {
    const amberKeys = new Set(state.amberTrail.map(([r, c]) => keyOf(r, c)));
    const next = new Set();
    for (const [r, c] of state.tealTrail) {
      const k = keyOf(r, c);
      if (amberKeys.has(k)) next.add(k);
    }
    state.crossingSet = next;
  }

  function getTrail(partner) {
    return partner === 'amber' ? state.amberTrail : state.tealTrail;
  }

  function getBudget(partner) {
    const lvl = currentLevel();
    return partner === 'amber' ? lvl.amberBudget : lvl.tealBudget;
  }

  function stepPartner(partner, r, c) {
    if (state.paused || state.solved) return false;
    const lvl = currentLevel();
    if (r < 0 || c < 0 || r >= lvl.size || c >= lvl.size) return false;
    if (state.puddleSet.has(keyOf(r, c))) {
      setStatus('Wet puddle ahead — chalk cannot stick there.');
      return false;
    }

    const trail = getTrail(partner);
    const head = trail[trail.length - 1];
    if (!isAdjacent(head, [r, c])) return false;

    const alreadyIdx = trail.findIndex(([tr, tc]) => tr === r && tc === c);
    if (alreadyIdx === trail.length - 2) {
      undoPartner(partner);
      return true;
    }
    if (alreadyIdx !== -1) {
      setStatus('That tile is already on this courier trail.');
      return false;
    }

    const used = trail.length - 1;
    if (used >= getBudget(partner)) {
      setStatus(`${partner === 'amber' ? 'Amber' : 'Teal'} is out of chalk. Undo a mark to reroute.`);
      return false;
    }

    trail.push([r, c]);
    recomputeCrossings();
    render();
    return true;
  }

  function undoPartner(partner) {
    if (state.paused || state.solved) return;
    const trail = getTrail(partner);
    if (trail.length <= 1) {
      setStatus(`${partner === 'amber' ? 'Amber' : 'Teal'} has no extra marks left to remove.`);
      return;
    }
    trail.pop();
    recomputeCrossings();
    setStatus(`Removed ${partner === 'amber' ? 'Amber' : 'Teal'}'s last mark. The other trail stayed intact.`);
    render();
  }

  function atGoal(trail, goal) {
    const last = trail[trail.length - 1];
    return last[0] === goal[0] && last[1] === goal[1];
  }

  function dispatchCouriers() {
    if (state.paused || state.solved) return;
    const lvl = currentLevel();
    const amberOk = atGoal(state.amberTrail, lvl.amberGoal);
    const tealOk = atGoal(state.tealTrail, lvl.tealGoal);

    if (!amberOk && !tealOk) {
      setStatus('Neither courier reaches their mailbox yet. Keep drawing both trails.');
      return;
    }
    if (!amberOk) {
      setStatus('Amber has not reached mailbox A yet.');
      return;
    }
    if (!tealOk) {
      setStatus('Teal has not reached mailbox T yet.');
      return;
    }

    state.solved = true;
    const bonus = (lvl.amberBudget - (state.amberTrail.length - 1)) * 20
      + (lvl.tealBudget - (state.tealTrail.length - 1)) * 20
      + state.crossingSet.size * 15;
    state.score += 100 + bonus;
    setStatus(`Block cleared! Both couriers delivered safely (+${100 + bonus} pts).`);
    els.btnDispatch.classList.add('hidden');
    els.btnNext.classList.remove('hidden');
    render();
  }

  function setPartner(partner) {
    state.activePartner = partner;
    els.selectAmber.classList.toggle('active', partner === 'amber');
    els.selectTeal.classList.toggle('active', partner === 'teal');
    render();
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function render() {
    const lvl = currentLevel();
    els.levelNum.textContent = String(state.levelIndex + 1);
    els.scoreVal.textContent = String(state.score);
    els.amberLeft.textContent = String(lvl.amberBudget - (state.amberTrail.length - 1));
    els.tealLeft.textContent = String(lvl.tealBudget - (state.tealTrail.length - 1));
    els.crossingsVal.textContent = String(state.crossingSet.size);

    const amberKeys = new Set(state.amberTrail.map(([r, c]) => keyOf(r, c)));
    const tealKeys = new Set(state.tealTrail.map(([r, c]) => keyOf(r, c)));
    const amberHead = state.amberTrail[state.amberTrail.length - 1];
    const tealHead = state.tealTrail[state.tealTrail.length - 1];

    els.board.style.gridTemplateColumns = `repeat(${lvl.size}, 1fr)`;
    els.board.innerHTML = '';

    for (let r = 0; r < lvl.size; r++) {
      for (let c = 0; c < lvl.size; c++) {
        const k = keyOf(r, c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-label', `Row ${r + 1}, Column ${c + 1}`);

        if (state.puddleSet.has(k)) {
          btn.classList.add('puddle');
          btn.disabled = true;
          btn.textContent = '~';
        } else {
          const inAmber = amberKeys.has(k);
          const inTeal = tealKeys.has(k);
          if (inAmber && inTeal) {
            btn.classList.add('shared-cross');
            btn.innerHTML = '<span class="badge">X</span>';
          } else if (inAmber) {
            btn.classList.add('amber-trail');
          } else if (inTeal) {
            btn.classList.add('teal-trail');
          }

          if (r === amberHead[0] && c === amberHead[1]) btn.classList.add('amber-head');
          if (r === tealHead[0] && c === tealHead[1]) btn.classList.add('teal-head');

          if (r === lvl.amberStart[0] && c === lvl.amberStart[1]) btn.textContent = 'A';
          else if (r === lvl.amberGoal[0] && c === lvl.amberGoal[1]) btn.textContent = 'A*';
          else if (r === lvl.tealStart[0] && c === lvl.tealStart[1]) btn.textContent = 'T';
          else if (r === lvl.tealGoal[0] && c === lvl.tealGoal[1]) btn.textContent = 'T*';
        }

        btn.addEventListener('click', () => stepPartner(state.activePartner, r, c));
        els.board.appendChild(btn);
      }
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && !els.helpModal.classList.contains('hidden')) {
      els.helpModal.classList.add('hidden');
      return;
    }
    const lower = e.key.toLowerCase();
    if (lower === '1') return setPartner('amber');
    if (lower === '2') return setPartner('teal');
    if (lower === 'q') return undoPartner('amber');
    if (lower === 'e') return undoPartner('teal');
    if (lower === 'p') return togglePause();
    if (lower === 'r') return loadLevel(state.levelIndex);
    if (lower === 'h') return els.helpModal.classList.toggle('hidden');
    if (e.key === 'Enter') {
      if (state.solved) loadLevel(state.levelIndex + 1);
      else dispatchCouriers();
      return;
    }

    const dirs = {
      ArrowUp: [-1, 0], w: [-1, 0],
      ArrowDown: [1, 0], s: [1, 0],
      ArrowLeft: [0, -1], a: [0, -1],
      ArrowRight: [0, 1], d: [0, 1],
    };
    const delta = dirs[e.key] || dirs[lower];
    if (delta) {
      e.preventDefault();
      const head = getTrail(state.activePartner).slice(-1)[0];
      stepPartner(state.activePartner, head[0] + delta[0], head[1] + delta[1]);
    }
  }

  els.selectAmber.addEventListener('click', () => setPartner('amber'));
  els.selectTeal.addEventListener('click', () => setPartner('teal'));
  els.btnUndoAmber.addEventListener('click', () => undoPartner('amber'));
  els.btnUndoTeal.addEventListener('click', () => undoPartner('teal'));
  els.btnDispatch.addEventListener('click', dispatchCouriers);
  els.btnNext.addEventListener('click', () => loadLevel(state.levelIndex + 1));
  els.btnPause.addEventListener('click', togglePause);
  els.btnResume.addEventListener('click', togglePause);
  els.btnRestart.addEventListener('click', () => loadLevel(state.levelIndex));
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
  document.addEventListener('keydown', onKeyDown);

  loadLevel(0);
})();
