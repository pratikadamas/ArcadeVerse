(() => {
  const canvas = document.getElementById('race-canvas');
  const ctx = canvas.getContext('2d');
  const RATIOS = [3.6, 2.2, 1.5, 1.1, 0.85];

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    distance: 600 + i * 100,
    grade: 4 + i * 1.1,
  }));

  const state = {
    levelIdx: 0,
    gear: 1,
    rpm: 1800,
    speedKmh: 15,
    throttle: 65,
    dist: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    gear: document.getElementById('hud-gear'),
    rpm: document.getElementById('hud-rpm'),
    speed: document.getElementById('hud-speed'),
    ctrlThrot: document.getElementById('ctrl-throt'),
    valThrot: document.getElementById('val-throt'),
    btnDown: document.getElementById('btn-down'),
    btnUp: document.getElementById('btn-up'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.gear = 1;
    state.rpm = 2200;
    state.speedKmh = 18;
    state.dist = 0;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Climbing ${LEVELS[idx].grade.toFixed(1)}% pass. Shift cleanly!`;
  }

  els.ctrlThrot.addEventListener('input', () => {
    state.throttle = parseInt(els.ctrlThrot.value, 10);
    els.valThrot.textContent = `${state.throttle}%`;
  });
  els.btnUp.addEventListener('click', () => {
    if (state.gear < 5) {
      state.gear += 1;
      state.rpm = Math.max(1200, state.rpm * 0.68);
    }
  });
  els.btnDown.addEventListener('click', () => {
    if (state.gear > 1) {
      state.gear -= 1;
      state.rpm = Math.min(7200, state.rpm * 1.38);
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

    if (!state.won) {
      const ratio = RATIOS[state.gear - 1];
      const torqueBand = Math.exp(-Math.pow((state.rpm - 4500) / 2200, 2));
      const drive = (state.throttle / 100) * ratio * torqueBand * 36;
      const drag = lv.grade * 1.6 + state.speedKmh * 0.14;
      state.speedKmh = Math.max(5, Math.min(140, state.speedKmh + (drive - drag) * dt));
      state.rpm = Math.max(900, Math.min(7500, state.speedKmh * ratio * 65));
      state.dist += (state.speedKmh / 3.6) * dt * 2.2;

      if (state.dist >= lv.distance) {
        state.dist = lv.distance;
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Mountain pass summit cleared!';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.gear.textContent = String(state.gear);
    els.rpm.textContent = String(Math.round(state.rpm));
    els.speed.textContent = `${Math.round(state.speedKmh)} km/h`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#090b0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Hill road
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(40, 390);
    ctx.lineTo(720, 200);
    ctx.stroke();

    const t = state.dist / lv.distance;
    const cx = 40 + 680 * t;
    const cy = 390 - 190 * t;
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(cx - 22, cy - 20, 44, 16);

    // Tachometer bar
    ctx.fillStyle = '#181c24';
    ctx.fillRect(40, 36, 680, 18);
    ctx.fillStyle = state.rpm > 6500 ? '#f43f5e' : state.rpm >= 2500 ? '#34d399' : '#fbbf24';
    ctx.fillRect(40, 36, (state.rpm / 7500) * 680, 18);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
