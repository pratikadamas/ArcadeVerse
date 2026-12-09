(() => {
  const canvas = document.getElementById('scope-canvas');
  const ctx = canvas.getContext('2d');
  const K = 1670;

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetMHz: Number((8.0 + i * 0.65).toFixed(2)),
    tolMHz: 0.04,
  }));

  const state = {
    levelIdx: 0,
    thicknessUm: 220,
    won: false,
    overshot: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    thick: document.getElementById('hud-thick'),
    freq: document.getElementById('hud-freq'),
    target: document.getElementById('hud-target'),
    ctrlGrit: document.getElementById('ctrl-grit'),
    btnLap: document.getElementById('btn-lap'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function freqMHz() {
    return K / state.thicknessUm;
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.thicknessUm = Number(((K / lv.targetMHz) + 28).toFixed(2));
    state.won = false;
    state.overshot = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Lap wafer to ${lv.targetMHz.toFixed(2)} +/- ${lv.tolMHz} MHz.`;
  }

  els.btnLap.addEventListener('click', () => {
    if (state.won || state.overshot) return;
    const grit = parseFloat(els.ctrlGrit.value);
    state.thicknessUm = Math.max(40, Number((state.thicknessUm - grit).toFixed(2)));
    const lv = LEVELS[state.levelIdx];
    const f = freqMHz();
    if (Math.abs(f - lv.targetMHz) <= lv.tolMHz) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Crystal locked at ${f.toFixed(3)} MHz!`;
    } else if (f > lv.targetMHz + lv.tolMHz) {
      state.overshot = true;
      els.status.textContent = `Overshot (${f.toFixed(2)} MHz)! Blank scrapped — click New Blank.`;
    }
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function draw(now) {
    const lv = LEVELS[state.levelIdx];
    const f = freqMHz();
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.thick.textContent = `${state.thicknessUm.toFixed(2)} um`;
    els.freq.textContent = `${f.toFixed(2)} MHz`;
    els.target.textContent = `${lv.targetMHz.toFixed(2)} MHz`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Lissajous scope
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const ratio = f / lv.targetMHz;
    const phase = now * 0.002;
    ctx.strokeStyle = state.won ? '#34d399' : state.overshot ? '#ef4444' : '#a78bfa';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let t = 0; t <= Math.PI * 2; t += 0.03) {
      const x = cx + Math.sin(t * 3 + phase) * 160;
      const y = cy + Math.sin(t * 3 * ratio) * 140;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    requestAnimationFrame(draw);
  }

  loadLevel(0);
  requestAnimationFrame(draw);
})();
