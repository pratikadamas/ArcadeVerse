(() => {
  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetTemp: 74 + i * 2.5,
  }));

  const state = { levelIdx: 0, heat: 55, cool: 60, won: false };

  const els = {
    level: document.getElementById('hud-level'),
    temp: document.getElementById('hud-temp'),
    pur: document.getElementById('hud-pur'),
    ctrlHeat: document.getElementById('ctrl-heat'),
    ctrlCool: document.getElementById('ctrl-cool'),
    valHeat: document.getElementById('val-heat'),
    valCool: document.getElementById('val-cool'),
    btnHearts: document.getElementById('btn-hearts'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function calcTemp() {
    return 45 + state.heat * 0.72 - state.cool * 0.18;
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Run ${idx + 1}: Target heart cut at ${LEVELS[idx].targetTemp.toFixed(1)} C.`;
    render();
  }

  function render() {
    const lv = LEVELS[state.levelIdx];
    const t = calcTemp();
    const pur = Math.max(0, Math.round(100 - Math.abs(t - lv.targetTemp) * 6));
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.temp.textContent = `${t.toFixed(1)} C`;
    els.pur.textContent = `${pur}%`;
  }

  els.ctrlHeat.addEventListener('input', () => {
    state.heat = parseInt(els.ctrlHeat.value, 10);
    els.valHeat.textContent = `${state.heat}%`;
    render();
  });
  els.ctrlCool.addEventListener('input', () => {
    state.cool = parseInt(els.ctrlCool.value, 10);
    els.valCool.textContent = `${state.cool}%`;
    render();
  });
  els.btnHearts.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const t = calcTemp();
    if (Math.abs(t - lv.targetTemp) <= 2.0) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Pure heart fraction isolated at ${t.toFixed(1)} C!`;
    } else {
      els.status.textContent = `Off-cut (${t.toFixed(1)} C). Target is ${lv.targetTemp.toFixed(1)} C.`;
    }
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  loadLevel(0);
})();
