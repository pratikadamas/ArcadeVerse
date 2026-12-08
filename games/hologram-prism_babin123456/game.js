(() => {
  const canvas = document.getElementById('fringe-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetPath: (140 + i * 47) % 633,
    targetTilt: ((i % 5) - 2) * 0.4,
  }));

  const state = {
    levelIdx: 0,
    pathNm: 0,
    tilt: 2.0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    contrast: document.getElementById('hud-contrast'),
    ctrlPa: document.getElementById('ctrl-pa'),
    ctrlTilt: document.getElementById('ctrl-tilt'),
    valPa: document.getElementById('val-pa'),
    valTilt: document.getElementById('val-tilt'),
    btnLock: document.getElementById('btn-lock'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = 'Align piezo path and mirror tilt to maximize detector contrast.';
    render();
  }

  function getContrast() {
    const lv = LEVELS[state.levelIdx];
    const phaseDiff = ((state.pathNm - lv.targetPath) / 633) * Math.PI * 2;
    const phaseScore = 0.5 * (1 + Math.cos(phaseDiff));
    const tiltScore = Math.exp(-Math.pow((state.tilt - lv.targetTilt) / 1.2, 2));
    return Math.round(phaseScore * tiltScore * 100);
  }

  els.ctrlPa.addEventListener('input', () => {
    state.pathNm = parseInt(els.ctrlPa.value, 10);
    els.valPa.textContent = `${state.pathNm} nm`;
    render();
  });
  els.ctrlTilt.addEventListener('input', () => {
    state.tilt = parseFloat(els.ctrlTilt.value);
    els.valTilt.textContent = state.tilt.toFixed(1);
    render();
  });
  els.btnLock.addEventListener('click', () => {
    const c = getContrast();
    if (c >= 90) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Interferometer locked at ${c}% constructive contrast!`;
    } else {
      els.status.textContent = `Contrast ${c}% is below 90%. Fine-tune path and tilt.`;
    }
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function render() {
    const lv = LEVELS[state.levelIdx];
    const contrast = getContrast();
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.contrast.textContent = `${contrast}%`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#07050c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const tiltOffset = (state.tilt - lv.targetTilt) * 18;
    const phaseShift = ((state.pathNm - lv.targetPath) / 633) * Math.PI * 2;

    for (let r = 180; r >= 10; r -= 14) {
      const intensity = 0.5 * (1 + Math.cos((r / 28) + phaseShift));
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.15 + intensity * 0.75})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx + tiltOffset, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  loadLevel(0);
})();
