(() => {
  const canvas = document.getElementById('safe-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    combo: [(17 + i * 11) % 100, (53 + i * 7) % 100, (82 + i * 13) % 100],
    tol: Math.max(2, 4 - Math.floor(i / 5)),
  }));

  const state = {
    levelIdx: 0,
    dial: 0,
    gateIdx: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    dial: document.getElementById('hud-dial'),
    gates: document.getElementById('hud-gates'),
    ctrlDial: document.getElementById('ctrl-dial'),
    valDial: document.getElementById('val-dial'),
    meterFill: document.getElementById('meter-fill'),
    btnLock: document.getElementById('btn-lock'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.gateIdx = 0;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = 'Sweep the dial to find Tumbler 1 contact point.';
    render();
  }

  function signalStrength() {
    if (state.won) return 100;
    const lv = LEVELS[state.levelIdx];
    const target = lv.combo[state.gateIdx];
    const diff = Math.min(Math.abs(state.dial - target), 100 - Math.abs(state.dial - target));
    return Math.max(5, Math.round(100 * Math.exp(-(diff * diff) / 36)));
  }

  els.ctrlDial.addEventListener('input', () => {
    state.dial = parseInt(els.ctrlDial.value, 10);
    render();
  });

  els.btnLock.addEventListener('click', () => {
    if (state.won) return;
    const lv = LEVELS[state.levelIdx];
    const target = lv.combo[state.gateIdx];
    const diff = Math.min(Math.abs(state.dial - target), 100 - Math.abs(state.dial - target));
    if (diff <= lv.tol) {
      state.gateIdx += 1;
      if (state.gateIdx >= 3) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Vault unlocked! All 3 tumbler gates seated.';
      } else {
        els.status.textContent = `Gate ${state.gateIdx} locked! Now find Tumbler ${state.gateIdx + 1}.`;
      }
    } else {
      els.status.textContent = 'Missed gate notch! Listen to the contact-point meter.';
    }
    render();
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function render() {
    const lv = LEVELS[state.levelIdx];
    const sig = signalStrength();
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.dial.textContent = String(state.dial).padStart(2, '0');
    els.valDial.textContent = String(state.dial).padStart(2, '0');
    els.gates.textContent = `${state.gateIdx} / 3`;
    els.meterFill.style.width = `${sig}%`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a0c0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = 260, cy = 260, r = 190;
    ctx.strokeStyle = '#2b323d';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const ang = (state.dial / 100) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = state.won ? '#34d399' : '#eab308';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * (r - 20), cy + Math.sin(ang) * (r - 20));
    ctx.stroke();

    ctx.fillStyle = '#eceff4';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.dial).padStart(2, '0'), cx, cy + 10);
  }

  loadLevel(0);
})();
