(() => {
  const canvas = document.getElementById('ocean-canvas');
  const ctx = canvas.getContext('2d');

  const PATROLS = Array.from({ length: 12 }, (_, i) => ({
    thermocline: 90 + ((i * 23) % 140),
    targetDepth: 160 + ((i * 31) % 190)
  }));

  const state = {
    patrolIdx: 0,
    probes: 6,
    score: 0,
    xbtDropped: false,
    arrayDepth: 120,
    found: false
  };

  const el = {
    patrolLabel: document.getElementById('patrol-label'),
    probesVal: document.getElementById('probes-val'),
    thermoVal: document.getElementById('thermo-val'),
    scoreVal: document.getElementById('score-val'),
    depthSlider: document.getElementById('depth-slider'),
    depthReadout: document.getElementById('depth-readout'),
    btnDrop: document.getElementById('btn-drop'),
    btnPing: document.getElementById('btn-ping'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadPatrol(idx) {
    state.patrolIdx = idx;
    state.xbtDropped = false;
    state.found = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Drop an XBT probe to map the thermocline, then ping below it.';
    updateHUD();
  }

  function updateHUD() {
    const p = PATROLS[state.patrolIdx];
    el.patrolLabel.textContent = `${state.patrolIdx + 1} / ${PATROLS.length}`;
    el.probesVal.textContent = `${state.probes}`;
    el.thermoVal.textContent = state.xbtDropped ? `${p.thermocline} m` : '-- m';
    el.scoreVal.textContent = `${state.score}`;
    el.depthReadout.textContent = `${state.arrayDepth}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const p = PATROLS[state.patrolIdx];
    const thermoY = (p.thermocline / 400) * canvas.height;
    const arrayY = (state.arrayDepth / 400) * canvas.height;
    const targetY = (p.targetDepth / 400) * canvas.height;

    // Ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#0c4a6e');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Thermocline band if mapped
    if (state.xbtDropped) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.fillRect(0, thermoY - 12, canvas.width, 24);
      ctx.strokeStyle = '#22d3ee';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, thermoY);
      ctx.lineTo(canvas.width, thermoY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Towed array
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 0);
    ctx.lineTo(180, arrayY);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(180, arrayY, 7, 0, Math.PI * 2);
    ctx.fill();

    if (state.found) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(540, targetY, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }

  el.btnDrop.addEventListener('click', () => {
    if (state.probes <= 0 || state.xbtDropped) return;
    state.probes -= 1;
    state.xbtDropped = true;
    el.statusBanner.textContent = `Thermocline mapped at ${PATROLS[state.patrolIdx].thermocline}m. Lower array and ping!`;
    updateHUD();
  });

  el.depthSlider.addEventListener('input', (e) => {
    state.arrayDepth = Number(e.target.value);
    updateHUD();
  });

  el.btnPing.addEventListener('click', () => {
    if (state.found) return;
    const p = PATROLS[state.patrolIdx];
    const diff = Math.abs(state.arrayDepth - p.targetDepth);
    if (diff <= 45) {
      state.found = true;
      state.score += 150;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Contact locked at ${p.targetDepth}m! +150 pts.`;
      el.btnNext.disabled = state.patrolIdx >= PATROLS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = state.arrayDepth < p.targetDepth
        ? 'No return — try deeper!'
        : 'No return — try shallower!';
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => {
    state.probes = 6;
    state.score = 0;
    loadPatrol(0);
  });
  el.btnNext.addEventListener('click', () => {
    if (state.patrolIdx < PATROLS.length - 1) loadPatrol(state.patrolIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadPatrol(0);
  requestAnimationFrame(draw);
})();
