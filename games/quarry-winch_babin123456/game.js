(() => {
  const canvas = document.getElementById('winch-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    wagonMass: 1600 + i * 160,
    slopeDeg: 20 + (i % 5) * 4,
    maxLandingSpeed: Math.max(2.6, 5.2 - i * 0.2),
    maxTensionKN: 48 - i * 1.2,
  }));

  const state = {
    levelIdx: 0,
    running: false,
    failed: false,
    won: false,
    pos: 0, // 0..100m along incline
    vel: 0,
    temp: 25,
    brake: 40,
    ballast: 1200,
    tensionKN: 0,
  };

  const els = {
    level: document.getElementById('hud-level'),
    speed: document.getElementById('hud-speed'),
    temp: document.getElementById('hud-temp'),
    tension: document.getElementById('hud-tension'),
    ctrlBrake: document.getElementById('ctrl-brake'),
    ctrlBallast: document.getElementById('ctrl-ballast'),
    valBrake: document.getElementById('val-brake'),
    valBallast: document.getElementById('val-ballast'),
    btnRelease: document.getElementById('btn-release'),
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
    state.running = false;
    state.failed = false;
    state.won = false;
    state.pos = 0;
    state.vel = 0;
    state.temp = 25;
    state.tensionKN = 0;
    const lv = LEVELS[idx];
    els.btnNext.disabled = true;
    els.targetDesc.textContent = `Wagon: ${lv.wagonMass} kg | Slope: ${lv.slopeDeg} deg | Safe landing <= ${lv.maxLandingSpeed.toFixed(1)} m/s.`;
    els.status.textContent = 'Set counterweight ballast and release latch.';
    syncLabels();
  }

  function syncLabels() {
    els.valBrake.textContent = `${state.brake}%`;
    els.valBallast.textContent = `${state.ballast} kg`;
  }

  els.ctrlBrake.addEventListener('input', () => {
    state.brake = parseInt(els.ctrlBrake.value, 10);
    syncLabels();
  });
  els.ctrlBallast.addEventListener('input', () => {
    state.ballast = parseInt(els.ctrlBallast.value, 10);
    syncLabels();
  });
  els.btnRelease.addEventListener('click', () => {
    if (!state.failed && !state.won) {
      state.running = true;
      els.status.textContent = 'Wagon descending — feather the drum brake!';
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

    if (state.running && !state.failed && !state.won) {
      const g = 9.81;
      const sinTheta = Math.sin((lv.slopeDeg * Math.PI) / 180);
      const netMass = lv.wagonMass - state.ballast;
      const gravForce = netMass * g * sinTheta;
      const fade = state.temp > 260 ? 0.35 : 1.0;
      const brakeForce = (state.brake / 100) * 14000 * fade * Math.sign(state.vel || 1);
      const totalMass = lv.wagonMass + state.ballast;
      const accel = (gravForce - brakeForce) / totalMass;

      state.vel = Math.max(0, state.vel + accel * dt);
      state.pos += state.vel * dt;
      state.temp = Math.max(25, state.temp + ((state.brake / 100) * state.vel * 4.5 - 6) * dt);
      state.tensionKN = Math.abs(gravForce - brakeForce) / 1000;

      if (state.tensionKN > lv.maxTensionKN) {
        state.failed = true;
        els.status.textContent = 'Cable snapped under excessive tension! Reset to retry.';
      } else if (state.pos >= 100) {
        state.pos = 100;
        state.running = false;
        if (state.vel <= lv.maxLandingSpeed) {
          state.won = true;
          els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
          els.status.textContent = `Safe landing at ${state.vel.toFixed(1)} m/s!`;
        } else {
          state.failed = true;
          els.status.textContent = `Hard impact at ${state.vel.toFixed(1)} m/s! Reduce landing speed.`;
        }
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.speed.textContent = `${state.vel.toFixed(1)} m/s`;
    els.temp.textContent = `${Math.round(state.temp)} C`;
    els.tension.textContent = `${state.tensionKN.toFixed(1)} kN`;

    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Incline track
    const x0 = 120, y0 = 100;
    const x1 = 740, y1 = 440;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Winch drum
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x0 - 24, y0 - 12, 26, 0, Math.PI * 2);
    ctx.fill();

    // Slate wagon
    const t = state.pos / 100;
    const wx = x0 + (x1 - x0) * t;
    const wy = y0 + (y1 - y0) * t;

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 - 24, y0 - 12);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
    ctx.fillStyle = state.failed ? '#ef4444' : '#38bdf8';
    ctx.fillRect(-24, -22, 48, 22);
    ctx.restore();

    // Counterweight
    const cy = 420 - t * 240;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(62, cy, 34, 42);

    ctx.fillStyle = '#eceff4';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`Distance: ${state.pos.toFixed(1)} / 100 m | Slope: ${lv.slopeDeg} deg`, 24, 34);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
