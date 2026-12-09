(() => {
  const canvas = document.getElementById('river-canvas');
  const ctx = canvas.getContext('2d');
  const BAYS = 6;

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    truckTons: 14 + i * 1.8,
  }));

  const state = {
    levelIdx: 0,
    pontoons: new Array(BAYS).fill(null),
    driving: false,
    truckX: 60,
    minFreeboard: 1.0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    count: document.getElementById('hud-count'),
    free: document.getElementById('hud-free'),
    ctrlType: document.getElementById('ctrl-type'),
    btnDrive: document.getElementById('btn-drive'),
    btnAuto: document.getElementById('btn-auto'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.pontoons.fill(null);
    state.driving = false;
    state.truckX = 60;
    state.minFreeboard = 1.0;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Crossing ${idx + 1}: Carry ${LEVELS[idx].truckTons.toFixed(0)} t truck across 6 bays.`;
  }

  canvas.addEventListener('click', (e) => {
    if (state.driving) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const bay = Math.floor((mx - 120) / 95);
    if (bay >= 0 && bay < BAYS) {
      state.pontoons[bay] = els.ctrlType.value;
    }
  });

  els.btnAuto.addEventListener('click', () => {
    state.pontoons = state.pontoons.map(() => els.ctrlType.value);
  });

  els.btnDrive.addEventListener('click', () => {
    if (state.pontoons.some((p) => p === null)) {
      els.status.textContent = 'Place pontoons in all 6 river bays first!';
      return;
    }
    state.driving = true;
    state.truckX = 60;
    state.minFreeboard = 1.0;
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  let lastTime = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const lv = LEVELS[state.levelIdx];

    if (state.driving) {
      state.truckX += 140 * dt;
      const bay = Math.floor((state.truckX - 120) / 95);
      if (bay >= 0 && bay < BAYS) {
        const cap = state.pontoons[bay] === 'steel' ? 34 : 18;
        const fb = Math.max(0, 1.0 - lv.truckTons / cap);
        state.minFreeboard = Math.min(state.minFreeboard, fb);
      }
      if (state.truckX >= 730) {
        state.driving = false;
        if (state.minFreeboard >= 0.1) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = `Convoy crossed safely! Min freeboard ${state.minFreeboard.toFixed(2)} m.`;
        } else {
          els.status.textContent = 'Pontoon swamped! Upgrade to Steel Barges.';
        }
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.count.textContent = `${state.pontoons.filter(Boolean).length} / ${BAYS}`;
    els.free.textContent = `${state.minFreeboard.toFixed(2)} m`;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#050d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // River water
    ctx.fillStyle = 'rgba(14, 116, 144, 0.35)';
    ctx.fillRect(100, 270, 600, 190);

    // Banks
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 250, 110, 210);
    ctx.fillRect(690, 250, 110, 210);

    // Pontoons
    for (let i = 0; i < BAYS; i++) {
      const x = 120 + i * 95;
      ctx.strokeStyle = '#203952';
      ctx.strokeRect(x, 250, 85, 50);
      if (state.pontoons[i]) {
        ctx.fillStyle = state.pontoons[i] === 'steel' ? '#38bdf8' : '#fbbf24';
        ctx.fillRect(x + 8, 265, 69, 24);
      }
    }

    // Truck
    ctx.fillStyle = '#34d399';
    ctx.fillRect(state.truckX - 24, 222, 48, 26);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
