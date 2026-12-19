(() => {
  const canvas = document.getElementById('roseCanvas');
  const ctx = canvas.getContext('2d');
  const rosetteEl = document.getElementById('rosetteDisplay');
  const streakEl = document.getElementById('streakDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const cutBtn = document.getElementById('cutBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let rosette = 1;
  let streak = 0;
  let score = 0;
  let angle = 0;
  let lastTime = performance.now();

  function updateHud() {
    rosetteEl.textContent = `${rosette} / 10`;
    streakEl.textContent = `${streak}`;
    scoreEl.textContent = `${score}`;
  }

  function cutLobe() {
    const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dist = Math.min(norm, Math.PI * 2 - norm);
    if (dist < 0.35) {
      streak += 1;
      score += 100 + streak * 15;
      if (streak % 3 === 0) rosette = rosette >= 10 ? 1 : rosette + 1;
    } else {
      streak = 0;
      score = Math.max(0, score - 20);
    }
    updateHud();
  }

  function draw(dt) {
    angle += dt * (2.2 + rosette * 0.2);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;

    // Guilloche rosette
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const lobes = 6 + rosette;
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const r = 125 + Math.cos(a * lobes + angle) * 18;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Top burin index
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(cx - 8, cy - 165, 16, 16);

    // Chuck timing dot
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx + Math.sin(angle) * 135, cy - Math.cos(angle) * 135, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  cutBtn.addEventListener('click', cutLobe);
  resetBtn.addEventListener('click', () => { rosette = 1; streak = 0; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); cutLobe(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
