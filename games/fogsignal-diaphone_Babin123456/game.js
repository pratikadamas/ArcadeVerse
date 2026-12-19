(() => {
  const canvas = document.getElementById('hornCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const streakEl = document.getElementById('streakDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const blastBtn = document.getElementById('blastBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let streak = 0;
  let score = 0;
  let phase = 0;
  let rafId = null;
  let audioCtx = null;
  let lastTime = performance.now();

  function updateHud() {
    levelEl.textContent = `${level} / 10`;
    streakEl.textContent = `${streak}`;
    scoreEl.textContent = `${score}`;
  }

  function playBlast() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(98, now + 0.45);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.55);
    } catch (_) {}
  }

  function soundDiaphone() {
    const norm = (Math.sin(phase) + 1) / 2;
    if (norm >= 0.40 && norm <= 0.60) {
      streak += 1;
      score += 100 + streak * 15;
      if (streak % 3 === 0) level = level >= 10 ? 1 : level + 1;
      playBlast();
    } else {
      streak = 0;
      score = Math.max(0, score - 20);
    }
    updateHud();
  }

  function draw(dt) {
    phase += dt * (2.1 + level * 0.2);
    ctx.clearRect(0, 0, W, H);

    // Cylinder housing
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(150, 170, 600, 120);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.fillRect(390, 170, 120, 120);

    // Slotted piston
    const norm = (Math.sin(phase) + 1) / 2;
    const px = 180 + norm * 540;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(px - 24, 182, 48, 96);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    rafId = requestAnimationFrame(loop);
  }

  blastBtn.addEventListener('click', soundDiaphone);
  resetBtn.addEventListener('click', () => { level = 1; streak = 0; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); soundDiaphone(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();
