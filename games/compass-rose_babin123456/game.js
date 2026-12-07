(() => {
  const canvas = document.getElementById('chart-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    start: { x: 80, y: 260 },
    goal: { x: 700, y: 120 + ((i * 53) % 280) },
    currentVx: (i % 2 === 0 ? 0.6 : -0.4),
    currentVy: ((i % 3) - 1) * 1.4,
    reefs: [
      { x: 300, y: 160 + (i % 4) * 45, r: 34 },
      { x: 500, y: 340 - (i % 4) * 40, r: 38 },
    ],
  }));

  const state = {
    levelIdx: 0,
    sailing: false,
    won: false,
    failed: false,
    x: 80,
    y: 260,
    hdgDeg: 90,
    speed: 6,
    trail: [],
  };

  const els = {
    level: document.getElementById('hud-level'),
    current: document.getElementById('hud-current'),
    dist: document.getElementById('hud-dist'),
    ctrlHdg: document.getElementById('ctrl-hdg'),
    ctrlSpd: document.getElementById('ctrl-spd'),
    valHdg: document.getElementById('val-hdg'),
    valSpd: document.getElementById('val-spd'),
    btnSail: document.getElementById('btn-sail'),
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
    state.sailing = false;
    state.won = false;
    state.failed = false;
    state.x = lv.start.x;
    state.y = lv.start.y;
    state.trail = [{ x: state.x, y: state.y }];
    els.btnNext.disabled = true;
    els.current.textContent = `(${lv.currentVx.toFixed(1)}, ${lv.currentVy.toFixed(1)}) kts`;
    els.status.textContent = 'Set heading and speed, then click Set Sail.';
  }

  els.ctrlHdg.addEventListener('input', () => {
    state.hdgDeg = parseInt(els.ctrlHdg.value, 10);
    els.valHdg.textContent = `${String(state.hdgDeg).padStart(3, '0')} deg`;
  });
  els.ctrlSpd.addEventListener('input', () => {
    state.speed = parseFloat(els.ctrlSpd.value);
    els.valSpd.textContent = `${state.speed.toFixed(1)} kts`;
  });
  els.btnSail.addEventListener('click', () => {
    if (!state.won && !state.failed) {
      state.sailing = true;
      els.status.textContent = 'Underway — adjust heading to compensate for drift.';
    }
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

    if (state.sailing && !state.won && !state.failed) {
      const rad = ((state.hdgDeg - 90) * Math.PI) / 180;
      const vx = Math.cos(rad) * state.speed * 14 + lv.currentVx * 14;
      const vy = Math.sin(rad) * state.speed * 14 + lv.currentVy * 14;
      state.x += vx * dt;
      state.y += vy * dt;
      state.trail.push({ x: state.x, y: state.y });

      if (Math.hypot(state.x - lv.goal.x, state.y - lv.goal.y) < 24) {
        state.won = true;
        state.sailing = false;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Harbor buoy reached safely!';
      } else if (lv.reefs.some((r) => Math.hypot(state.x - r.x, state.y - r.y) < r.r)) {
        state.failed = true;
        state.sailing = false;
        els.status.textContent = 'Grounded on reef shoal! Reset chart to retry.';
      } else if (state.x < 0 || state.x > canvas.width || state.y < 0 || state.y > canvas.height) {
        state.failed = true;
        state.sailing = false;
        els.status.textContent = 'Sailed off chart! Reset to retry.';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.dist.textContent = `${Math.round(Math.hypot(state.x - lv.goal.x, state.y - lv.goal.y))} m`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#061017';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Reefs
    for (const r of lv.reefs) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();
    }

    // Goal buoy
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(lv.goal.x, lv.goal.y, 14, 0, Math.PI * 2);
    ctx.fill();

    // Trail
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    state.trail.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Vessel
    ctx.fillStyle = '#e6f2fa';
    ctx.beginPath();
    ctx.arc(state.x, state.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
