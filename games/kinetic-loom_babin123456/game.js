(() => {
  const canvas = document.getElementById('loom-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    targetRows: 6 + (i % 5) * 2,
    speed: 1.5 + i * 0.2,
  }));

  const state = {
    levelIdx: 0,
    rows: 0,
    tension: 50,
    phase: 0,
    picked: false,
    won: false,
    failed: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    rows: document.getElementById('hud-rows'),
    tens: document.getElementById('hud-tens'),
    btnPick: document.getElementById('btn-pick'),
    btnBeat: document.getElementById('btn-beat'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.rows = 0;
    state.tension = 50;
    state.picked = false;
    state.won = false;
    state.failed = false;
    els.btnNext.disabled = true;
    els.status.textContent = 'Click Pick Shuttle in the green rhythm zone!';
  }

  function inZone() {
    const pos = 0.5 + 0.5 * Math.sin(state.phase);
    return pos >= 0.35 && pos <= 0.65;
  }

  els.btnPick.addEventListener('click', () => {
    if (state.won || state.failed) return;
    if (inZone()) {
      state.picked = true;
      state.tension = Math.max(30, state.tension - 5);
      els.status.textContent = 'Clean pick! Now click Beat Reed.';
    } else {
      state.tension += 18;
      els.status.textContent = 'Mistimed pick — warp tension spiked!';
    }
  });

  els.btnBeat.addEventListener('click', () => {
    if (state.won || state.failed) return;
    const lv = LEVELS[state.levelIdx];
    if (state.picked && inZone()) {
      state.picked = false;
      state.rows += 1;
      els.status.textContent = `Row ${state.rows}/${lv.targetRows} woven!`;
      if (state.rows >= lv.targetRows) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Textile order complete!';
      }
    } else {
      state.tension += 16;
      els.status.textContent = 'Beat out of sync!';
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

    state.phase += lv.speed * dt * 2.2;
    if (state.tension >= 100 && !state.failed) {
      state.failed = true;
      els.status.textContent = 'Warp threads snapped! Reset order.';
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.rows.textContent = `${state.rows} / ${lv.targetRows}`;
    els.tens.textContent = `${Math.round(state.tension)}%`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0b0910';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Woven cloth rows
    for (let r = 0; r < state.rows; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#fbbf24' : '#34d399';
      ctx.fillRect(140, 320 - r * 18, 480, 12);
    }

    // Rhythm bar
    ctx.fillStyle = '#1c1724';
    ctx.fillRect(140, 380, 480, 24);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.fillRect(140 + 480 * 0.35, 380, 480 * 0.3, 24);

    const pos = 0.5 + 0.5 * Math.sin(state.phase);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(140 + pos * 480 - 6, 374, 12, 36);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
