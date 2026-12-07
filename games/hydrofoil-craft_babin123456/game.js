(() => {
  const canvas = document.getElementById('foil-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    distance: 600 + i * 80,
    swellAmp: 12 + i * 2.2,
    swellFreq: 0.015 + i * 0.001,
    minFinishKts: 22 + i * 1.2,
  }));

  const state = {
    levelIdx: 0,
    running: false,
    won: false,
    dist: 0,
    speedKts: 0,
    heightM: 0,
    throttle: 45,
    pitch: 2.5,
    phase: 0,
  };

  const els = {
    level: document.getElementById('hud-level'),
    speed: document.getElementById('hud-speed'),
    height: document.getElementById('hud-height'),
    dist: document.getElementById('hud-dist'),
    ctrlThrottle: document.getElementById('ctrl-throttle'),
    ctrlPitch: document.getElementById('ctrl-pitch'),
    valThrottle: document.getElementById('val-throttle'),
    valPitch: document.getElementById('val-pitch'),
    btnStart: document.getElementById('btn-start'),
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
    state.running = false;
    state.won = false;
    state.dist = 0;
    state.speedKts = 0;
    state.heightM = 0;
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Leg ${lv.id}: Cover ${lv.distance} m and cross the finish buoy at >= ${lv.minFinishKts.toFixed(0)} kts.`;
    els.status.textContent = 'Set throttle & foil pitch, then click Launch Run.';
  }

  els.ctrlThrottle.addEventListener('input', () => {
    state.throttle = parseInt(els.ctrlThrottle.value, 10);
    els.valThrottle.textContent = `${state.throttle}%`;
  });
  els.ctrlPitch.addEventListener('input', () => {
    state.pitch = parseFloat(els.ctrlPitch.value);
    els.valPitch.textContent = `${state.pitch >= 0 ? '+' : ''}${state.pitch.toFixed(1)} deg`;
  });
  els.btnStart.addEventListener('click', () => {
    if (!state.won) {
      state.running = true;
      els.status.textContent = 'Foiling underway — trim pitch to stay airborne!';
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

    if (state.running && !state.won) {
      state.phase += dt * 3.5;
      const lift = Math.max(0, (state.speedKts - 14) * 0.045 * (state.pitch / 3));
      state.heightM = Math.max(0, Math.min(2.0, lift));
      const foiling = state.heightM >= 0.35 && state.heightM <= 1.75;
      const drag = foiling ? 0.18 : 0.45;
      const thrust = (state.throttle / 100) * 18;
      const accel = thrust - state.speedKts * drag;
      state.speedKts = Math.max(0, state.speedKts + accel * dt);
      state.dist += state.speedKts * 0.5144 * dt * 2.5;

      if (state.dist >= lv.distance) {
        state.dist = lv.distance;
        state.running = false;
        if (state.speedKts >= lv.minFinishKts) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = `Finish! Crossed at ${state.speedKts.toFixed(1)} kts.`;
        } else {
          els.status.textContent = `Finished too slow (${state.speedKts.toFixed(1)} kts). Trim foil for higher speed.`;
        }
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.speed.textContent = `${state.speedKts.toFixed(1)} kts`;
    els.height.textContent = `${state.heightM.toFixed(2)} m`;
    els.dist.textContent = `${Math.round(state.dist)} / ${lv.distance} m`;

    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#051018';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ocean swells
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const baseWaterY = 340;
    for (let x = 0; x <= canvas.width; x += 8) {
      const y = baseWaterY + Math.sin(x * lv.swellFreq + state.phase) * lv.swellAmp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Hydrofoil craft
    const craftX = 220;
    const craftY = baseWaterY - 22 - state.heightM * 42;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(craftX - 24, craftY + 10);
    ctx.lineTo(craftX - 24, craftY + 34);
    ctx.moveTo(craftX + 24, craftY + 10);
    ctx.lineTo(craftX + 24, craftY + 34);
    ctx.stroke();

    ctx.fillStyle = state.heightM >= 0.35 ? '#34d399' : '#22d3ee';
    ctx.fillRect(craftX - 48, craftY - 8, 96, 18);

    // Progress bar
    const pct = state.dist / lv.distance;
    ctx.fillStyle = '#0e202e';
    ctx.fillRect(40, 36, 760, 12);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(40, 36, 760 * pct, 12);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
