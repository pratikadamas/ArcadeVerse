(() => {
  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    draft: 9.0 + i * 0.6,
    siltRate: 0.12 + i * 0.02,
  }));

  const state = {
    levelIdx: 0,
    depths: [],
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    min: document.getElementById('hud-min'),
    draft: document.getElementById('hud-draft'),
    grid: document.getElementById('channel-grid'),
    btnSail: document.getElementById('btn-sail'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.won = false;
    els.btnNext.disabled = true;
    state.depths = Array.from({ length: 16 }, (_, k) =>
      Number((lv.draft - 2.2 + ((k * 1.3 + idx) % 4)).toFixed(1))
    );
    els.status.textContent = `Clear all channel cells deeper than ${lv.draft.toFixed(1)} m.`;
    render();
  }

  function render() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.draft.textContent = `${lv.draft.toFixed(1)} m`;
    els.min.textContent = `${Math.min(...state.depths).toFixed(1)} m`;

    els.grid.innerHTML = '';
    state.depths.forEach((d, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `depth-cell ${d >= lv.draft ? 'safe' : d >= lv.draft - 1.5 ? 'warn' : 'danger'}`;
      btn.textContent = `${d.toFixed(1)}m`;
      btn.addEventListener('click', () => {
        state.depths[idx] = Math.min(18, Number((state.depths[idx] + 2.5).toFixed(1)));
        render();
      });
      els.grid.appendChild(btn);
    });
  }

  els.btnSail.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const minD = Math.min(...state.depths);
    if (minD >= lv.draft) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Channel clear (${minD.toFixed(1)} m >= ${lv.draft.toFixed(1)} m)! Ship docked safely.`;
    } else {
      els.status.textContent = `Sandbar grounding hazard! Min depth ${minD.toFixed(1)} m < ${lv.draft.toFixed(1)} m.`;
    }
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  setInterval(() => {
    if (state.won) return;
    const lv = LEVELS[state.levelIdx];
    state.depths = state.depths.map((d) => Math.max(3.0, Number((d - lv.siltRate * 0.25).toFixed(1))));
    render();
  }, 1000);

  loadLevel(0);
})();
