(function () {
  'use strict';

  const NODES = [
    { id: 0, label: 'Wing North', color: 'amber', key: '1' },
    { id: 1, label: 'Center Arch', color: 'coral', key: '2' },
    { id: 2, label: 'Fly Loft', color: 'sky', key: '3' },
    { id: 3, label: 'Pit Left', color: 'mint', key: '4' },
    { id: 4, label: 'Apron Cross', color: 'violet', key: '5' },
    { id: 5, label: 'Pit Right', color: 'gold', key: '6' },
  ];

  const state = {
    round: 1,
    score: 0,
    phase: 'ready',
    paused: false,
    sequence: [],
    stepIndex: 0,
    stepMatched: new Set(),
    litSet: new Set(),
    wrongNode: null,
    timerId: null,
  };

  const els = {
    roundNum: document.getElementById('round-num'),
    scoreVal: document.getElementById('score-val'),
    stepVal: document.getElementById('step-val'),
    phaseLabel: document.getElementById('phase-label'),
    statusMsg: document.getElementById('status-msg'),
    grid: document.getElementById('stage-grid'),
    btnPlay: document.getElementById('btn-play'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
  };

  function clearTimer() {
    if (state.timerId !== null) {
      clearTimeout(state.timerId);
      state.timerId = null;
    }
  }

  function buildSequence(roundNum) {
    const steps = [];
    const total = Math.min(7, 3 + Math.floor((roundNum + 1) / 2));
    for (let i = 0; i < total; i++) {
      const simultaneous = i === 1 || (roundNum >= 2 && Math.random() < 0.45);
      const a = Math.floor(Math.random() * NODES.length);
      if (simultaneous) {
        let b = Math.floor(Math.random() * NODES.length);
        while (b === a) b = Math.floor(Math.random() * NODES.length);
        steps.push([a, b]);
      } else {
        steps.push([a]);
      }
    }
    return steps;
  }

  function startRound(roundNum) {
    clearTimer();
    state.round = roundNum;
    state.sequence = buildSequence(roundNum);
    state.stepIndex = 0;
    state.stepMatched = new Set();
    state.litSet = new Set();
    state.wrongNode = null;
    state.phase = 'ready';
    els.btnPlay.classList.remove('hidden');
    els.btnNext.classList.add('hidden');
    els.statusMsg.textContent = `Cue Sheet ${roundNum} ready (${state.sequence.length} steps). Simultaneous flashes accept either order.`;
    render();
  }

  function playCue() {
    if (state.paused || state.phase === 'playing') return;
    clearTimer();
    state.phase = 'playing';
    state.stepIndex = 0;
    state.stepMatched = new Set();
    state.wrongNode = null;
    els.btnPlay.classList.add('hidden');
    els.statusMsg.textContent = 'Watch closely...';
    render();

    let idx = 0;
    function flashNext() {
      if (state.paused) return;
      if (idx >= state.sequence.length) {
        state.litSet = new Set();
        state.phase = 'input';
        els.statusMsg.textContent = 'Your turn! Replay each step (simultaneous pairs may be entered in either order).';
        render();
        return;
      }

      const step = state.sequence[idx];
      state.litSet = new Set(step);
      render();

      state.timerId = setTimeout(() => {
        state.litSet = new Set();
        render();
        idx++;
        state.timerId = setTimeout(flashNext, 340);
      }, 680);
    }

    flashNext();
  }

  function handleNodeInput(nodeId) {
    if (state.paused || state.phase !== 'input') return;
    const expected = state.sequence[state.stepIndex];
    if (!expected.includes(nodeId) || state.stepMatched.has(nodeId)) {
      state.wrongNode = nodeId;
      state.phase = 'ready';
      els.btnPlay.classList.remove('hidden');
      els.statusMsg.textContent = 'Wrong crossing! Click Play Cue to replay the sequence.';
      render();
      return;
    }

    state.stepMatched.add(nodeId);
    state.litSet = new Set([nodeId]);
    render();
    setTimeout(() => {
      if (state.phase !== 'input') return;
      state.litSet.delete(nodeId);
      render();
    }, 180);

    if (state.stepMatched.size === expected.length) {
      state.stepIndex++;
      state.stepMatched = new Set();
      if (state.stepIndex >= state.sequence.length) {
        state.phase = 'solved';
        const pts = 100 + state.sequence.length * 25;
        state.score += pts;
        els.btnNext.classList.remove('hidden');
        els.statusMsg.textContent = `Cue Sheet ${state.round} cleared (+${pts} pts)!`;
      } else {
        els.statusMsg.textContent = `Step matched! ${state.sequence.length - state.stepIndex} remaining.`;
      }
      render();
    } else {
      els.statusMsg.textContent = 'Pair half matched — enter the other simultaneous light!';
    }
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function render() {
    els.roundNum.textContent = String(state.round);
    els.scoreVal.textContent = String(state.score);
    els.stepVal.textContent = `${state.stepIndex}/${state.sequence.length}`;
    els.phaseLabel.textContent = state.phase.charAt(0).toUpperCase() + state.phase.slice(1);

    els.grid.innerHTML = '';
    for (const node of NODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cue-pad';
      btn.dataset.color = node.color;
      if (state.litSet.has(node.id)) btn.classList.add('lit');
      if (state.stepMatched.has(node.id)) btn.classList.add('picked');
      if (state.wrongNode === node.id) btn.classList.add('wrong');
      btn.innerHTML = `<span class="lamp"></span><span>${node.label}</span><span class="cue-key">Key ${node.key}</span>`;
      btn.addEventListener('click', () => handleNodeInput(node.id));
      els.grid.appendChild(btn);
    }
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
    if (e.key === 'Enter') {
      if (state.phase === 'solved') startRound(state.round + 1);
      else playCue();
      return;
    }
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < NODES.length) handleNodeInput(idx);
  }

  els.btnPlay.addEventListener('click', playCue);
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
