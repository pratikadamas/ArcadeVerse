(() => {
  const canvas = document.getElementById('launch-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    targetAltKm: 100 + i * 15,
    maxQLimit: 48 - i * 1.5,
  }));

  const state = {
    levelIdx: 0,
    launched: false,
    won: false,
    failed: false,
    altKm: 0,
    vel: 0,
    pitchDeg: 90,
    gimbalDeg: 0,
    throttle: 85,
    qKpa: 0,
  };

  const els = {
    level: document.getElementById('hud-level'),
    alt: document.getElementById('hud-alt'),
    pitch: document.getElementById('hud-pitch'),
    q: document.getElementById('hud-q'),
    ctrlGimbal: document.getElementById('ctrl-gimbal'),
    ctrlThrot: document.getElementById('ctrl-throt'),
    valGimbal: document.getElementById('val-gimbal'),
    valThrot: document.getElementById('val-throt'),
    btnLaunch: document.getElementById('btn-launch'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.launched = false;
    state.won = false;
    state.failed = false;
    state.altKm = 0;
    state.vel = 0;
    state.pitchDeg = 90;
    state.qKpa = 0;
    els.btnNext.disabled = true;
    els.status.textContent = `Target: ${LEVELS[idx].targetAltKm} km | Max-Q Limit: ${LEVELS[idx].maxQLimit.toFixed(0)} kPa.`;
  }

  els.ctrlGimbal.addEventListener('input', () => {
    state.gimbalDeg = parseFloat(els.ctrlGimbal.value);
    els.valGimbal.textContent = `${state.gimbalDeg.toFixed(1)} deg`;
  });
  els.ctrlThrot.addEventListener('input', () => {
    state.throttle = parseInt(els.ctrlThrot.value, 10);
    els.valThrot.textContent = `${state.throttle}%`;
  });
  els.btnLaunch.addEventListener('click', () => {
    if (!state.won && !state.failed) state.launched = true;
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

    if (state.launched && !state.won && !state.failed) {
      state.pitchDeg -= state.gimbalDeg * 2.5 * dt;
      const thrust = (state.throttle / 100) * 26;
      const grav = 9.81;
      state.vel = Math.max(0, state.vel + (thrust - grav) * dt);
      const rad = (state.pitchDeg * Math.PI) / 180;
      state.altKm += Math.sin(rad) * state.vel * dt * 0.14;

      const atmoDensity = Math.exp(-state.altKm / 18);
      state.qKpa = 0.012 * atmoDensity * state.vel * state.vel;

      if (state.qKpa > lv.maxQLimit) {
        state.failed = true;
        els.status.textContent = 'Max-Q aerodynamic structural failure! Throttle down through 15-25 km.';
      } else if (state.pitchDeg < 10 || state.pitchDeg > 130) {
        state.failed = true;
        els.status.textContent = 'Vehicle tumbled off trajectory! Reset to retry.';
      } else if (state.altKm >= lv.targetAltKm) {
        state.altKm = lv.targetAltKm;
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'SECO! Orbital insertion altitude reached.';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.alt.textContent = `${state.altKm.toFixed(1)} km`;
    els.pitch.textContent = `${Math.round(state.pitchDeg)} deg`;
    els.q.textContent = `${state.qKpa.toFixed(1)} kPa`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pct = Math.min(1, state.altKm / lv.targetAltKm);
    const rx = 140 + pct * 480;
    const ry = 380 - pct * 280;

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(((90 - state.pitchDeg) * Math.PI) / 180);
    ctx.fillStyle = state.failed ? '#ef4444' : '#e6effa';
    ctx.fillRect(-10, -30, 20, 60);
    if (state.launched && !state.failed) {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-8, 30);
      ctx.lineTo(0, 30 + (state.throttle / 100) * 36);
      ctx.lineTo(8, 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
