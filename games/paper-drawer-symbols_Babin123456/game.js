(function () {
  'use strict';

  const SYMBOLS = ['EMPTY', 'TRI', 'RING', 'WAVE', 'LEAF', 'PLUS'];
  const LABELS = {
    EMPTY: 'Empty',
    TRI: 'Triangle',
    RING: 'Ring',
    WAVE: 'Wave',
    LEAF: 'Leaf',
    PLUS: 'Plus',
  };
  const DRAWER_NAMES = ['Top Drawer', 'Middle Drawer', 'Bottom Drawer'];
  const SLOT_COUNT = 4;

  const state = {
    round: 1,
    score: 0,
    phase: 'inspect',
    paused: false,
    activeDrawer: 0,
    activeSlot: 0,
    activeSymbol: 'TRI',
    originals: [],
    rotatedTargets: [],
    offsets: [0, 0, 0],
    playerLists: [],
    feedback: null,
  };

  const els = {
    roundNum: document.getElementById('round-num'),
    scoreVal: document.getElementById('score-val'),
    phaseLabel: document.getElementById('phase-label'),
    rotationsVal: document.getElementById('rotations-val'),
    statusMsg: document.getElementById('status-msg'),
    drawersGrid: document.getElementById('drawers-grid'),
    palette: document.getElementById('symbol-palette'),
    btnRotate: document.getElementById('btn-rotate'),
    btnCheck: document.getElementById('btn-check'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
  };

  function rotateList(arr, shift) {
    const n = arr.length;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const target = (i + shift + n * 4) % n;
      out[target] = arr[i];
    }
    return out;
  }

  function randomDrawerList(forceEmpty) {
    const list = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const pick = SYMBOLS[1 + Math.floor(Math.random() * (SYMBOLS.length - 1))];
      list.push(pick);
    }
    const emptyCount = forceEmpty ? 2 : 1;
    for (let e = 0; e < emptyCount; e++) {
      const idx = Math.floor(Math.random() * SLOT_COUNT);
      list[idx] = 'EMPTY';
    }
    return list;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = 'inspect';
    state.feedback = null;
    state.activeDrawer = 0;
    state.activeSlot = 0;

    state.originals = [
      randomDrawerList(roundNum % 2 === 1),
      randomDrawerList(false),
      randomDrawerList(true),
    ];

    state.offsets = [0, 1, 2].map(() => {
      const choices = [-2, -1, 1, 2];
      return choices[Math.floor(Math.random() * choices.length)];
    });

    state.rotatedTargets = state.originals.map((list, idx) => rotateList(list, state.offsets[idx]));
    state.playerLists = [0, 1, 2].map(() => new Array(SLOT_COUNT).fill('EMPTY'));

    els.btnRotate.classList.remove('hidden');
    els.btnCheck.classList.add('hidden');
    els.btnNext.classList.add('hidden');
    els.statusMsg.textContent = 'Memorize all three drawer lists — empty slots are real clues. Then click Rotate Drawers.';
    render();
  }

  function rotateDrawers() {
    if (state.phase !== 'inspect' || state.paused) return;
    state.phase = 'restore';
    state.feedback = null;
    state.playerLists = [0, 1, 2].map(() => new Array(SLOT_COUNT).fill('EMPTY'));
    els.btnRotate.classList.add('hidden');
    els.btnCheck.classList.remove('hidden');
    els.statusMsg.textContent = 'Each drawer rotated separately. Restore every rotated list using the badge offset.';
    render();
  }

  function checkLists() {
    if (state.phase !== 'restore' || state.paused) return;
    let totalCorrect = 0;
    const totalSlots = 3 * SLOT_COUNT;
    const feedback = [];

    for (let d = 0; d < 3; d++) {
      const row = [];
      for (let s = 0; s < SLOT_COUNT; s++) {
        const ok = state.playerLists[d][s] === state.rotatedTargets[d][s];
        if (ok) totalCorrect++;
        row.push(ok);
      }
      feedback.push(row);
    }

    state.feedback = feedback;
    if (totalCorrect === totalSlots) {
      state.phase = 'solved';
      const pts = 120 + state.round * 20;
      state.score += pts;
      els.btnCheck.classList.add('hidden');
      els.btnNext.classList.remove('hidden');
      els.statusMsg.textContent = `All three drawers restored accurately (+${pts} pts)! Empty clues matched cleanly.`;
    } else {
      els.statusMsg.textContent = `${totalCorrect}/${totalSlots} slots match. Adjust highlighted red slots and check again.`;
    }
    render();
  }

  function stampSlot(d, s, symbol) {
    if (state.phase !== 'restore' || state.paused) return;
    state.activeDrawer = d;
    state.activeSlot = s;
    state.playerLists[d][s] = symbol;
    state.feedback = null;
    render();
  }

  function formatOffset(offset) {
    return offset > 0 ? `+${offset} Right` : `${offset} Left`;
  }

  function renderPalette() {
    els.palette.innerHTML = '';
    for (const sym of SYMBOLS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sym-btn';
      if (state.activeSymbol === sym) btn.classList.add('active');
      btn.textContent = LABELS[sym];
      btn.addEventListener('click', () => {
        state.activeSymbol = sym;
        if (state.phase === 'restore') {
          stampSlot(state.activeDrawer, state.activeSlot, sym);
        } else {
          renderPalette();
        }
      });
      els.palette.appendChild(btn);
    }
  }

  function render() {
    els.roundNum.textContent = String(state.round);
    els.scoreVal.textContent = String(state.score);
    els.phaseLabel.textContent = state.phase === 'inspect' ? 'Inspect' : state.phase === 'restore' ? 'Restore' : 'Solved';
    els.rotationsVal.textContent = state.phase === 'inspect' ? '0' : '3';

    els.drawersGrid.innerHTML = '';
    for (let d = 0; d < 3; d++) {
      const box = document.createElement('article');
      box.className = 'drawer-box';
      if (state.activeDrawer === d && state.phase === 'restore') box.classList.add('active');

      const head = document.createElement('div');
      head.className = 'drawer-head';
      head.innerHTML = `<span class="drawer-title">${DRAWER_NAMES[d]}</span><span class="drawer-offset">${
        state.phase === 'inspect' ? 'Original Order' : formatOffset(state.offsets[d])
      }</span>`;
      box.appendChild(head);

      const row = document.createElement('div');
      row.className = 'slots-row';
      const list = state.phase === 'inspect' ? state.originals[d] : state.playerLists[d];

      for (let s = 0; s < SLOT_COUNT; s++) {
        const sym = list[s];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slot-btn';
        if (sym === 'EMPTY') btn.classList.add('empty');
        if (state.phase === 'restore' && state.activeDrawer === d && state.activeSlot === s) {
          btn.classList.add('selected');
        }
        if (state.feedback) {
          btn.classList.add(state.feedback[d][s] ? 'correct' : 'wrong');
        }
        btn.innerHTML = `<span class="slot-index">#${s + 1}</span><span>${LABELS[sym]}</span>`;
        btn.addEventListener('click', () => {
          state.activeDrawer = d;
          state.activeSlot = s;
          if (state.phase === 'restore') {
            stampSlot(d, s, state.activeSymbol);
          } else {
            render();
          }
        });
        row.appendChild(btn);
      }

      box.appendChild(row);
      els.drawersGrid.appendChild(box);
    }

    renderPalette();
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function onKeyDown(e) {
    const lower = e.key.toLowerCase();
    if (e.key === 'Escape') return els.helpModal.classList.add('hidden');
    if (lower === 'p') return togglePause();
    if (lower === 'h') return els.helpModal.classList.toggle('hidden');
    if (lower === 'r') return startRound(1);
    if (e.key === 'Enter') {
      if (state.phase === 'inspect') rotateDrawers();
      else if (state.phase === 'restore') checkLists();
      else startRound(state.round + 1);
      return;
    }
    if (state.phase !== 'restore' || state.paused) return;
    if (['1', '2', '3'].includes(e.key)) {
      state.activeDrawer = Number(e.key) - 1;
      render();
    } else if (e.key === 'ArrowLeft') {
      state.activeSlot = (state.activeSlot + SLOT_COUNT - 1) % SLOT_COUNT;
      render();
    } else if (e.key === 'ArrowRight') {
      state.activeSlot = (state.activeSlot + 1) % SLOT_COUNT;
      render();
    } else if (e.key === ' ') {
      e.preventDefault();
      stampSlot(state.activeDrawer, state.activeSlot, state.activeSymbol);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      stampSlot(state.activeDrawer, state.activeSlot, 'EMPTY');
    }
  }

  els.btnRotate.addEventListener('click', rotateDrawers);
  els.btnCheck.addEventListener('click', checkLists);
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
