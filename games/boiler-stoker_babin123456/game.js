(() => {
  const canvas = document.getElementById('loco-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    distance: 800 + i * 120,
    grade: 1.5 + i * 0.35,
  }));

  const state = {
    levelIdx: 0,
    psi: 145,
    water: 65,
    coal: 60,
    damper: 60,
    cutoff: 55,
    injector: false,
    dist: 0,
    speed: 0,
    failed: false,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    psi: document.getElementById('hud-psi'),
    water: document.getElementById('hud-water'),
    dist: document.getElementById('hud-dist'),
    ctrlDamper: document.getElementById('ctrl-damper'),
    ctrlCutoff: document.getElementById('ctrl-cutoff'),
    valDamper: document.getElementById('val-damper'),
    valCutoff: document.getElementById('val-cutoff'),
    btnCoal: document.getElementById('btn-coal'),
    btnInjector: document.getElementById('btn-injector'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.psi = 145;
    state.water = 65;
    state.coal = 60;
    state.dist = 0;
    state.speed = 0;
    state.injector = false;
    state.failed = false;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Climbing ${LEVELS[idx].grade.toFixed(1)}% mountain grade.`;
  }

  els.ctrlDamper.addEventListener('input', () => {
    state.damper = parseInt(els.ctrlDamper.value, 10);
    els.valDamper.textContent = `${state.damper}%`;
  });
  els.ctrlCutoff.addEventListener('input', () => {
    state.cutoff = parseInt(els.ctrlCutoff.value, 10);
    els.valCutoff.textContent = `${state.cutoff}%`;
  });
  els.btnCoal.addEventListener('click', () => {
    state.coal = Math.min(100, state.coal + 18);
  });
  els.btnInjector.addEventListener('click', () => {
    state.injector = !state.injector;
    els.btnInjector.textContent = state.injector ? 'Injector: ON' : 'Toggle Injector';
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

    if (!state.failed && !state.won) {
      state.coal = Math.max(0, state.coal - (state.damper / 100) * 4.5 * dt);
      const heat = (state.coal / 100) * (state.damper / 100) * 28;
      const steamUse = (state.cutoff / 100) * 14 + (state.injector ? 6 : 0);
      state.psi = Math.max(20, Math.min(220, state.psi + (heat - steamUse) * dt));
      state.water = Math.max(0, Math.min(100, state.water + (state.injector ? 7 : -2.2) * dt));

      const tractive = (state.psi / 160) * (state.cutoff / 100) * 32;
      state.speed = Math.max(0, tractive - lv.grade * 2.2);
      state.dist += state.speed * dt * 2.5;

      if (state.water < 18) {
        state.failed = true;
        els.status.textContent = 'Crown sheet uncovered! Keep water glass above 18%.';
      } else if (state.dist >= lv.distance) {
        state.dist = lv.distance;
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Summit reached! Timetable run complete.';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.psi.textContent = `${Math.round(state.psi)} PSI`;
    els.water.textContent = `${Math.round(state.water)}%`;
    els.dist.textContent = `${Math.round(state.dist)} / ${lv.distance} m`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0b0907';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grade track
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(40, 400);
    ctx.lineTo(760, 220);
    ctx.stroke();

    // Locomotive
    const t = state.dist / lv.distance;
    const lx = 40 + 720 * t;
    const ly = 400 - 180 * t;
    ctx.fillStyle = state.failed ? '#ef4444' : '#f97316';
    ctx.fillRect(lx - 26, ly - 24, 52, 22);

    // Firebox glow
    ctx.fillStyle = `rgba(249, 115, 22, ${state.coal / 100})`;
    ctx.fillRect(60, 50, 120, 24);
    ctx.strokeStyle = '#3d3027';
    ctx.strokeRect(60, 50, 120, 24);
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
