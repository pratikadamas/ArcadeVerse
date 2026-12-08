(() => {
  const canvas = document.getElementById('hydro-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    lagA: 2 + (i % 3),
    lagB: 4 + (i % 4),
    ampA: 240 + i * 12,
    ampB: 230 + i * 10,
    leveeLimit: 390 + i * 10,
  }));

  const state = {
    levelIdx: 0,
    delayA: 0,
    delayB: 4,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    peak: document.getElementById('hud-peak'),
    mw: document.getElementById('hud-mw'),
    ctrlGa: document.getElementById('ctrl-ga'),
    ctrlGb: document.getElementById('ctrl-gb'),
    valGa: document.getElementById('val-ga'),
    valGb: document.getElementById('val-gb'),
    btnRoute: document.getElementById('btn-route'),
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
    els.btnNext.disabled = true;
    const lv = LEVELS[idx];
    els.status.textContent = `Levee Limit: ${lv.leveeLimit} m3/s. Stagger Gate A & B releases.`;
    drawHydrograph(false);
  }

  function computeHydrograph() {
    const lv = LEVELS[state.levelIdx];
    const pts = [];
    let maxQ = 0;
    for (let t = 0; t <= 24; t += 0.25) {
      const qa = lv.ampA * Math.exp(-Math.pow((t - (state.delayA + lv.lagA)) / 2.2, 2));
      const qb = lv.ampB * Math.exp(-Math.pow((t - (state.delayB + lv.lagB)) / 2.2, 2));
      const q = qa + qb;
      maxQ = Math.max(maxQ, q);
      pts.push({ t, qa, qb, q });
    }
    return { pts, maxQ };
  }

  function drawHydrograph(checkWin) {
    const lv = LEVELS[state.levelIdx];
    const { pts, maxQ } = computeHydrograph();
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.peak.textContent = `${Math.round(maxQ)} m3/s`;
    els.mw.textContent = `${Math.round(maxQ * 0.45)} MW`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#061017';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const maxScale = 650;
    const limitY = canvas.height - 40 - (lv.leveeLimit / maxScale) * 360;
    ctx.strokeStyle = '#ef4444';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(40, limitY);
    ctx.lineTo(720, limitY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = maxQ <= lv.leveeLimit ? '#34d399' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x = 40 + (p.t / 24) * 680;
      const y = canvas.height - 40 - (p.q / maxScale) * 360;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (checkWin) {
      if (maxQ <= lv.leveeLimit) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = `Flood crest attenuated (${Math.round(maxQ)} <= ${lv.leveeLimit} m3/s)!`;
      } else {
        els.status.textContent = `Levee overtopped (${Math.round(maxQ)} > ${lv.leveeLimit} m3/s). Stagger gates further!`;
      }
    }
  }

  els.ctrlGa.addEventListener('input', () => {
    state.delayA = parseFloat(els.ctrlGa.value);
    els.valGa.textContent = `${state.delayA.toFixed(1)} h`;
    drawHydrograph(false);
  });
  els.ctrlGb.addEventListener('input', () => {
    state.delayB = parseFloat(els.ctrlGb.value);
    els.valGb.textContent = `${state.delayB.toFixed(1)} h`;
    drawHydrograph(false);
  });
  els.btnRoute.addEventListener('click', () => drawHydrograph(true));
  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  loadLevel(0);
})();
