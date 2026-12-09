(() => {
  const canvas = document.getElementById('drum-canvas');
  const ctx = canvas.getContext('2d');

  const SHIFTS = [
    { trend: 'falling', slope: -0.35, start: 1014 },
    { trend: 'steady', slope: 0.01, start: 1012 },
    { trend: 'rising', slope: 0.32, start: 996 },
    { trend: 'falling', slope: -0.42, start: 1018 },
    { trend: 'rising', slope: 0.28, start: 1001 },
    { trend: 'steady', slope: -0.02, start: 1015 },
    { trend: 'falling', slope: -0.5, start: 1020 },
    { trend: 'rising', slope: 0.38, start: 992 },
    { trend: 'steady', slope: 0.03, start: 1010 },
    { trend: 'falling', slope: -0.45, start: 1016 },
    { trend: 'rising', slope: 0.44, start: 988 },
    { trend: 'falling', slope: -0.55, start: 1019 }
  ];

  const state = {
    shiftIdx: 0,
    spring: 100,
    ink: 100,
    score: 0,
    pressure: 1014,
    trace: [],
    answered: false,
    lastTime: performance.now()
  };

  const el = {
    shiftLabel: document.getElementById('shift-label'),
    hpaVal: document.getElementById('hpa-val'),
    springVal: document.getElementById('spring-val'),
    inkVal: document.getElementById('ink-val'),
    scoreVal: document.getElementById('score-val'),
    btnWind: document.getElementById('btn-wind'),
    btnInk: document.getElementById('btn-ink'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadShift(idx) {
    state.shiftIdx = idx;
    state.pressure = SHIFTS[idx].start;
    state.trace = [state.pressure];
    state.answered = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Watch the ink trace and dispatch the pressure tendency.';
    updateHUD();
  }

  function updateHUD() {
    el.shiftLabel.textContent = `${state.shiftIdx + 1} / ${SHIFTS.length}`;
    el.hpaVal.textContent = `${state.pressure.toFixed(1)} hPa`;
    el.springVal.textContent = `${Math.round(state.spring)}%`;
    el.inkVal.textContent = `${Math.round(state.ink)}%`;
    el.scoreVal.textContent = `${state.score}`;
  }

  function step(dt) {
    const s = SHIFTS[state.shiftIdx];
    state.spring = Math.max(0, state.spring - dt * 4.5);
    state.ink = Math.max(0, state.ink - dt * 3.5);
    if (state.spring > 0) {
      state.pressure = Math.max(960, Math.min(1040, state.pressure + s.slope * dt * 2.5 + (Math.random() - 0.5) * 0.08));
      if (state.ink > 0) {
        state.trace.push(state.pressure);
        if (state.trace.length > 260) state.trace.shift();
      }
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Grid lines
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    for (let y = 40; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    for (let x = 40; x < canvas.width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    // Ink trace
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    state.trace.forEach((p, idx) => {
      const x = (idx / 260) * (canvas.width - 40) + 20;
      const y = canvas.height - ((p - 960) / 80) * (canvas.height - 40) - 20;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  el.btnWind.addEventListener('click', () => { state.spring = 100; });
  el.btnInk.addEventListener('click', () => { state.ink = 100; });
  document.querySelectorAll('.dispatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.answered) return;
      state.answered = true;
      const expected = SHIFTS[state.shiftIdx].trend;
      if (btn.dataset.type === expected) {
        state.score += 100;
        el.statusBanner.className = 'status-banner ok';
        el.statusBanner.textContent = `Correct dispatch (${expected})! +100 pts.`;
        el.btnNext.disabled = state.shiftIdx >= SHIFTS.length - 1;
      } else {
        el.statusBanner.className = 'status-banner bad';
        el.statusBanner.textContent = `Incorrect! Actual trend was ${expected}.`;
        el.btnNext.disabled = state.shiftIdx >= SHIFTS.length - 1;
      }
      updateHUD();
    });
  });

  el.btnReset.addEventListener('click', () => {
    state.score = 0;
    state.spring = 100;
    state.ink = 100;
    loadShift(0);
  });
  el.btnNext.addEventListener('click', () => {
    if (state.shiftIdx < SHIFTS.length - 1) loadShift(state.shiftIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadShift(0);
  requestAnimationFrame(loop);
})();
