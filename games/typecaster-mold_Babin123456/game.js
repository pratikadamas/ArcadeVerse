(() => {
  const canvas = document.getElementById('typeCanvas');
  const ctx = canvas.getContext('2d');
  const sortEl = document.getElementById('sortDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const tempSlider = document.getElementById('tempSlider');
  const tempVal = document.getElementById('tempVal');
  const castBtn = document.getElementById('castBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const GLYPHS = ['A', 'B', 'G', 'M', 'Q', 'R', 'S', 'W', '&', 'Z'];
  let sortIdx = 1;
  let score = 0;
  let phase = 0;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    const t = parseInt(tempSlider.value, 10);
    sortEl.textContent = `${sortIdx} / 10`;
    tempEl.textContent = `${t} C`;
    tempEl.style.color = t >= 320 && t <= 360 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function pourCast() {
    const t = parseInt(tempSlider.value, 10);
    const norm = (Math.sin(phase) + 1) / 2;
    const tempOk = t >= 320 && t <= 360;
    const jerkOk = norm >= 0.38 && norm <= 0.62;
    if (tempOk && jerkOk) {
      score += 120 + sortIdx * 15;
      sortIdx = sortIdx >= 10 ? 1 : sortIdx + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    phase += dt * 2.4;
    ctx.clearRect(0, 0, W, H);

    // Copper matrix glyph
    ctx.fillStyle = '#92400e';
    ctx.fillRect(W / 2 - 90, 95, 180, 180);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 110px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(GLYPHS[(sortIdx - 1) % GLYPHS.length], W / 2, 185);

    // Jerk timing bar
    ctx.fillStyle = '#27272a';
    ctx.fillRect(150, 345, 600, 26);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(150 + 600 * 0.38, 345, 600 * 0.24, 26);
    const norm = (Math.sin(phase) + 1) / 2;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(150 + norm * 600 - 5, 338, 10, 40);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    rafId = requestAnimationFrame(loop);
  }

  tempSlider.addEventListener('input', () => { tempVal.textContent = tempSlider.value; updateHud(); });
  castBtn.addEventListener('click', pourCast);
  resetBtn.addEventListener('click', () => { sortIdx = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pourCast(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();
