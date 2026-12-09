(() => {
  const canvas = document.getElementById('cryo-canvas');
  const ctx = canvas.getContext('2d');

  const RUNS = Array.from({ length: 10 }, (_, i) => ({ targetT: 4.0 + i * 0.8 }));
  const state = { runIdx: 0, temp: 4.2, lhe: 90, ln2: 90, amps: 0, lastTime: performance.now() };

  const el = {
    runLabel: document.getElementById('run-label'),
    tempVal: document.getElementById('temp-val'),
    lheVal: document.getElementById('lhe-val'),
    fieldVal: document.getElementById('field-val'),
    ampSlider: document.getElementById('amp-slider'),
    ampReadout: document.getElementById('amp-readout'),
    btnLn2: document.getElementById('btn-ln2'),
    btnLhe: document.getElementById('btn-lhe'),
    btnLock: document.getElementById('btn-lock'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadRun(idx) {
    state.runIdx = idx; state.temp = 4.2; state.lhe = 90; state.ln2 = 90;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target Field: ${RUNS[idx].targetT.toFixed(1)} T (keep coil < 5.5 K).`;
    updateHUD();
  }

  function updateHUD() {
    el.runLabel.textContent = `${state.runIdx + 1} / ${RUNS.length}`;
    el.tempVal.textContent = `${state.temp.toFixed(2)} K`;
    el.lheVal.textContent = `${Math.round(state.lhe)}%`;
    el.fieldVal.textContent = `${(state.amps * 0.8).toFixed(1)} T`;
    el.ampReadout.textContent = `${state.amps}`;
  }

  function step(dt) {
    state.ln2 = Math.max(0, state.ln2 - dt * 2.5);
    state.lhe = Math.max(0, state.lhe - dt * (1.2 + state.amps * 0.25));
    const heat = (state.amps * 0.04) + (state.ln2 < 20 ? 0.15 : 0) + (state.lhe < 20 ? 0.35 : 0);
    const cool = state.lhe > 15 ? 0.28 : 0;
    state.temp = Math.max(4.0, Math.min(12.0, state.temp + (heat - cool) * dt));
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    // Outer vacuum jacket
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 6;
    ctx.strokeRect(cx - 170, cy - 160, 340, 320);

    // LHe bath
    const h = (state.lhe / 100) * 260;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.fillRect(cx - 140, cy + 130 - h, 280, h);

    // Superconducting coil
    ctx.strokeStyle = state.temp > 5.5 ? '#ef4444' : '#22d3ee';
    ctx.lineWidth = 10;
    ctx.strokeRect(cx - 75, cy - 75, 150, 150);

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.btnLn2.addEventListener('click', () => { state.ln2 = 100; });
  el.btnLhe.addEventListener('click', () => { state.lhe = 100; });
  el.ampSlider.addEventListener('input', (e) => { state.amps = Number(e.target.value); updateHUD(); });

  el.btnLock.addEventListener('click', () => {
    const field = state.amps * 0.8;
    const target = RUNS[state.runIdx].targetT;
    if (state.temp > 5.5) {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Thermal quench! Top off LHe/LN2 to cool coil below 5.5 K.';
    } else if (field >= target) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Field locked at ${field.toFixed(1)} T without quench!`;
      el.btnNext.disabled = state.runIdx >= RUNS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Field ${field.toFixed(1)} T is below target ${target.toFixed(1)} T.`;
    }
  });

  el.btnReset.addEventListener('click', () => loadRun(0));
  el.btnNext.addEventListener('click', () => { if (state.runIdx < RUNS.length - 1) loadRun(state.runIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadRun(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();
