(() => {
  const HEADLINES = [
    'EXTRA', 'PRESS', 'STEAM', 'METRO', 'HARBOR', 'SIGNAL',
    'CHRONO', 'FOUNDRY', 'TELEGRAPH', 'DISPATCH', 'CHRONICLE', 'GAZETTE',
  ];

  const state = {
    levelIdx: 0,
    chase: [],
    ink: 65,
    press: 70,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    qual: document.getElementById('hud-qual'),
    target: document.getElementById('target-headline'),
    chaseRow: document.getElementById('chase-row'),
    trayRow: document.getElementById('tray-row'),
    ctrlInk: document.getElementById('ctrl-ink'),
    ctrlPress: document.getElementById('ctrl-press'),
    valInk: document.getElementById('val-ink'),
    valPress: document.getElementById('val-press'),
    btnPrint: document.getElementById('btn-print'),
    btnClear: document.getElementById('btn-clear'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.chase = [];
    state.won = false;
    els.btnNext.disabled = true;
    els.level.textContent = `${idx + 1} / ${HEADLINES.length}`;
    els.target.textContent = HEADLINES[idx];
    els.qual.textContent = '0%';
    els.status.textContent = 'Set the mirrored type in reverse order, then Pull Press.';
    render();
  }

  function render() {
    const word = HEADLINES[state.levelIdx];
    els.chaseRow.innerHTML = '';
    state.chase.forEach((ch, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'type-block mirrored';
      b.textContent = ch;
      b.addEventListener('click', () => {
        state.chase.splice(idx, 1);
        render();
      });
      els.chaseRow.appendChild(b);
    });

    els.trayRow.innerHTML = '';
    const unique = Array.from(new Set(word.split(''))).sort();
    unique.forEach((ch) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'type-block';
      b.textContent = ch;
      b.addEventListener('click', () => {
        if (state.chase.length < word.length) {
          state.chase.push(ch);
          render();
        }
      });
      els.trayRow.appendChild(b);
    });
  }

  els.ctrlInk.addEventListener('input', () => {
    state.ink = parseInt(els.ctrlInk.value, 10);
    els.valInk.textContent = `${state.ink}%`;
  });
  els.ctrlPress.addEventListener('input', () => {
    state.press = parseInt(els.ctrlPress.value, 10);
    els.valPress.textContent = `${state.press}%`;
  });
  els.btnClear.addEventListener('click', () => {
    state.chase = [];
    render();
  });
  els.btnPrint.addEventListener('click', () => {
    const word = HEADLINES[state.levelIdx];
    const expected = word.split('').reverse().join('');
    const typed = state.chase.join('');
    if (typed !== expected) {
      els.status.textContent = `Chase reads "${typed.split('').reverse().join('')}" — compose "${word}" in reverse!`;
      return;
    }
    const inkScore = 100 - Math.abs(state.ink - 70) * 1.8;
    const pressScore = 100 - Math.abs(state.press - 73) * 1.8;
    const qual = Math.max(0, Math.round((inkScore + pressScore) / 2));
    els.qual.textContent = `${qual}%`;
    if (qual >= 82) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= HEADLINES.length - 1;
      els.status.textContent = `Crisp broadsheet printed (${qual}% quality)!`;
    } else {
      els.status.textContent = `Print quality ${qual}% — tune ink near 70% and pressure near 73%.`;
    }
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < HEADLINES.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  loadLevel(0);
})();
