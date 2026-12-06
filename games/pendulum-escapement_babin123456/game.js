(() => {
  const canvas = document.getElementById('clock-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetHz: Number((0.85 + (i % 5) * 0.1).toFixed(2)),
    requiredChimes: 3 + (i % 4),
    weightDrain: 2.2 + i * 0.35,
    windPower: 28,
    initialBias: ((i % 2 === 0 ? 1 : -1) * (2.5 + (i % 4) * 1.1)),
  }));

  const state = {
    levelIdx: 0,
    length: 1.0,
    bias: 0,
    angle: 0.25,
    vel: 0,
    wheelAngle: 0,
    weight: 100,
    chimes: 0,
    chimeFlash: 0,
    won: false,
    lastTickSide: 1,
  };

  const els = {
    level: document.getElementById('hud-level'),
    beat: document.getElementById('hud-beat'),
    chimes: document.getElementById('hud-chimes'),
    weight: document.getElementById('hud-weight'),
    ctrlLength: document.getElementById('ctrl-length'),
    ctrlBias: document.getElementById('ctrl-bias'),
    valLength: document.getElementById('val-length'),
    valBias: document.getElementById('val-bias'),
    targetDesc: document.getElementById('target-desc'),
    status: document.getElementById('status-banner'),
    btnWind: document.getElementById('btn-wind'),
    btnChime: document.getElementById('btn-chime'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.length = 1.0;
    state.bias = lv.initialBias;
    state.angle = 0.28;
    state.vel = 0;
    state.weight = 100;
    state.chimes = 0;
    state.won = false;
    els.ctrlLength.value = String(state.length);
    els.ctrlBias.value = String(state.bias);
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Target: ${lv.targetHz.toFixed(2)} Hz beat, < 4% beat error, strike ${lv.requiredChimes} chimes.`;
    els.status.textContent = 'Tune pendulum length and center the anchor pallet.';
    syncLabels();
  }

  function syncLabels() {
    els.valLength.textContent = `${state.length.toFixed(2)} m`;
    els.valBias.textContent = `${state.bias.toFixed(1)} deg`;
  }

  function getMetrics() {
    const lv = LEVELS[state.levelIdx];
    const g = 9.81;
    const period = 2 * Math.PI * Math.sqrt(state.length / g);
    const freq = 1 / period;
    const freqErr = Math.abs(freq - lv.targetHz) / lv.targetHz;
    const biasErr = Math.abs(state.bias) / 10;
    const beatErrorPct = (freqErr * 100 + biasErr * 35);
    return { lv, freq, beatErrorPct };
  }

  els.ctrlLength.addEventListener('input', () => {
    state.length = parseFloat(els.ctrlLength.value);
    syncLabels();
  });
  els.ctrlBias.addEventListener('input', () => {
    state.bias = parseFloat(els.ctrlBias.value);
    syncLabels();
  });
  els.btnWind.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    state.weight = Math.min(100, state.weight + lv.windPower);
  });
  els.btnChime.addEventListener('click', () => {
    if (state.won || state.weight <= 0) return;
    const { lv, beatErrorPct } = getMetrics();
    if (beatErrorPct <= 4.5) {
      state.chimes += 1;
      state.chimeFlash = 1.0;
      els.status.textContent = `Chime ${state.chimes}/${lv.requiredChimes} struck cleanly!`;
      if (state.chimes >= lv.requiredChimes) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Escapement regulated and chime train complete!';
      }
    } else {
      els.status.textContent = 'Out of beat! Reduce Beat Error below 4.5% before chiming.';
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

    const { lv, freq, beatErrorPct } = getMetrics();
    if (state.weight > 0) {
      state.weight = Math.max(0, state.weight - lv.weightDrain * dt);
      const omega = 2 * Math.PI * freq;
      const accel = -(omega * omega) * state.angle;
      state.vel += accel * dt;
      state.angle += state.vel * dt;

      const side = state.angle >= (state.bias * Math.PI) / 180 ? 1 : -1;
      if (side !== state.lastTickSide) {
        state.lastTickSide = side;
        state.wheelAngle += (Math.PI * 2) / 24;
      }
    }
    state.chimeFlash = Math.max(0, state.chimeFlash - dt * 2.2);

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.beat.textContent = `${beatErrorPct.toFixed(1)}%`;
    els.chimes.textContent = `${state.chimes} / ${lv.requiredChimes}`;
    els.weight.textContent = `${Math.round(state.weight)}%`;

    draw(freq, beatErrorPct);
    requestAnimationFrame(tick);
  }

  function draw(freq, beatErrorPct) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0b0f15';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Escape wheel
    const wx = 420;
    const wy = 150;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(state.wheelAngle);
    ctx.strokeStyle = '#e0b354';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 64, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
      ctx.lineTo(Math.cos(a + 0.14) * 74, Math.sin(a + 0.14) * 74);
      ctx.stroke();
    }
    ctx.restore();

    // Pendulum rod + bob
    const px = 420;
    const py = 90;
    const rodPx = 150 + state.length * 170;
    const theta = state.angle;
    const bx = px + Math.sin(theta) * rodPx;
    const by = py + Math.cos(theta) * rodPx;

    ctx.strokeStyle = '#93a4bd';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.fillStyle = beatErrorPct <= 4.5 ? '#4ecdc4' : '#e0b354';
    ctx.beginPath();
    ctx.arc(bx, by, 24, 0, Math.PI * 2);
    ctx.fill();

    // Weight bar
    ctx.fillStyle = '#18202c';
    ctx.fillRect(680, 110, 36, 320);
    const wH = (state.weight / 100) * 320;
    ctx.fillStyle = state.weight > 20 ? '#e0b354' : '#f26b6b';
    ctx.fillRect(680, 110 + (320 - wH), 36, wH);
    ctx.strokeStyle = '#2a3648';
    ctx.strokeRect(680, 110, 36, 320);

    // Chime bell indicator
    ctx.fillStyle = state.chimeFlash > 0 ? '#4ecdc4' : '#2a3648';
    ctx.beginPath();
    ctx.arc(140, 150, 34, Math.PI, 0);
    ctx.lineTo(174, 195);
    ctx.lineTo(106, 195);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e8eef7';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`Measured Beat: ${freq.toFixed(2)} Hz`, 24, 34);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
