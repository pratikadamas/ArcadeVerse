(() => {
  const canvas = document.getElementById('strobeCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const trueRpmEl = document.getElementById('trueRpmDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const rpmSlider = document.getElementById('rpmSlider');
  const rpmVal = document.getElementById('rpmVal');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let trueRpm = 1200;
  let angle = 0;
  let rafId = null;
  let lastTime = performance.now();

  function setupLevel(lvl) {
    trueRpm = 600 + ((lvl * 280) % 2600);
    updateHud();
  }

  function updateHud() {
    levelEl.textContent = `${level} / 10`;
    trueRpmEl.textContent = `${trueRpm}`;
    scoreEl.textContent = `${score}`;
  }

  function draw(dt) {
    const fpm = parseInt(rpmSlider.value, 10);
    const slip = (trueRpm - fpm) * 0.01;
    angle += slip * dt;

    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;

    // Spinning shaft face
    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = Math.abs(trueRpm - fpm) <= 40 ? '#4ade80' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Keyway marker
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -120, 20, 50);
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    rafId = requestAnimationFrame(loop);
  }

  function lockRpm() {
    const fpm = parseInt(rpmSlider.value, 10);
    if (Math.abs(fpm - trueRpm) <= 40) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  rpmSlider.addEventListener('input', () => { rpmVal.textContent = rpmSlider.value; });
  lockBtn.addEventListener('click', lockRpm);
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockRpm(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  setupLevel(1);
  rafId = requestAnimationFrame(loop);
})();
