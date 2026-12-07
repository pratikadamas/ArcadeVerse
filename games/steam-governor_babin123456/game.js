(() => {
  const canvas = document.getElementById('steam-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    targetRpm: 150 + (i % 5) * 20,
    load: 25 + i * 4,
  }));

  const state = {
    levelIdx: 0,
    rpm: 120,
    psi: 90,
    damper: 55,
    spring: 50,
    stability: 0,
    spinAngle: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    rpm: document.getElementById('hud-rpm'),
    psi: document.getElementById('hud-psi'),
    stab: document.getElementById('hud-stab'),
    ctrlDamper: document.getElementById('ctrl-damper'),
    ctrlSpring: document.getElementById('ctrl-spring'),
    valDamper: document.getElementById('val-damper'),
    valSpring: document.getElementById('val-spring'),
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
    state.rpm = 120;
    state.psi = 90;
    state.stability = 0;
    state.won = false;
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Hold ${lv.targetRpm} +/- 12 RPM for 4s (Load: ${lv.load} kW, Max 165 PSI).`;
    els.status.textContent = 'Adjust damper and governor spring.';
  }

  els.ctrlDamper.addEventListener('input', () => {
    state.damper = parseInt(els.ctrlDamper.value, 10);
    els.valDamper.textContent = `${state.damper}%`;
  });
  els.ctrlSpring.addEventListener('input', () => {
    state.spring = parseInt(els.ctrlSpring.value, 10);
    els.valSpring.textContent = `${state.spring}%`;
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

    state.psi += (state.damper * 0.45 - state.rpm * 0.14) * dt;
    state.psi = Math.max(20, Math.min(190, state.psi));
    const throttle = Math.max(0.1, Math.min(1, (state.spring * 2.4 - state.rpm * 0.6) / 100));
    const drive = state.psi * throttle * 1.8;
    state.rpm = Math.max(30, state.rpm + (drive - lv.load * 1.4 - state.rpm * 0.25) * dt * 1.5);
    state.spinAngle += (state.rpm / 60) * Math.PI * 2 * dt;

    if (!state.won && state.psi <= 165 && Math.abs(state.rpm - lv.targetRpm) <= 12) {
      state.stability = Math.min(100, state.stability + 25 * dt);
      if (state.stability >= 100) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Governor locked on target RPM!';
      }
    } else if (!state.won) {
      state.stability = Math.max(0, state.stability - 15 * dt);
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.rpm.textContent = String(Math.round(state.rpm));
    els.psi.textContent = `${Math.round(state.psi)} PSI`;
    els.stab.textContent = `${Math.round(state.stability)}%`;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0c0a08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Flyball governor
    const cx = 400, cy = 120;
    const lift = Math.min(1.1, Math.max(0.2, state.rpm / 260));
    const armLen = 110;
    const dx = Math.sin(lift) * armLen;
    const dy = Math.cos(lift) * armLen;

    ctx.strokeStyle = '#b09f8d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + 220);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - dx, cy + dy);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(cx - dx, cy + dy, 16, 0, Math.PI * 2);
    ctx.arc(cx + dx, cy + dy, 16, 0, Math.PI * 2);
    ctx.fill();

    // Flywheel
    ctx.save();
    ctx.translate(200, 340);
    ctx.rotate(state.spinAngle);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 70, 0, Math.PI * 2);
    ctx.moveTo(-70, 0);
    ctx.lineTo(70, 0);
    ctx.moveTo(0, -70);
    ctx.lineTo(0, 70);
    ctx.stroke();
    ctx.restore();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
