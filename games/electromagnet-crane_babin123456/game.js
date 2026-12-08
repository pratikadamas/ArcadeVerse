(() => {
  const canvas = document.getElementById('crane-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    ironCount: 3 + (i % 4),
    aluCount: 2 + (i % 3),
  }));

  const state = {
    levelIdx: 0,
    trolleyX: 220,
    cableY: 160,
    magnetOn: false,
    temp: 30,
    items: [],
    sorted: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    sorted: document.getElementById('hud-sorted'),
    temp: document.getElementById('hud-temp'),
    ctrlX: document.getElementById('ctrl-x'),
    ctrlY: document.getElementById('ctrl-y'),
    valX: document.getElementById('val-x'),
    valY: document.getElementById('val-y'),
    btnMag: document.getElementById('btn-mag'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.sorted = 0;
    state.won = false;
    state.magnetOn = false;
    state.temp = 30;
    els.btnMag.textContent = 'Magnet: OFF';
    els.btnNext.disabled = true;
    state.items = [];
    for (let i = 0; i < lv.ironCount; i++) {
      state.items.push({ x: 100 + i * 75, y: 390, ferrous: true, held: false, done: false });
    }
    for (let i = 0; i < lv.aluCount; i++) {
      state.items.push({ x: 135 + i * 90, y: 390, ferrous: false, held: false, done: false });
    }
    els.status.textContent = `Sort ${lv.ironCount} blue ferrous blocks into the right hopper.`;
  }

  els.ctrlX.addEventListener('input', () => {
    state.trolleyX = parseInt(els.ctrlX.value, 10);
    els.valX.textContent = String(state.trolleyX);
  });
  els.ctrlY.addEventListener('input', () => {
    state.cableY = parseInt(els.ctrlY.value, 10);
    els.valY.textContent = String(state.cableY);
  });
  els.btnMag.addEventListener('click', () => {
    state.magnetOn = !state.magnetOn;
    els.btnMag.textContent = state.magnetOn ? 'Magnet: ON' : 'Magnet: OFF';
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

    state.temp = Math.max(25, Math.min(120, state.temp + (state.magnetOn ? 8 : -10) * dt));
    if (state.temp >= 115 && state.magnetOn) {
      state.magnetOn = false;
      els.btnMag.textContent = 'Magnet: OFF';
      els.status.textContent = 'Coil overheated! Magnet tripped off.';
    }

    for (const it of state.items) {
      if (it.done) continue;
      if (state.magnetOn && it.ferrous) {
        if (it.held || Math.hypot(it.x - state.trolleyX, it.y - (state.cableY + 18)) < 36) {
          it.held = true;
          it.x = state.trolleyX;
          it.y = state.cableY + 24;
        }
      } else if (it.held) {
        it.held = false;
        if (it.x > 560) {
          it.done = true;
          state.sorted += 1;
          if (state.sorted >= lv.ironCount) {
            state.won = true;
            els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
            els.status.textContent = 'All ferrous scrap sorted into hopper!';
          }
        } else {
          it.y = 390;
        }
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.sorted.textContent = `${state.sorted} / ${lv.ironCount}`;
    els.temp.textContent = `${Math.round(state.temp)} C`;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Gantry beam
    ctx.fillStyle = '#334155';
    ctx.fillRect(40, 40, 680, 14);

    // Hopper
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.strokeRect(560, 340, 150, 80);

    // Cable & magnet
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.trolleyX, 54);
    ctx.lineTo(state.trolleyX, state.cableY);
    ctx.stroke();

    ctx.fillStyle = state.magnetOn ? '#f59e0b' : '#475569';
    ctx.fillRect(state.trolleyX - 24, state.cableY, 48, 16);

    // Scrap items
    for (const it of state.items) {
      if (it.done) continue;
      ctx.fillStyle = it.ferrous ? '#38bdf8' : '#64748b';
      ctx.fillRect(it.x - 14, it.y - 14, 28, 28);
    }
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
