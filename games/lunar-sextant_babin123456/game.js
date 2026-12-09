(() => {
  const canvas = document.getElementById('sky-canvas');
  const ctx = canvas.getContext('2d');
  const SIGHTS = Array.from({ length: 12 }, (_, i) => ({ targetArc: 25 + ((i * 13) % 75) + (i % 2) * 0.5 }));
  const state = { idx: 0, arc: 45, vernier: 0 };

  const el = {
    sightLabel: document.getElementById('sight-label'), arcVal: document.getElementById('arc-val'), errVal: document.getElementById('err-val'),
    arcSlider: document.getElementById('arc-slider'), vernierSlider: document.getElementById('vernier-slider'),
    arcReadout: document.getElementById('arc-readout'), vernierReadout: document.getElementById('vernier-readout'),
    btnFix: document.getElementById('btn-fix'), btnReset: document.getElementById('btn-reset'), btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'), helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'), btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadSight(i) {
    state.idx = i;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Align the Moon limb with the horizon star inside the mirror.';
    updateHUD();
  }

  function updateHUD() {
    const total = state.arc + state.vernier;
    const err = Math.abs(total - SIGHTS[state.idx].targetArc);
    el.sightLabel.textContent = `${state.idx + 1} / ${SIGHTS.length}`;
    el.arcVal.textContent = `${total.toFixed(1)} deg`;
    el.errVal.textContent = `${err.toFixed(1)} deg`;
    el.arcReadout.textContent = `${state.arc}`;
    el.vernierReadout.textContent = `${state.vernier.toFixed(1)}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const diff = (state.arc + state.vernier) - SIGHTS[state.idx].targetArc;

    // Split-horizon mirror circle
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 140, 0, Math.PI * 2); ctx.stroke();

    // Horizon line
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 135, cy); ctx.lineTo(cx + 135, cy); ctx.stroke();

    // Reference star
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(cx - 35, cy, 5, 0, Math.PI * 2); ctx.fill();

    // Reflected Moon
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(cx + 35, cy - diff * 3.5, 24, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(draw);
  }

  el.arcSlider.addEventListener('input', (e) => { state.arc = Number(e.target.value); updateHUD(); });
  el.vernierSlider.addEventListener('input', (e) => { state.vernier = Number(e.target.value); updateHUD(); });
  el.btnFix.addEventListener('click', () => {
    const err = Math.abs((state.arc + state.vernier) - SIGHTS[state.idx].targetArc);
    if (err <= 1.0) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Longitude fix locked (error ${err.toFixed(1)} deg)!`;
      el.btnNext.disabled = state.idx >= SIGHTS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Off by ${err.toFixed(1)} deg — align Moon tangent to horizon.`;
    }
  });
  el.btnReset.addEventListener('click', () => loadSight(state.idx));
  el.btnNext.addEventListener('click', () => { if (state.idx < SIGHTS.length - 1) loadSight(state.idx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadSight(0);
  requestAnimationFrame(draw);
})();
