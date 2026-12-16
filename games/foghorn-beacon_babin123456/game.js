(() => {
  const canvas = document.getElementById('fog-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    goal: { x: 680, y: 120 + ((i * 57) % 240) },
    stacks: [
      { x: 260, y: 160 + (i % 3) * 45, r: 30, ping: 0 },
      { x: 430, y: 310 - (i % 4) * 38, r: 34, ping: 0 },
      { x: 560, y: 200 + (i % 2) * 60, r: 28, ping: 0 },
    ],
  }));

  const state = {
    levelIdx: 0,
    x: 80,
    y: 240,
    hdgDeg: 90,
    sailing: false,
    won: false,
    failed: false,
    pulseR: 0,
    pulsing: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    echo: document.getElementById('hud-echo'),
    range: document.getElementById('hud-range'),
    ctrlHdg: document.getElementById('ctrl-hdg'),
    valHdg: document.getElementById('val-hdg'),
    btnHorn: document.getElementById('btn-horn'),
    btnSail: document.getElementById('btn-sail'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  let audioCtx = null;

  function playHorn() {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    if (!AudioC) return;
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new AudioC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 110;
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.46);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.x = 80;
    state.y = 240;
    state.sailing = false;
    state.won = false;
    state.failed = false;
    state.pulsing = false;
    state.pulseR = 0;
    LEVELS[idx].stacks.forEach((s) => { s.ping = 0; });
    els.btnNext.disabled = true;
    els.status.textContent = 'Sound foghorn to ping nearby sea stacks.';
  }

  els.ctrlHdg.addEventListener('input', () => {
    state.hdgDeg = parseInt(els.ctrlHdg.value, 10);
    els.valHdg.textContent = `${String(state.hdgDeg).padStart(3, '0')} deg`;
  });
  els.btnHorn.addEventListener('click', () => {
    state.pulsing = true;
    state.pulseR = 0;
    playHorn();
    const lv = LEVELS[state.levelIdx];
    const nearest = Math.min(...lv.stacks.map((s) => Math.hypot(s.x - state.x, s.y - state.y)));
    els.echo.textContent = `${Math.round((nearest * 2) / 0.34)} ms`;
  });
  els.btnSail.addEventListener('click', () => {
    state.sailing = !state.sailing;
    els.btnSail.textContent = state.sailing ? 'All Stop' : 'Ahead Slow';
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

    if (state.sailing && !state.won && !state.failed) {
      const rad = ((state.hdgDeg - 90) * Math.PI) / 180;
      state.x += Math.cos(rad) * 42 * dt;
      state.y += Math.sin(rad) * 42 * dt;
      if (Math.hypot(state.x - lv.goal.x, state.y - lv.goal.y) < 24) {
        state.won = true;
        state.sailing = false;
        els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
        els.status.textContent = 'Harbor beacon reached safely in dense fog!';
      } else if (lv.stacks.some((s) => Math.hypot(state.x - s.x, state.y - s.y) < s.r)) {
        state.failed = true;
        state.sailing = false;
        els.status.textContent = 'Struck submerged sea stack! Reset to retry.';
      }
    }

    if (state.pulsing) {
      state.pulseR += 280 * dt;
      for (const s of lv.stacks) {
        if (Math.abs(Math.hypot(s.x - state.x, s.y - state.y) - state.pulseR) < 18) {
          s.ping = 1.0;
        }
      }
      if (state.pulseR > 760) state.pulsing = false;
    }
    lv.stacks.forEach((s) => { s.ping = Math.max(0, s.ping - dt * 0.35); });

    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.range.textContent = `${Math.round(Math.hypot(state.x - lv.goal.x, state.y - lv.goal.y))} m`;
    draw(lv);
    requestAnimationFrame(tick);
  }

  function draw(lv) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#050b11';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Goal beacon
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(lv.goal.x, lv.goal.y, 12, 0, Math.PI * 2);
    ctx.fill();

    // Sea stacks (visible via echo ping)
    for (const s of lv.stacks) {
      if (s.ping > 0.02 || state.failed) {
        ctx.fillStyle = `rgba(239, 68, 68, ${state.failed ? 0.8 : s.ping})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Acoustic pulse ring
    if (state.pulsing) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(state.x, state.y, state.pulseR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ship
    ctx.fillStyle = '#e6f1fa';
    ctx.beginPath();
    ctx.arc(state.x, state.y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  loadLevel(0);
  requestAnimationFrame(tick);
})();
