(() => {
  const canvas = document.getElementById('rail-canvas');
  const ctx = canvas.getContext('2d');
  const CYCLES = Array.from({ length: 10 }, (_, i) => ({ temp: 28 + i * 3, idealGap: 25 + i * 3 }));
  const state = { idx: 0, greased: false, gap: 30 };

  const el = {
    cycleLabel: document.getElementById('cycle-label'), tempVal: document.getElementById('temp-val'), stressVal: document.getElementById('stress-val'),
    shimSlider: document.getElementById('shim-slider'), shimReadout: document.getElementById('shim-readout'),
    btnGrease: document.getElementById('btn-grease'), btnVerify: document.getElementById('btn-verify'),
    btnReset: document.getElementById('btn-reset'), btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'), helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'), btnCloseHelp: document.getElementById('btn-close-help')
  };

  function calcStress() {
    const c = CYCLES[state.idx];
    const base = state.greased ? 12 : 48;
    return Math.min(100, Math.round(base + Math.abs(state.gap - c.idealGap) * 1.4));
  }

  function loadCycle(i) {
    state.idx = i; state.greased = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Rail temp ${CYCLES[i].temp} C. Grease bearings and set gap.`;
    updateHUD();
  }

  function updateHUD() {
    el.cycleLabel.textContent = `${state.idx + 1} / ${CYCLES.length}`;
    el.tempVal.textContent = `${CYCLES[state.idx].temp} C`;
    el.stressVal.textContent = `${calcStress()}%`;
    el.shimReadout.textContent = `${state.gap}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const stress = calcStress();
    ctx.fillStyle = stress > 35 ? '#ef4444' : '#64748b';
    ctx.fillRect(60, 200, 310 - state.gap * 0.4, 24);
    ctx.fillRect(390 + state.gap * 0.4, 200, 310 - state.gap * 0.4, 24);
    ctx.fillStyle = state.greased ? '#22c55e' : '#f59e0b';
    ctx.beginPath(); ctx.arc(380, 250, 18, 0, Math.PI * 2); ctx.fill();
    requestAnimationFrame(draw);
  }

  el.btnGrease.addEventListener('click', () => { state.greased = true; updateHUD(); });
  el.shimSlider.addEventListener('input', (e) => { state.gap = Number(e.target.value); updateHUD(); });
  el.btnVerify.addEventListener('click', () => {
    const s = calcStress();
    if (s <= 35) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Thermal rail compression relieved (${s}%)!`;
      el.btnNext.disabled = state.idx >= CYCLES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Compression ${s}% too high (>35%). Grease & tune gap.`;
    }
  });
  el.btnReset.addEventListener('click', () => loadCycle(state.idx));
  el.btnNext.addEventListener('click', () => { if (state.idx < CYCLES.length - 1) loadCycle(state.idx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadCycle(0);
  requestAnimationFrame(draw);
})();
