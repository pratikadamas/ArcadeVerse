(() => {
  const canvas = document.getElementById('tram-canvas');
  const ctx = canvas.getContext('2d');

  const SHIFTS = Array.from({ length: 10 }, (_, i) => ({ wind: 14 + i * 3 }));
  const state = { shiftIdx: 0, pos: 0, speed: 5, sway: 0, swayVel: 0, done: false, failed: false, lastTime: performance.now() };

  const el = {
    shiftLabel: document.getElementById('shift-label'),
    progVal: document.getElementById('prog-val'),
    swayVal: document.getElementById('sway-val'),
    windVal: document.getElementById('wind-val'),
    speedSlider: document.getElementById('speed-slider'),
    speedReadout: document.getElementById('speed-readout'),
    btnBrake: document.getElementById('btn-brake'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadShift(idx) {
    state.shiftIdx = idx; state.pos = 0; state.sway = 0; state.swayVel = 0; state.done = false; state.failed = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Slow down through tower sheaves (33% and 66%) to keep cabin sway under 14 deg.';
    updateHUD();
  }

  function updateHUD() {
    el.shiftLabel.textContent = `${state.shiftIdx + 1} / ${SHIFTS.length}`;
    el.progVal.textContent = `${Math.round(state.pos * 100)}%`;
    el.swayVal.textContent = `${Math.abs(state.sway).toFixed(1)} deg`;
    el.windVal.textContent = `${SHIFTS[state.shiftIdx].wind} kt`;
    el.speedReadout.textContent = state.speed.toFixed(1);
  }

  function step(dt) {
    if (state.done || state.failed) return;
    const wind = SHIFTS[state.shiftIdx].wind;
    state.pos = Math.min(1, state.pos + (state.speed * 0.012) * dt);
    const gust = Math.sin(performance.now() * 0.0025) * (wind * 0.25);
    state.swayVel += (gust - state.sway * 1.8 - state.swayVel * 0.7) * dt;
    state.sway += state.swayVel * dt * 5;

    const nearTower = Math.abs(state.pos - 0.33) < 0.03 || Math.abs(state.pos - 0.66) < 0.03;
    if ((nearTower && state.speed > 5.5) || Math.abs(state.sway) > 18) {
      state.failed = true;
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Sheave derailment / excessive sway! Reset and slow down at towers.';
    } else if (state.pos >= 1) {
      state.done = true;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Summit station reached safely!';
      el.btnNext.disabled = state.shiftIdx >= SHIFTS.length - 1;
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Mountain profile
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, 440); ctx.lineTo(250, 260); ctx.lineTo(500, 190); ctx.lineTo(760, 90); ctx.lineTo(760, 440);
    ctx.closePath(); ctx.fill();

    // Towers
    [0.33, 0.66].forEach((t) => {
      const tx = 40 + t * 680;
      const ty = 340 - t * 230;
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + 80); ctx.stroke();
    });

    // Cable
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(40, 340); ctx.lineTo(720, 110); ctx.stroke();

    // Cabin
    const cx = 40 + state.pos * 680;
    const cy = 340 - state.pos * 230;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((state.sway * Math.PI) / 180);
    ctx.strokeStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.stroke();
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(-14, 22, 28, 18);
    ctx.restore();
    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.speedSlider.addEventListener('input', (e) => { state.speed = Number(e.target.value); updateHUD(); });
  el.btnBrake.addEventListener('click', () => { state.sway *= 0.45; state.swayVel *= 0.2; });
  el.btnReset.addEventListener('click', () => loadShift(state.shiftIdx));
  el.btnNext.addEventListener('click', () => { if (state.shiftIdx < SHIFTS.length - 1) loadShift(state.shiftIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadShift(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();
