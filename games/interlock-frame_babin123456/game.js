(() => {
  const canvas = document.getElementById('box-canvas');
  const ctx = canvas.getContext('2d');
  const TIMETABLES = Array.from({ length: 12 }, (_, i) => ({ route: i % 2 === 0 ? 'MAIN LINE' : 'BRANCH SIDING' }));
  const state = { idx: 0, levers: [false, false, false, false] };
  const NAMES = ['1. Facing Point Lock (Blue)', '2. Junction Points (Black)', '3. Home Signal (Red)', '4. Distant Signal (Yellow)'];

  const el = {
    ttLabel: document.getElementById('tt-label'), routeVal: document.getElementById('route-val'),
    leverList: document.getElementById('lever-list'), btnDispatch: document.getElementById('btn-dispatch'),
    btnReset: document.getElementById('btn-reset'), btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'), helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'), btnCloseHelp: document.getElementById('btn-close-help')
  };

  function renderLevers() {
    el.leverList.innerHTML = '';
    NAMES.forEach((name, i) => {
      const btn = document.createElement('button');
      btn.className = 'btn secondary';
      btn.textContent = `${name}: ${state.levers[i] ? 'PULLED' : 'NORMAL'}`;
      btn.addEventListener('click', () => {
        if (!state.levers[i] && i > 0 && !state.levers[i - 1]) {
          el.statusBanner.className = 'status-banner bad';
          el.statusBanner.textContent = `Tappet locked! Pull ${NAMES[i - 1]} first.`;
          return;
        }
        state.levers[i] = !state.levers[i];
        renderLevers();
      });
      el.leverList.appendChild(btn);
    });
  }

  function loadTT(i) {
    state.idx = i; state.levers = [false, false, false, false];
    el.btnNext.disabled = true;
    el.ttLabel.textContent = `${i + 1} / ${TIMETABLES.length}`;
    el.routeVal.textContent = TIMETABLES[i].route;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Pull levers 1 -> 2 -> 3 -> 4 in strict tappet order.';
    renderLevers();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Track
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(60, 240); ctx.lineTo(700, 240);
    ctx.moveTo(320, 240); ctx.lineTo(680, 140); ctx.stroke();

    // Levers
    const colors = ['#3b82f6', '#94a3b8', '#ef4444', '#eab308'];
    state.levers.forEach((pulled, i) => {
      ctx.fillStyle = colors[i];
      ctx.fillRect(180 + i * 110, pulled ? 300 : 340, 28, 60);
    });
    requestAnimationFrame(draw);
  }

  el.btnDispatch.addEventListener('click', () => {
    if (state.levers.every(Boolean)) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Route cleared safely through interlocking!';
      el.btnNext.disabled = state.idx >= TIMETABLES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'All 4 interlocking levers must be pulled in sequence.';
    }
  });
  el.btnReset.addEventListener('click', () => loadTT(state.idx));
  el.btnNext.addEventListener('click', () => { if (state.idx < TIMETABLES.length - 1) loadTT(state.idx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadTT(0);
  requestAnimationFrame(draw);
})();
