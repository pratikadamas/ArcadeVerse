(() => {
  const canvas = document.getElementById('ridge-canvas');
  const ctx = canvas.getContext('2d');

  const LEGS = Array.from({ length: 10 }, (_, i) => ({
    targetBearing: 35 + ((i * 25) % 110)
  }));

  const state = {
    legIdx: 0,
    cairns: 8,
    warmth: 100,
    bearing: 90,
    whiteout: false,
    px: 120,
    py: 340,
    placedCairns: [],
    done: false
  };

  const el = {
    legLabel: document.getElementById('leg-label'),
    cairnVal: document.getElementById('cairn-val'),
    warmthVal: document.getElementById('warmth-val'),
    visVal: document.getElementById('vis-val'),
    bearingSlider: document.getElementById('bearing-slider'),
    bearingReadout: document.getElementById('bearing-readout'),
    btnCairn: document.getElementById('btn-cairn'),
    btnMarch: document.getElementById('btn-march'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadLeg(idx) {
    state.legIdx = idx;
    state.px = 120;
    state.py = 340;
    state.placedCairns = [];
    state.done = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target ridge bearing: ~${LEGS[idx].targetBearing} deg. Stack a cairn and march!`;
    updateHUD();
  }

  function updateHUD() {
    el.legLabel.textContent = `${state.legIdx + 1} / ${LEGS.length}`;
    el.cairnVal.textContent = `${state.cairns}`;
    el.warmthVal.textContent = `${Math.round(state.warmth)}%`;
    el.visVal.textContent = state.whiteout ? 'WHITEOUT' : 'CLEAR';
    el.bearingReadout.textContent = `${state.bearing}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Snowfield
    ctx.fillStyle = state.whiteout ? '#e2e8f0' : '#cbd5e1';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Target hut
    const targetB = LEGS[state.legIdx].targetBearing;
    const radT = ((targetB - 90) * Math.PI) / 180;
    const hx = 120 + Math.cos(radT) * 420;
    const hy = 340 + Math.sin(radT) * 200;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hx - 12, hy - 12, 24, 24);

    // Cairns
    state.placedCairns.forEach((c) => {
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(c.x, c.y, 7, 0, Math.PI * 2); ctx.fill();
    });

    // Hiker
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(state.px, state.py, 9, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(draw);
  }

  el.bearingSlider.addEventListener('input', (e) => {
    state.bearing = Number(e.target.value);
    updateHUD();
  });

  el.btnCairn.addEventListener('click', () => {
    if (state.cairns <= 0) return;
    state.cairns -= 1;
    state.placedCairns.push({ x: state.px, y: state.py });
    updateHUD();
  });

  el.btnMarch.addEventListener('click', () => {
    if (state.done) return;
    const targetB = LEGS[state.legIdx].targetBearing;
    const diff = Math.abs(state.bearing - targetB);
    if (diff <= 15) {
      state.done = true;
      state.px = 520;
      state.py = 220;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Reached ridge shelter safely!';
      el.btnNext.disabled = state.legIdx >= LEGS.length - 1;
    } else {
      state.warmth = Math.max(0, state.warmth - 18);
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Off bearing by ${diff} deg! Lost 18% warmth.`;
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => { state.cairns = 8; state.warmth = 100; loadLeg(0); });
  el.btnNext.addEventListener('click', () => { if (state.legIdx < LEGS.length - 1) loadLeg(state.legIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadLeg(0);
  requestAnimationFrame(draw);
})();
