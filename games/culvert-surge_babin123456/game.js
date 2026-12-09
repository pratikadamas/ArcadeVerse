(() => {
  const canvas = document.getElementById('basin-canvas');
  const ctx = canvas.getContext('2d');

  const STORMS = Array.from({ length: 10 }, (_, i) => ({ inflow: 6.5 + i * 0.9, duration: 14 }));
  const state = { stormIdx: 0, basin: 35, clog: 15, gate: 60, timer: 14, done: false, failed: false, lastTime: performance.now() };

  const el = {
    stormLabel: document.getElementById('storm-label'),
    basinVal: document.getElementById('basin-val'),
    clogVal: document.getElementById('clog-val'),
    timerVal: document.getElementById('timer-val'),
    gateSlider: document.getElementById('gate-slider'),
    gateReadout: document.getElementById('gate-readout'),
    btnRake: document.getElementById('btn-rake'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadStorm(idx) {
    state.stormIdx = idx; state.basin = 35; state.clog = 15; state.timer = STORMS[idx].duration;
    state.done = false; state.failed = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Rake debris and open the flap gate to survive the storm!';
    updateHUD();
  }

  function updateHUD() {
    el.stormLabel.textContent = `${state.stormIdx + 1} / ${STORMS.length}`;
    el.basinVal.textContent = `${Math.round(state.basin)}%`;
    el.clogVal.textContent = `${Math.round(state.clog)}%`;
    el.timerVal.textContent = `${Math.ceil(state.timer)} s`;
    el.gateReadout.textContent = `${state.gate}`;
  }

  function step(dt) {
    if (state.done || state.failed) return;
    const s = STORMS[state.stormIdx];
    state.timer = Math.max(0, state.timer - dt);
    state.clog = Math.min(95, state.clog + dt * 5.5);
    const outflow = (state.gate / 100) * (1 - state.clog / 100) * 14.5;
    state.basin = Math.max(5, state.basin + (s.inflow - outflow) * dt);

    if (state.basin >= 98) {
      state.failed = true;
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Basin overtopped! Reset and rake debris faster.';
    } else if (state.timer <= 0) {
      state.done = true;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Storm hydrograph cleared without flooding!';
      el.btnNext.disabled = state.stormIdx >= STORMS.length - 1;
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Basin water
    const h = (state.basin / 100) * 320;
    ctx.fillStyle = state.basin > 80 ? 'rgba(239, 68, 68, 0.55)' : 'rgba(56, 189, 248, 0.55)';
    ctx.fillRect(60, 400 - h, 420, h);

    // Culvert wall & trash rack
    ctx.fillStyle = '#475569';
    ctx.fillRect(480, 120, 40, 280);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(465, 400 - state.clog * 2, 15, state.clog * 2);

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.btnRake.addEventListener('click', () => { state.clog = Math.max(0, state.clog - 35); });
  el.gateSlider.addEventListener('input', (e) => { state.gate = Number(e.target.value); updateHUD(); });
  el.btnReset.addEventListener('click', () => loadStorm(state.stormIdx));
  el.btnNext.addEventListener('click', () => { if (state.stormIdx < STORMS.length - 1) loadStorm(state.stormIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadStorm(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();
