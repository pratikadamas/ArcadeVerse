(() => {
  const canvas = document.getElementById('furnace-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetCarbon: Number((0.2 + (i % 5) * 0.15).toFixed(2)),
    tol: 0.12,
    maxTemp: 1730 - i * 8,
  }));

  const state = {
    levelIdx: 0,
    blowing: false,
    won: false,
    failed: false,
    carbon: 4.2,
    temp: 1320,
    blast: 55,
  };

  const els = {
    level: document.getElementById('hud-level'),
    carbon: document.getElementById('hud-carbon'),
    temp: document.getElementById('hud-temp'),
    ctrlBlast: document.getElementById('ctrl-blast'),
    valBlast: document.getElementById('val-blast'),
    btnBlow: document.getElementById('btn-blow'),
    btnTap: document.getElementById('btn-tap'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    targetDesc: document.getElementById('target-desc'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.blowing = false;
    state.won = false;
    state.failed = false;
    state.carbon = 4.2;
    state.temp = 1320;
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Target: ${lv.targetCarbon.toFixed(2)}% +/- ${lv.tol.toFixed(2)}% Carbon | Max Temp: ${lv.maxTemp} C.`;
    els.status.textContent = 'Click Start Blow to oxidize carbon.';
  }

  els.ctrlBlast.addEventListener('input', () => {
    state.blast = parseInt(els.ctrlBlast.value, 10);
    els.valBlast.textContent = `${state.blast}%`;
  });
  els.btnBlow.addEventListener('click', () => {
    if (!state.won && !state.failed) {
      state.blowing = true;
      els.status.textContent = 'Oxygen blow active — Tap & Pour at target carbon!';
    }
  });
  els.btnTap.addEventListener('click', () => {
    if (!state.blowing || state.won || state.failed) return;
    state.blowing = false;
    const lv = LEVELS[state.levelIdx];
    if (Math.abs(state.carbon - lv.targetCarbon) <= lv.tol) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Clean pour at ${state.carbon.toFixed(2)}% C!`;
    } else {
      state.failed = true;
      els.status.textContent = `Off-spec pour (${state.carbon.toFixed(2)}% C). Reset heat to retry.`;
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

    if (state.blowing && !state.won && !state.failed) {
      const rate = (state.blast / 100) * 0.72;
      state.carbon = Math.max(0, state.carbon - rate * dt);
      state.temp += (state.blast * 0.9 - 18) * dt;
      if (state.temp > lv.maxTemp) {
        state.failed = true;
        state.blowing = false;
        els.status.textContent = 'Refractory lining overheated! Reset heat.';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.carbon.textContent = `${state.carbon.toFixed(2)}%`;
    els.temp.textContent = `${Math.round(state.temp)} C`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0d0806';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Flame plume
    if (state.blowing) {
      const flameH = 40 + (state.blast / 100) * 140 * Math.min(1, state.carbon / 1.2 + 0.2);
      ctx.fillStyle = state.carbon > 1.0 ? '#f97316' : '#fde047';
      ctx.beginPath();
      ctx.moveTo(350, 180);
      ctx.lineTo(400, 180 - flameH);
      ctx.lineTo(450, 180);
      ctx.closePath();
      ctx.fill();
    }

    // Converter vessel
    ctx.fillStyle = '#3d261c';
    ctx.beginPath();
    ctx.moveTo(330, 180);
    ctx.lineTo(470, 180);
    ctx.lineTo(495, 360);
    ctx.lineTo(440, 420);
    ctx.lineTo(360, 420);
    ctx.lineTo(305, 360);
    ctx.closePath();
    ctx.fill();

    // Carbon bar
    ctx.fillStyle = '#211510';
    ctx.fillRect(60, 445, 680, 18);
    ctx.fillStyle = Math.abs(state.carbon - lv.targetCarbon) <= lv.tol ? '#34d399' : '#f97316';
    ctx.fillRect(60, 445, (state.carbon / 4.2) * 680, 18);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
