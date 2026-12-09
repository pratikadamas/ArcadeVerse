(() => {
  const canvas = document.getElementById('ram-canvas');
  const ctx = canvas.getContext('2d');
  const TERRACES = Array.from({ length: 10 }, (_, i) => ({ target: 80 + i * 20, idealWeight: 200 + (i % 5) * 50 }));
  const state = { idx: 0, weight: 250, air: 90, delivered: 0, flash: 0 };

  const el = {
    terraceLabel: document.getElementById('terrace-label'), airVal: document.getElementById('air-val'), delivVal: document.getElementById('deliv-val'),
    strokeSlider: document.getElementById('stroke-slider'), strokeReadout: document.getElementById('stroke-readout'),
    btnSnifter: document.getElementById('btn-snifter'), btnPulse: document.getElementById('btn-pulse'),
    btnReset: document.getElementById('btn-reset'), btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'), helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'), btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadTerrace(i) {
    state.idx = i; state.delivered = 0; state.air = 90;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target: ${TERRACES[i].target} L uphill.`;
    updateHUD();
  }

  function updateHUD() {
    el.terraceLabel.textContent = `${state.idx + 1} / ${TERRACES.length}`;
    el.airVal.textContent = `${Math.round(state.air)}%`;
    el.delivVal.textContent = `${Math.round(state.delivered)} / ${TERRACES[state.idx].target} L`;
    el.strokeReadout.textContent = `${state.weight}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (state.flash > 0) state.flash -= 0.05;
    // Drive pipe
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(60, 140); ctx.lineTo(360, 340); ctx.lineTo(360, 100); ctx.stroke();
    // Air chamber
    ctx.fillStyle = `rgba(6, 182, 212, ${0.25 + state.flash * 0.5})`;
    ctx.beginPath(); ctx.arc(360, 260, 36, 0, Math.PI * 2); ctx.fill();
    // Cistern
    const pct = Math.min(1, state.delivered / TERRACES[state.idx].target);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3; ctx.strokeRect(520, 60, 160, 120);
    ctx.fillStyle = '#06b6d4'; ctx.fillRect(522, 178 - pct * 116, 156, pct * 116);
    requestAnimationFrame(draw);
  }

  el.strokeSlider.addEventListener('input', (e) => { state.weight = Number(e.target.value); updateHUD(); });
  el.btnSnifter.addEventListener('click', () => { state.air = 100; updateHUD(); });
  el.btnPulse.addEventListener('click', () => {
    const t = TERRACES[state.idx];
    const eff = Math.max(0.3, 1 - Math.abs(state.weight - t.idealWeight) / 300) * (state.air > 20 ? 1 : 0.4);
    state.delivered = Math.min(t.target, state.delivered + 25 * eff);
    state.air = Math.max(10, state.air - 12);
    state.flash = 1;
    if (state.delivered >= t.target) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Uphill cistern filled!';
      el.btnNext.disabled = state.idx >= TERRACES.length - 1;
    }
    updateHUD();
  });
  el.btnReset.addEventListener('click', () => loadTerrace(state.idx));
  el.btnNext.addEventListener('click', () => { if (state.idx < TERRACES.length - 1) loadTerrace(state.idx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadTerrace(0);
  requestAnimationFrame(draw);
})();
