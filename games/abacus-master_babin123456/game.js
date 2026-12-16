(() => {
  const COLS = 7;
  const state = {
    heaven: new Array(COLS).fill(false),
    earth: new Array(COLS).fill(0),
    wave: 1,
    score: 0,
    timeLeft: 60,
    zen: false,
    target: 42,
    exprText: '14 + 28 = ?',
  };

  const els = {
    board: document.getElementById('soroban-board'),
    wave: document.getElementById('hud-wave'),
    score: document.getElementById('hud-score'),
    time: document.getElementById('hud-time'),
    val: document.getElementById('hud-val'),
    expr: document.getElementById('target-expr'),
    hint: document.getElementById('carry-hint'),
    btnMode: document.getElementById('btn-mode'),
    btnClear: document.getElementById('btn-clear'),
    btnCheck: document.getElementById('btn-check'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
  };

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
  function playClack() {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    if (!AudioC) return;
    if (!audioCtx) audioCtx = new AudioC();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(160, audioCtx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.14, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.055);
  }

  function getValue() {
    let total = 0;
    for (let c = 0; c < COLS; c++) {
      const digit = (state.heaven[c] ? 5 : 0) + state.earth[c];
      total += digit * Math.pow(10, COLS - 1 - c);
    }
    return total;
  }

  function nextProblem() {
    const maxN = Math.min(9999, 25 + state.wave * 35);
    const a = Math.floor(Math.random() * maxN) + 5;
    const b = Math.floor(Math.random() * maxN) + 3;
    const op = state.wave % 3 === 0 ? '*' : state.wave % 2 === 0 ? '-' : '+';
    if (op === '+') {
      state.target = a + b;
      state.exprText = `${a} + ${b} = ?`;
    } else if (op === '-') {
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      state.target = hi - lo;
      state.exprText = `${hi} - ${lo} = ?`;
    } else {
      const x = (a % 25) + 2;
      const y = (b % 19) + 2;
      state.target = x * y;
      state.exprText = `${x} x ${y} = ?`;
    }
    els.expr.textContent = state.exprText;
  }

  function renderBoard() {
    els.board.innerHTML = '';
    for (let c = 0; c < COLS; c++) {
      const colEl = document.createElement('div');
      colEl.className = 'soroban-col';

      const digitEl = document.createElement('div');
      digitEl.className = 'col-digit';
      digitEl.textContent = String((state.heaven[c] ? 5 : 0) + state.earth[c]);
      colEl.appendChild(digitEl);

      const hDeck = document.createElement('div');
      hDeck.className = 'heaven-deck';
      const hBead = document.createElement('button');
      hBead.type = 'button';
      hBead.className = `bead${state.heaven[c] ? ' active' : ''}`;
      hBead.title = 'Heaven bead (5)';
      hBead.addEventListener('click', () => {
        state.heaven[c] = !state.heaven[c];
        playClack();
        renderBoard();
      });
      hDeck.appendChild(hBead);
      colEl.appendChild(hDeck);

      const bar = document.createElement('div');
      bar.className = 'reckoning-bar';
      colEl.appendChild(bar);

      const eDeck = document.createElement('div');
      eDeck.className = 'earth-deck';
      for (let e = 1; e <= 4; e++) {
        const eBead = document.createElement('button');
        eBead.type = 'button';
        eBead.className = `bead${state.earth[c] >= e ? ' active' : ''}`;
        eBead.title = `Earth bead (${e})`;
        eBead.addEventListener('click', () => {
          state.earth[c] = state.earth[c] === e ? e - 1 : e;
          playClack();
          renderBoard();
        });
        eDeck.appendChild(eBead);
      }
      colEl.appendChild(eDeck);
      els.board.appendChild(colEl);
    }
    els.val.textContent = getValue().toLocaleString();
    els.wave.textContent = String(state.wave);
    els.score.textContent = String(state.score);
    els.time.textContent = state.zen ? 'ZEN' : `${state.timeLeft}s`;
  }

  els.btnClear.addEventListener('click', () => {
    state.heaven.fill(false);
    state.earth.fill(0);
    renderBoard();
  });

  els.btnCheck.addEventListener('click', () => {
    const val = getValue();
    if (val === state.target) {
      state.score += 100 * state.wave;
      state.wave += 1;
      state.timeLeft = Math.min(90, state.timeLeft + 8);
      els.hint.textContent = 'Exact match! Next arithmetic wave loaded.';
      state.heaven.fill(false);
      state.earth.fill(0);
      nextProblem();
    } else {
      const diff = state.target - val;
      els.hint.textContent = `Current Soroban is ${diff > 0 ? 'below' : 'above'} target by ${Math.abs(diff)}.`;
    }
    renderBoard();
  });

  els.btnMode.addEventListener('click', () => {
    state.zen = !state.zen;
    els.btnMode.textContent = state.zen ? 'Mode: Zen' : 'Mode: Timed';
    renderBoard();
  });

  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  setInterval(() => {
    if (!state.zen && state.timeLeft > 0) {
      state.timeLeft -= 1;
      els.time.textContent = `${state.timeLeft}s`;
      if (state.timeLeft === 0) {
        els.hint.textContent = `Time up! Final score: ${state.score}. Switch to Zen or Clear to keep playing.`;
      }
    }
  }, 1000);

  nextProblem();
  renderBoard();
})();
