(() => {
  const canvas = document.getElementById('clock-canvas');
  const ctx = canvas.getContext('2d');

  const VOYAGES = Array.from({ length: 12 }, (_, i) => ({
    temp: 4 + i * 3.5
  }));

  const state = { voyIdx: 0, trim: 0, fusee: 75, osc: 0 };

  const el = {
    voyLabel: document.getElementById('voy-label'),
    tempVal: document.getElementById('temp-val'),
    driftVal: document.getElementById('drift-val'),
    trimSlider: document.getElementById('trim-slider'),
    fuseeSlider: document.getElementById('fusee-slider'),
    trimReadout: document.getElementById('trim-readout'),
    fuseeReadout: document.getElementById('fusee-readout'),
    btnCal: document.getElementById('btn-cal'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function calcDrift() {
    const t = VOYAGES[state.voyIdx].temp;
    const thermalErr = (t - 20) * 0.22 + state.trim * 0.14;
    const torqueErr = (state.fusee - 78) * 0.05;
    return thermalErr + torqueErr;
  }

  function loadVoyage(idx) {
    state.voyIdx = idx;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Trim bimetallic weights to hold drift within +/- 0.8 s/day.';
    updateHUD();
  }

  function updateHUD() {
    const d = calcDrift();
    el.voyLabel.textContent = `${state.voyIdx + 1} / ${VOYAGES.length}`;
    el.tempVal.textContent = `${VOYAGES[state.voyIdx].temp.toFixed(1)} C`;
    el.driftVal.textContent = `${d >= 0 ? '+' : ''}${d.toFixed(2)} s/d`;
    el.trimReadout.textContent = `${state.trim}`;
    el.fuseeReadout.textContent = `${state.fusee}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    state.osc += 0.08;
    const angle = Math.sin(state.osc) * 0.9;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(120, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -120); ctx.lineTo(0, 120); ctx.stroke();
    ctx.restore();

    requestAnimationFrame(draw);
  }

  el.trimSlider.addEventListener('input', (e) => { state.trim = Number(e.target.value); updateHUD(); });
  el.fuseeSlider.addEventListener('input', (e) => { state.fusee = Number(e.target.value); updateHUD(); });

  el.btnCal.addEventListener('click', () => {
    const d = Math.abs(calcDrift());
    if (d <= 0.8) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Chronometer certified! Drift ${d.toFixed(2)} s/d.`;
      el.btnNext.disabled = state.voyIdx >= VOYAGES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Drift ${d.toFixed(2)} s/d exceeds +/- 0.8 s/d.`;
    }
  });

  el.btnReset.addEventListener('click', () => loadVoyage(0));
  el.btnNext.addEventListener('click', () => { if (state.voyIdx < VOYAGES.length - 1) loadVoyage(state.voyIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadVoyage(0);
  requestAnimationFrame(draw);
})();
