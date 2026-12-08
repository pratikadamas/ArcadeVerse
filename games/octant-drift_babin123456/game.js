(() => {
  const canvas = document.getElementById('voyage-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    goalX: 660,
    goalY: 140 + ((i * 53) % 240),
  }));

  const state = {
    levelIdx: 0,
    running: false,
    x: 90,
    y: 240,
    alt: 3500,
    targetAlt: 3500,
    ballast: 100,
    helium: 100,
    trail: [],
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    alt: document.getElementById('hud-alt'),
    ballast: document.getElementById('hud-ballast'),
    helium: document.getElementById('hud-helium'),
    btnBallast: document.getElementById('btn-ballast'),
    btnVent: document.getElementById('btn-vent'),
    btnSextant: document.getElementById('btn-sextant'),
    btnLaunch: document.getElementById('btn-launch'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function windVector(alt) {
    if (alt >= 6000) return { vx: 58, vy: -8 };
    if (alt >= 3000) return { vx: 38, vy: 22 };
    return { vx: 26, vy: -26 };
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.running = false;
    state.x = 90;
    state.y = 240;
    state.alt = 3500;
    state.targetAlt = 3500;
    state.ballast = 100;
    state.helium = 100;
    state.trail = [{ x: 90, y: 240 }];
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Voyage ${idx + 1}: Click Launch and ride wind layers to the green island.`;
  }

  els.btnBallast.addEventListener('click', () => {
    if (state.ballast >= 10) {
      state.ballast -= 10;
      state.targetAlt = Math.min(8500, state.targetAlt + 1500);
    }
  });
  els.btnVent.addEventListener('click', () => {
    if (state.helium >= 10) {
      state.helium -= 10;
      state.targetAlt = Math.max(800, state.targetAlt - 1500);
    }
  });
  els.btnSextant.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    const dx = Math.round(lv.goalX - state.x);
    const dy = Math.round(lv.goalY - state.y);
    els.status.textContent = `Sextant Fix: Target is ${dx}m East, ${dy > 0 ? dy + 'm South' : Math.abs(dy) + 'm North'}.`;
  });
  els.btnLaunch.addEventListener('click', () => {
    state.running = !state.running;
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

    state.alt += (state.targetAlt - state.alt) * 2.5 * dt;
    if (state.running && !state.won) {
      const w = windVector(state.alt);
      state.x += w.vx * dt;
      state.y += w.vy * dt;
      state.trail.push({ x: state.x, y: state.y });

      if (Math.hypot(state.x - lv.goalX, state.y - lv.goalY) < 28) {
        state.won = true;
        state.running = false;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Landfall achieved! Transoceanic voyage complete.';
      } else if (state.x > canvas.width || state.y < 0 || state.y > canvas.height) {
        state.running = false;
        els.status.textContent = 'Drifted off chart! Reset voyage to retry.';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.alt.textContent = `${Math.round(state.alt)} m`;
    els.ballast.textContent = `${state.ballast}%`;
    els.helium.textContent = `${state.helium}%`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#060d16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Goal island
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(lv.goalX, lv.goalY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Trail
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    state.trail.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Balloon
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(state.x, state.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
