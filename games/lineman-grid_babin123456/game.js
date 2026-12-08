(() => {
  const canvas = document.getElementById('sync-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    gridFreq: Number((59.7 + (i % 5) * 0.25).toFixed(2)),
  }));

  const state = {
    levelIdx: 0,
    genFreq: 59.5,
    phase: 1.5,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    gfreq: document.getElementById('hud-gfreq'),
    lfreq: document.getElementById('hud-lfreq'),
    ctrlFreq: document.getElementById('ctrl-freq'),
    valFreq: document.getElementById('val-freq'),
    btnClose: document.getElementById('btn-close'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.won = false;
    state.phase = 2.0;
    els.btnNext.disabled = true;
    els.status.textContent = `Sync to ${LEVELS[idx].gridFreq.toFixed(2)} Hz and close breaker at 12 o'clock.`;
  }

  els.ctrlFreq.addEventListener('input', () => {
    state.genFreq = parseFloat(els.ctrlFreq.value);
    els.valFreq.textContent = `${state.genFreq.toFixed(2)} Hz`;
  });

  els.btnClose.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const normPhase = ((state.phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const phaseErr = Math.min(normPhase, Math.PI * 2 - normPhase);
    const freqErr = Math.abs(state.genFreq - lv.gridFreq);
    if (phaseErr < 0.35 && freqErr <= 0.25) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = 'Tie-breaker closed cleanly in phase! Feeder energized.';
    } else {
      els.status.textContent = 'Out-of-phase trip fault! Match frequency and close near 12 o\'clock.';
    }
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  let lastTime = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const lv = LEVELS[state.levelIdx];

    if (!state.won) {
      state.phase += (state.genFreq - lv.gridFreq) * Math.PI * 2 * dt;
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.gfreq.textContent = `${lv.gridFreq.toFixed(2)} Hz`;
    els.lfreq.textContent = `${state.genFreq.toFixed(2)} Hz`;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = 170;

    ctx.strokeStyle = '#25364d';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // 12 o'clock sync window
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2 - 0.25, -Math.PI / 2 + 0.25);
    ctx.stroke();

    const ang = state.phase - Math.PI / 2;
    ctx.strokeStyle = state.won ? '#34d399' : '#facc15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * (r - 20), cy + Math.sin(ang) * (r - 20));
    ctx.stroke();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
