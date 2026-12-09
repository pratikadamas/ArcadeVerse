(() => {
  const canvas = document.getElementById('dam-canvas');
  const ctx = canvas.getContext('2d');

  const STAGES = Array.from({ length: 10 }, (_, i) => ({ seepage: 0.35 + i * 0.05 }));
  const state = { stageIdx: 0, pump: 60, strut: 50, head: 1.2, lastTime: performance.now() };

  const el = {
    stageLabel: document.getElementById('stage-label'),
    headVal: document.getElementById('head-val'),
    boilVal: document.getElementById('boil-val'),
    pumpSlider: document.getElementById('pump-slider'),
    strutSlider: document.getElementById('strut-slider'),
    pumpReadout: document.getElementById('pump-readout'),
    strutReadout: document.getElementById('strut-readout'),
    btnExcavate: document.getElementById('btn-excavate'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadStage(idx) {
    state.stageIdx = idx; state.head = 1.2;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Draw down water head below 0.6 m and brace walers above 60%.';
    updateHUD();
  }

  function updateHUD() {
    el.stageLabel.textContent = `${state.stageIdx + 1} / ${STAGES.length}`;
    el.headVal.textContent = `${state.head.toFixed(2)} m`;
    el.boilVal.textContent = state.head > 1.5 ? 'HIGH' : state.head > 0.8 ? 'MED' : 'LOW';
    el.pumpReadout.textContent = `${state.pump}`;
    el.strutReadout.textContent = `${state.strut}`;
  }

  function step(dt) {
    const s = STAGES[state.stageIdx];
    const net = s.seepage - (state.pump / 100) * 0.85;
    state.head = Math.max(0.1, Math.min(2.5, state.head + net * dt));
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // River outside
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, 140, 180, 300);
    ctx.fillRect(580, 140, 180, 300);

    // Sheet piles
    ctx.fillStyle = '#64748b';
    ctx.fillRect(175, 90, 14, 340);
    ctx.fillRect(571, 90, 14, 340);

    // Cofferdam interior water
    const waterH = state.head * 90;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.55)';
    ctx.fillRect(189, 420 - waterH, 382, waterH);

    // Timber struts
    ctx.strokeStyle = state.strut >= 60 ? '#ca8a04' : '#ef4444';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(189, 170); ctx.lineTo(571, 170); ctx.stroke();

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.pumpSlider.addEventListener('input', (e) => { state.pump = Number(e.target.value); updateHUD(); });
  el.strutSlider.addEventListener('input', (e) => { state.strut = Number(e.target.value); updateHUD(); });

  el.btnExcavate.addEventListener('click', () => {
    if (state.head <= 0.6 && state.strut >= 60) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Pier footing excavated dry and safe!';
      el.btnNext.disabled = state.stageIdx >= STAGES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Cannot excavate: lower water head <= 0.6 m and brace >= 60%.';
    }
  });

  el.btnReset.addEventListener('click', () => loadStage(0));
  el.btnNext.addEventListener('click', () => { if (state.stageIdx < STAGES.length - 1) loadStage(state.stageIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadStage(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();
