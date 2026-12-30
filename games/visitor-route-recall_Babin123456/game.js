(function () {
  'use strict';

  const ROOM_NAMES = [
    'Atrium Desk', 'Bronze Hall', 'Map Alcove',
    'Fossil Wing', 'Courtyard', 'Textile Loft',
    'Lantern Room', 'Sculpture Bay', 'Clock Gallery',
  ];

  const state = {
    round: 1,
    score: 0,
    phase: 'preview',
    paused: false,
    route: [],
    entries: [],
  };

  const els = {
    roundNum: document.getElementById('round-num'),
    scoreVal: document.getElementById('score-val'),
    phaseLabel: document.getElementById('phase-label'),
    progressVal: document.getElementById('progress-val'),
    statusMsg: document.getElementById('status-msg'),
    map: document.getElementById('gallery-map'),
    log: document.getElementById('route-log'),
    btnAnonymize: document.getElementById('btn-anonymize'),
    btnUndo: document.getElementById('btn-undo'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
  };

  function buildRoute(roundNum) {
    const length = Math.min(7, 3 + Math.floor((roundNum + 1) / 2));
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, length);
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = 'preview';
    state.route = buildRoute(roundNum);
    state.entries = [];
    els.btnAnonymize.classList.remove('hidden');
    els.btnUndo.classList.add('hidden');
    els.btnNext.classList.add('hidden');
    els.statusMsg.textContent = `Memorize the ${state.route.length}-stop museum route, then click Anonymize Map.`;
    render();
  }

  function anonymizeMap() {
    if (state.phase !== 'preview' || state.paused) return;
    state.phase = 'recall';
    state.entries = [];
    els.btnAnonymize.classList.add('hidden');
    els.btnUndo.classList.remove('hidden');
    els.statusMsg.textContent = 'Layout anonymized! Visit each checkpoint in the exact original order.';
    render();
  }

  function visitRoom(roomIdx) {
    if (state.phase !== 'recall' || state.paused) return;
    const expectedIdx = state.entries.filter((e) => e.status === 'correct').length;
    const expectedRoom = state.route[expectedIdx];

    let status = 'wrong';
    let label = `Room ${roomIdx + 1}: Not on Route`;

    if (roomIdx === expectedRoom) {
      status = 'correct';
      label = `Room ${roomIdx + 1}: Step ${expectedIdx + 1} OK`;
    } else if (state.route.includes(roomIdx)) {
      status = 'out-of-seq';
      label = `Room ${roomIdx + 1}: Out of Sequence`;
    }

    state.entries.push({ roomIdx, status, label });

    if (status === 'correct') {
      const done = expectedIdx + 1;
      if (done === state.route.length) {
        state.phase = 'solved';
        const penalties = state.entries.filter((e) => e.status !== 'correct').length * 15;
        const pts = Math.max(50, 140 + state.round * 25 - penalties);
        state.score += pts;
        els.btnUndo.classList.add('hidden');
        els.btnNext.classList.remove('hidden');
        els.statusMsg.textContent = `Tour complete! All ${state.route.length} checkpoints recalled in order (+${pts} pts).`;
      } else {
        els.statusMsg.textContent = `Correct checkpoint ${done}/${state.route.length}! Select the next stop.`;
      }
    } else if (status === 'out-of-seq') {
      els.statusMsg.textContent = `Room ${roomIdx + 1} is on the route, but marked Out of Sequence. Press Backspace to undo or pick Step ${expectedIdx + 1}.`;
    } else {
      els.statusMsg.textContent = `Room ${roomIdx + 1} is not on the visitor's route.`;
    }
    render();
  }

  function undoStep() {
    if (state.phase !== 'recall' || state.paused || state.entries.length === 0) return;
    state.entries.pop();
    els.statusMsg.textContent = 'Removed last entry. Continue from the next expected checkpoint.';
    render();
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function render() {
    const correctCount = state.entries.filter((e) => e.status === 'correct').length;
    els.roundNum.textContent = String(state.round);
    els.scoreVal.textContent = String(state.score);
    els.phaseLabel.textContent = state.phase.charAt(0).toUpperCase() + state.phase.slice(1);
    els.progressVal.textContent = `${correctCount}/${state.route.length}`;

    els.map.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'room-tile';

      const routePos = state.route.indexOf(i);
      const lastEntry = state.entries.slice().reverse().find((e) => e.roomIdx === i);

      let badgeText = '';
      if (state.phase === 'preview' && routePos !== -1) {
        btn.classList.add('on-route');
        badgeText = `Stop ${routePos + 1}`;
      } else if (lastEntry) {
        btn.classList.add(lastEntry.status);
        badgeText = lastEntry.status === 'correct'
          ? 'OK'
          : lastEntry.status === 'out-of-seq'
            ? 'Out of Sequence'
            : 'Wrong';
      }

      const displayName = state.phase === 'preview' ? ROOM_NAMES[i] : 'Gallery Tile';
      btn.innerHTML = `${badgeText ? `<span class="room-step">${badgeText}</span>` : ''}<span class="room-name">${displayName}</span><span class="room-index">Key ${i + 1}</span>`;
      btn.addEventListener('click', () => visitRoom(i));
      els.map.appendChild(btn);
    }

    els.log.innerHTML = '';
    state.entries.forEach((entry) => {
      const chip = document.createElement('span');
      chip.className = `log-chip ${entry.status}`;
      chip.textContent = entry.label;
      els.log.appendChild(chip);
    });
  }

  function onKeyDown(e) {
    const lower = e.key.toLowerCase();
    if (e.key === 'Escape') return els.helpModal.classList.add('hidden');
    if (lower === 'p') return togglePause();
    if (lower === 'h') return els.helpModal.classList.toggle('hidden');
    if (lower === 'r') {
      state.score = 0;
      return startRound(1);
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      return undoStep();
    }
    if (e.key === 'Enter') {
      if (state.phase === 'preview') anonymizeMap();
      else if (state.phase === 'solved') startRound(state.round + 1);
      return;
    }
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < 9) visitRoom(idx);
  }

  els.btnAnonymize.addEventListener('click', anonymizeMap);
  els.btnUndo.addEventListener('click', undoStep);
  els.btnNext.addEventListener('click', () => startRound(state.round + 1));
  els.btnPause.addEventListener('click', togglePause);
  els.btnResume.addEventListener('click', togglePause);
  els.btnRestart.addEventListener('click', () => {
    state.score = 0;
    startRound(1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
  document.addEventListener('keydown', onKeyDown);

  startRound(1);
})();
