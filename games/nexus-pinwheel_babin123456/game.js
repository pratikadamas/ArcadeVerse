(() => {
  const canvas = document.getElementById('turbine-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    baseLoadMW: 160 + i * 24,
    spikeAmp: 12 + i * 2.5,
  }));

  const state = {
    levelIdx: 0,
    valves: [50, 40, 30, 20],
    condenser: 75,
    freq: 50.0,
    rotorAngle: 0,
    lockPct: 0,
    won: false,
    history: new Array(140).fill(50.0),
  };

  const els = {
    level: document.getElementById('hud-level'),
    freq: document.getElementById('hud-freq'),
    load: document.getElementById('hud-load'),
    vac: document.getElementById('hud-vac'),
    lock: document.getElementById('hud-lock'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.freq = 49.6;
    state.lockPct = 0;
    state.won = false;
    state.history.fill(49.6);
    els.btnNext.disabled = true;
    els.status.textContent = `Shift ${idx + 1}: Balance steam admission to match ${LEVELS[idx].baseLoadMW} MW base load.`;
  }

  [1, 2, 3, 4].forEach((n, idx) => {
    const input = document.getElementById(`ctrl-v${n}`);
    const out = document.getElementById(`val-v${n}`);
    input.addEventListener('input', () => {
      state.valves[idx] = parseInt(input.value, 10);
      out.textContent = `${state.valves[idx]}%`;
    });
  });

  const condInput = document.getElementById('ctrl-cond');
  const condOut = document.getElementById('val-cond');
  condInput.addEventListener('input', () => {
    state.condenser = parseInt(condInput.value, 10);
    condOut.textContent = `${state.condenser}%`;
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

    const steamMW =
      state.valves[0] * 1.1 +
      state.valves[1] * 1.0 +
      state.valves[2] * 0.85 +
      state.valves[3] * 0.7;
    const vacEff = 0.75 + (state.condenser / 100) * 0.35;
    const genMW = steamMW * vacEff;
    const loadMW = lv.baseLoadMW + Math.sin(now * 0.0012) * lv.spikeAmp;

    state.freq += ((genMW - loadMW) * 0.015) * dt;
    state.freq = Math.max(47.0, Math.min(53.0, state.freq));
    state.rotorAngle += (state.freq / 50) * Math.PI * 2 * dt * 2.5;
    state.history.shift();
    state.history.push(state.freq);

    if (!state.won && Math.abs(state.freq - 50.0) <= 0.15) {
      state.lockPct = Math.min(100, state.lockPct + 25 * dt);
      if (state.lockPct >= 100) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Grid frequency locked at 50.00 Hz!';
      }
    } else if (!state.won) {
      state.lockPct = Math.max(0, state.lockPct - 15 * dt);
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.freq.textContent = `${state.freq.toFixed(2)} Hz`;
    els.load.textContent = `${Math.round(loadMW)} MW`;
    els.vac.textContent = `${Math.round(70 + state.condenser * 0.28)}%`;
    els.lock.textContent = `${Math.round(state.lockPct)}%`;

    draw(genMW, loadMW);
    requestAnimationFrame(tick);
  }

  function draw(genMW, loadMW) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Turbine rotor
    ctx.save();
    ctx.translate(180, 170);
    ctx.rotate(state.rotorAngle);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 84, Math.sin(a) * 84);
      ctx.stroke();
    }
    ctx.restore();

    // Frequency strip chart
    const gx = 320, gy = 60, gw = 420, gh = 220;
    ctx.fillStyle = '#0c131b';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = '#243447';
    ctx.strokeRect(gx, gy, gw, gh);

    // 50 Hz target line
    ctx.strokeStyle = '#34d399';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh / 2);
    ctx.lineTo(gx + gw, gy + gh / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = Math.abs(state.freq - 50.0) <= 0.15 ? '#34d399' : '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    state.history.forEach((f, idx) => {
      const x = gx + (idx / (state.history.length - 1)) * gw;
      const y = gy + gh / 2 - (f - 50.0) * 32;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#e6eff8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`Steam Gen: ${Math.round(genMW)} MW | City Load: ${Math.round(loadMW)} MW`, 320, 320);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
