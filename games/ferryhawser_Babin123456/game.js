(() => {
  const canvas = document.getElementById('riverCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const flowEl = document.getElementById('flowDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const rudderSlider = document.getElementById('rudderSlider');
  const rudderVal = document.getElementById('rudderVal');
  const flipBtn = document.getElementById('flipBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let ferryX = 110;
  let targetBank = 'right';
  let logs = [];
  let rafId = null;
  let lastTime = performance.now();

  function setupLevel(lvl) {
    logs = [];
    const count = 3 + lvl;
    for (let i = 0; i < count; i++) {
      logs.push({
        x: 200 + ((i * 117) % (W - 400)),
        y: (i * 95) % H,
        speed: 75 + lvl * 12,
        len: 36 + (i % 3) * 14
      });
    }
    updateHud();
  }

  function updateHud() {
    levelEl.textContent = `${level} / 10`;
    flowEl.textContent = `${(3.5 + level * 0.4).toFixed(1)} kt`;
    scoreEl.textContent = `${score}`;
  }

  function step(dt) {
    const ang = (parseInt(rudderSlider.value, 10) * Math.PI) / 180;
    const flow = 95 + level * 14;
    const vx = Math.sin(ang * 2) * flow * 1.1;
    ferryX = Math.max(75, Math.min(W - 75, ferryX + vx * dt));

    if (targetBank === 'right' && ferryX >= W - 85) {
      score += 120 + level * 15;
      targetBank = 'left';
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else if (targetBank === 'left' && ferryX <= 85) {
      score += 120 + level * 15;
      targetBank = 'right';
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    }

    ctx.clearRect(0, 0, W, H);

    // River banks & slipways
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 70, H);
    ctx.fillRect(W - 70, 0, 70, H);
    ctx.fillStyle = targetBank === 'right' ? '#4ade80' : '#64748b';
    ctx.fillRect(W - 70, H / 2 - 40, 20, 80);
    ctx.fillStyle = targetBank === 'left' ? '#4ade80' : '#64748b';
    ctx.fillRect(50, H / 2 - 40, 20, 80);

    // Overhead hawser cable
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(70, 80);
    ctx.lineTo(W - 70, 80);
    ctx.stroke();

    // Bridle line to ferry
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(ferryX, 80);
    ctx.lineTo(ferryX, H / 2);
    ctx.stroke();

    // Floating timber logs
    logs.forEach((lg) => {
      lg.y += lg.speed * dt;
      if (lg.y > H + 30) lg.y = -30;
      ctx.fillStyle = '#92400e';
      ctx.fillRect(lg.x - 6, lg.y - lg.len / 2, 12, lg.len);

      if (Math.abs(lg.x - ferryX) < 22 && Math.abs(lg.y - H / 2) < lg.len / 2 + 12) {
        score = Math.max(0, score - 15);
        ferryX = targetBank === 'right' ? 95 : W - 95;
        updateHud();
      }
    });

    // Reaction ferry hull
    ctx.save();
    ctx.translate(ferryX, H / 2);
    ctx.rotate(ang * 0.6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-26, -12, 52, 24);
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    rafId = requestAnimationFrame(loop);
  }

  rudderSlider.addEventListener('input', () => { rudderVal.textContent = rudderSlider.value; });
  flipBtn.addEventListener('click', () => {
    rudderSlider.value = String(-parseInt(rudderSlider.value, 10));
    rudderVal.textContent = rudderSlider.value;
  });
  resetBtn.addEventListener('click', () => { level = 1; score = 0; ferryX = 110; targetBank = 'right'; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); flipBtn.click(); }
    if (e.key === 'ArrowRight' || e.key === 'd') {
      rudderSlider.value = String(Math.min(45, parseInt(rudderSlider.value, 10) + 5));
      rudderVal.textContent = rudderSlider.value;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a') {
      rudderSlider.value = String(Math.max(-45, parseInt(rudderSlider.value, 10) - 5));
      rudderVal.textContent = rudderSlider.value;
    }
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
