(() => {
  const canvas = document.getElementById('hill-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    headM: 12 + i * 1.4,
    optGate: 42 + (i % 5) * 10,
    optPitch: 14 + (i % 4) * 5,
  }));

  const state = {
    levelIdx: 0,
    gate: 55,
    pitch: 18,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    head: document.getElementById('hud-head'),
    eff: document.getElementById('hud-eff'),
    mw: document.getElementById('hud-mw'),
    ctrlGate: document.getElementById('ctrl-gate'),
    ctrlPitch: document.getElementById('ctrl-pitch'),
    valGate: document.getElementById('val-gate'),
    valPitch: document.getElementById('val-pitch'),
    btnLock: document.getElementById('btn-lock'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function calcEff(gate, pitch, lv) {
    const dg = (gate - lv.optGate) / 24;
    const dp = (pitch - lv.optPitch) / 10;
    return Math.max(35, Math.round(96 * Math.exp(-(dg * dg + dp * dp))));
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `River Head: ${LEVELS[idx].headM.toFixed(1)} m. Find peak hill-chart efficiency (>= 92%).`;
    render();
  }

  els.ctrlGate.addEventListener('input', () => {
    state.gate = parseInt(els.ctrlGate.value, 10);
    els.valGate.textContent = `${state.gate}%`;
    render();
  });
  els.ctrlPitch.addEventListener('input', () => {
    state.pitch = parseInt(els.ctrlPitch.value, 10);
    els.valPitch.textContent = `${state.pitch} deg`;
    render();
  });
  els.btnLock.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const eff = calcEff(state.gate, state.pitch, lv);
    if (eff >= 92) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `On-cam locked at ${eff}% efficiency!`;
    } else {
      els.status.textContent = `Efficiency ${eff}% is below 92%. Adjust gate and blade pitch.`;
    }
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function render() {
    const lv = LEVELS[state.levelIdx];
    const eff = calcEff(state.gate, state.pitch, lv);
    const mw = Math.round(lv.headM * (state.gate / 100) * (eff / 100) * 6.5);
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.head.textContent = `${lv.headM.toFixed(1)} m`;
    els.eff.textContent = `${eff}%`;
    els.mw.textContent = `${mw} MW`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#050d12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Hill chart contours
    const optX = ((lv.optGate - 10) / 90) * (canvas.width - 80) + 40;
    const optY = canvas.height - 40 - ((lv.optPitch - 4) / 32) * (canvas.height - 80);
    for (let r = 180; r >= 30; r -= 35) {
      ctx.strokeStyle = r <= 65 ? '#34d399' : '#1e3a4c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(optX, optY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Current operating point
    const curX = ((state.gate - 10) / 90) * (canvas.width - 80) + 40;
    const curY = canvas.height - 40 - ((state.pitch - 4) / 32) * (canvas.height - 80);
    ctx.fillStyle = eff >= 92 ? '#34d399' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(curX, curY, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  loadLevel(0);
})();
