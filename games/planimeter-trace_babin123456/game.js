(() => {
  const canvas = document.getElementById('map-canvas');
  const ctx = canvas.getContext('2d');
  const TRACTS = Array.from({ length: 12 }, (_, i) => {
    const r = 100 + (i % 4) * 20;
    return [
      { x: 380 - r, y: 220 - r * 0.7 },
      { x: 380 + r * 0.9, y: 220 - r * 0.8 },
      { x: 380 + r, y: 220 + r * 0.75 },
      { x: 380 - r * 0.8, y: 220 + r * 0.85 }
    ];
  });

  function polyArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      a += p1.x * p2.y - p2.x * p1.y;
    }
    return Math.abs(a) / 20000;
  }

  const state = { idx: 0, step: 0, measured: 0 };
  const el = {
    tractLabel: document.getElementById('tract-label'), areaVal: document.getElementById('area-val'), targetVal: document.getElementById('target-val'),
    btnSweep: document.getElementById('btn-sweep'), btnVerify: document.getElementById('btn-verify'),
    btnReset: document.getElementById('btn-reset'), btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'), helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'), btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadTract(i) {
    state.idx = i; state.step = 0; state.measured = 0;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Sweep all 4 boundary vertices to close the loop.';
    updateHUD();
  }

  function updateHUD() {
    const target = polyArea(TRACTS[state.idx]);
    el.tractLabel.textContent = `${state.idx + 1} / ${TRACTS.length}`;
    el.areaVal.textContent = `${state.measured.toFixed(2)} ha`;
    el.targetVal.textContent = `${target.toFixed(2)} ha`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pts = TRACTS[state.idx];
    ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);

    const cur = pts[state.step % pts.length];
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(140, 220); ctx.lineTo(260, 140); ctx.lineTo(cur.x, cur.y); ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(cur.x, cur.y, 7, 0, Math.PI * 2); ctx.fill();
    requestAnimationFrame(draw);
  }

  el.btnSweep.addEventListener('click', () => {
    const target = polyArea(TRACTS[state.idx]);
    state.step = Math.min(4, state.step + 1);
    state.measured = (target * state.step) / 4;
    updateHUD();
  });
  el.btnVerify.addEventListener('click', () => {
    const target = polyArea(TRACTS[state.idx]);
    if (Math.abs(state.measured - target) < 0.05) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Closed loop integrated (${state.measured.toFixed(2)} ha)!`;
      el.btnNext.disabled = state.idx >= TRACTS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Loop incomplete — sweep all 4 vertices.';
    }
  });
  el.btnReset.addEventListener('click', () => loadTract(state.idx));
  el.btnNext.addEventListener('click', () => { if (state.idx < TRACTS.length - 1) loadTract(state.idx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadTract(0);
  requestAnimationFrame(draw);
})();
