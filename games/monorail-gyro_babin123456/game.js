(() => {
  const canvas = document.getElementById('gyro-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    distance: 500 + i * 60,
    curveFreq: 0.015 + i * 0.002,
    curveAmp: 8 + i * 1.1,
  }));

  const state = {
    levelIdx: 0,
    running: false,
    won: false,
    failed: false,
    dist: 0,
    throttle: 45,
    lean: 0,
    roll: 0,
  };

  const els = {
    level: document.getElementById('hud-level'),
    roll: document.getElementById('hud-roll'),
    dist: document.getElementById('hud-dist'),
    ctrlThrottle: document.getElementById('ctrl-throttle'),
    ctrlLean: document.getElementById('ctrl-lean'),
    valThrottle: document.getElementById('val-throttle'),
    valLean: document.getElementById('val-lean'),
    btnStart: document.getElementById('btn-start'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.running = false;
    state.won = false;
    state.failed = false;
    state.dist = 0;
    state.roll = 0;
    els.btnNext.disabled = true;
    els.status.textContent = 'Click Depart and bank into upcoming curves.';
  }

  els.ctrlThrottle.addEventListener('input', () => {
    state.throttle = parseInt(els.ctrlThrottle.value, 10);
    els.valThrottle.textContent = `${state.throttle}%`;
  });
  els.ctrlLean.addEventListener('input', () => {
    state.lean = parseFloat(els.ctrlLean.value);
    els.valLean.textContent = `${state.lean.toFixed(1)} deg`;
  });
  els.btnStart.addEventListener('click', () => {
    if (!state.won && !state.failed) {
      state.running = true;
      els.status.textContent = 'Monorail underway — balance centrifugal torque!';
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

    if (state.running && !state.won && !state.failed) {
      const speed = (state.throttle / 100) * 55;
      state.dist += speed * dt;
      const curveTorque = Math.sin(state.dist * lv.curveFreq) * lv.curveAmp * (speed / 35);
      state.roll += (curveTorque - state.lean * 0.85) * dt * 2.4;

      if (Math.abs(state.roll) > 18) {
        state.failed = true;
        state.running = false;
        els.status.textContent = `Derailed! Roll exceeded 18 deg (${state.roll.toFixed(1)} deg).`;
      } else if (state.dist >= lv.distance) {
        state.dist = lv.distance;
        state.won = true;
        state.running = false;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Arrived at terminal station safely!';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.roll.textContent = `${state.roll.toFixed(1)} deg`;
    els.dist.textContent = `${Math.round(state.dist)} / ${lv.distance} m`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Single rail
    ctx.fillStyle = '#475569';
    ctx.fillRect(388, 340, 24, 140);
    ctx.fillRect(260, 332, 280, 12);

    // Monorail car
    ctx.save();
    ctx.translate(400, 332);
    ctx.rotate((state.roll * Math.PI) / 180);
    ctx.fillStyle = state.failed ? '#ef4444' : '#22d3ee';
    ctx.fillRect(-54, -95, 108, 90);
    ctx.strokeStyle = '#e6eef8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -50, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Progress bar
    ctx.fillStyle = '#151d2b';
    ctx.fillRect(40, 36, 720, 12);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(40, 36, (state.dist / lv.distance) * 720, 12);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
