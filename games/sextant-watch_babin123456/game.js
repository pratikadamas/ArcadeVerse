(() => {
  const canvas = document.getElementById('sextant-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    sunAlt: 32 + i * 4,
    gmtMin: 12 * 60 + 40 + i * 24,
    trueDrift: ((i % 5) - 2) * 5,
  }));

  const state = {
    levelIdx: 0,
    angle: 30,
    drift: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    gmt: document.getElementById('hud-gmt'),
    lon: document.getElementById('hud-lon'),
    ctrlAng: document.getElementById('ctrl-ang'),
    ctrlDrift: document.getElementById('ctrl-drift'),
    valAng: document.getElementById('val-ang'),
    valDrift: document.getElementById('val-drift'),
    btnFix: document.getElementById('btn-fix'),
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
    const hh = Math.floor(lv.gmtMin / 60);
    const mm = lv.gmtMin % 60;
    els.gmt.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    els.status.textContent = `Expedition ${lv.id}: Chronometer drift is ${lv.trueDrift >= 0 ? '+' : ''}${lv.trueDrift} min. Align sun to horizon.`;
    render();
  }

  els.ctrlAng.addEventListener('input', () => {
    state.angle = parseFloat(els.ctrlAng.value);
    els.valAng.textContent = `${state.angle.toFixed(1)} deg`;
    render();
  });
  els.ctrlDrift.addEventListener('input', () => {
    state.drift = parseInt(els.ctrlDrift.value, 10);
    els.valDrift.textContent = `${state.drift} min`;
    render();
  });
  els.btnFix.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const angErr = Math.abs(state.angle - lv.sunAlt);
    const driftErr = Math.abs(state.drift - lv.trueDrift);
    if (angErr <= 1.5 && driftErr <= 2) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = 'Longitude fix logged accurately!';
    } else {
      els.status.textContent = 'Sight off! Align sun onto horizon and match chronometer drift.';
    }
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function render() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    const lonDeg = ((lv.gmtMin + state.drift - 720) / 60) * 15;
    els.lon.textContent = `${lonDeg.toFixed(1)} W`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    // Telescope aperture
    ctx.strokeStyle = '#28384f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 180, 0, Math.PI * 2);
    ctx.stroke();

    // Horizon line
    const horizonY = cy + 40;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 170, horizonY);
    ctx.lineTo(cx + 170, horizonY);
    ctx.stroke();

    // Sun disc
    const sunY = horizonY - 22 - (state.angle - lv.sunAlt) * 4;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, sunY, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  loadLevel(0);
})();
