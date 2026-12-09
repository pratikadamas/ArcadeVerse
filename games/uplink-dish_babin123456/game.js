(() => {
  const canvas = document.getElementById('dish-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    baseAz: 120 + (i * 29) % 140,
    baseEl: 30 + (i * 11) % 45,
    dopplerKHz: ((i % 5) - 2) * 4.5,
  }));

  const state = {
    levelIdx: 0,
    az: 180,
    el: 45,
    dop: 0,
    packets: 0,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    snr: document.getElementById('hud-snr'),
    pkt: document.getElementById('hud-pkt'),
    ctrlAz: document.getElementById('ctrl-az'),
    ctrlEl: document.getElementById('ctrl-el'),
    ctrlDop: document.getElementById('ctrl-dop'),
    valAz: document.getElementById('val-az'),
    valEl: document.getElementById('val-el'),
    valDop: document.getElementById('val-dop'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.packets = 0;
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = `Flyby ${idx + 1}: Doppler shift ~${LEVELS[idx].dopplerKHz.toFixed(1)} kHz. Lock SNR >= 12 dB.`;
  }

  els.ctrlAz.addEventListener('input', () => {
    state.az = parseInt(els.ctrlAz.value, 10);
    els.valAz.textContent = `${state.az} deg`;
  });
  els.ctrlEl.addEventListener('input', () => {
    state.el = parseInt(els.ctrlEl.value, 10);
    els.valEl.textContent = `${state.el} deg`;
  });
  els.ctrlDop.addEventListener('input', () => {
    state.dop = parseFloat(els.ctrlDop.value);
    els.valDop.textContent = `${state.dop.toFixed(1)} kHz`;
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

    const targetAz = lv.baseAz + Math.sin(now * 0.0005) * 18;
    const targetEl = lv.baseEl + Math.cos(now * 0.0004) * 10;
    const azErr = Math.abs(state.az - targetAz);
    const elErr = Math.abs(state.el - targetEl);
    const dopErr = Math.abs(state.dop - lv.dopplerKHz);
    const snr = Math.max(0, 22 * Math.exp(-(azErr * azErr) / 400 - (elErr * elErr) / 160 - (dopErr * dopErr) / 25));

    if (!state.won && snr >= 12) {
      state.packets = Math.min(100, state.packets + 30 * dt);
      if (state.packets >= 100) {
        state.won = true;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = '100% telemetry packets locked and decoded!';
      }
    }

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.snr.textContent = `${snr.toFixed(1)} dB`;
    els.pkt.textContent = `${Math.round(state.packets)} / 100%`;

    draw(targetAz, targetEl, snr);
    requestAnimationFrame(tick);
  }

  function draw(targetAz, targetEl, snr) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#04070e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tx = (targetAz / 360) * canvas.width;
    const ty = canvas.height - (targetEl / 90) * canvas.height;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, 14, 0, Math.PI * 2);
    ctx.stroke();

    const dx = (state.az / 360) * canvas.width;
    const dy = canvas.height - (state.el / 90) * canvas.height;
    ctx.strokeStyle = snr >= 12 ? '#34d399' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(dx - 16, dy);
    ctx.lineTo(dx + 16, dy);
    ctx.moveTo(dx, dy - 16);
    ctx.lineTo(dx, dy + 16);
    ctx.stroke();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
