(() => {
  const ROWS = 5;
  const COLS = 8;
  const FREQS = [523.25, 440.0, 392.0, 329.63, 261.63];

  const LEVELS = Array.from({ length: 12 }, (_, idx) => {
    const grid = Array.from({ length: ROWS * COLS }, (__, k) => ((k + idx) % (3 + (idx % 3)) === 0 ? 1 : 0));
    return { id: idx + 1, target: grid };
  });

  const state = {
    levelIdx: 0,
    player: new Array(ROWS * COLS).fill(0),
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    match: document.getElementById('hud-match'),
    targetGrid: document.getElementById('target-grid'),
    playerGrid: document.getElementById('player-grid'),
    btnPlay: document.getElementById('btn-play'),
    btnClear: document.getElementById('btn-clear'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.player.fill(0);
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = 'Punch the Jacquard tape to match the Target Weave.';
    render();
  }

  function render() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.targetGrid.innerHTML = '';
    els.playerGrid.innerHTML = '';

    let same = 0;
    for (let i = 0; i < ROWS * COLS; i++) {
      if (state.player[i] === lv.target[i]) same++;

      const tCell = document.createElement('div');
      tCell.className = `cell${lv.target[i] ? ' active' : ''}`;
      els.targetGrid.appendChild(tCell);

      const pCell = document.createElement('div');
      pCell.className = `cell${state.player[i] ? ' active' : ''}`;
      pCell.addEventListener('click', () => {
        state.player[i] = state.player[i] ? 0 : 1;
        render();
      });
      els.playerGrid.appendChild(pCell);
    }

    const pct = Math.round((same / (ROWS * COLS)) * 100);
    els.match.textContent = `${pct}%`;
    if (pct === 100 && !state.won) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = 'Pattern 100% woven! Press Play Weave or advance.';
    }
  }

  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  els.btnPlay.addEventListener('click', () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (state.player[r * COLS + c]) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.frequency.value = FREQS[r];
          gain.gain.setValueAtTime(0.08, audioCtx.currentTime + c * 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + c * 0.12 + 0.11);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(audioCtx.currentTime + c * 0.12);
          osc.stop(audioCtx.currentTime + c * 0.12 + 0.11);
        }
      }
    }
  });

  els.btnClear.addEventListener('click', () => {
    state.player.fill(0);
    render();
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  loadLevel(0);
})();
