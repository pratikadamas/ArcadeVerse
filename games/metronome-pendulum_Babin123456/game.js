(() => {
  const canvas = document.getElementById('clockCanvas');
  const ctx = canvas.getContext('2d');
  const ratioEl = document.getElementById('ratioDisplay');
  const lockEl = document.getElementById('lockDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const bobSlider = document.getElementById('bobSlider');
  const bobVal = document.getElementById('bobVal');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const RATIOS = [
    { label: '3 : 2', val: 1.50 },
    { label: '4 : 3', val: 1.33 },
    { label: '5 : 4', val: 1.25 },
    { label: '2 : 1', val: 2.00 }
  ];
  let idx = 0;
  let score = 0;
  let t = 0;
  let lastTime = performance.now();

  function isLocked() {
    return Math.abs(parseFloat(bobSlider.value) - RATIOS[idx].val) <= 0.05;
  }

  function updateHud() {
    const ok = isLocked();
    ratioEl.textContent = RATIOS[idx].label;
    lockEl.textContent = ok ? 'Sympathetic Lock' : 'Drifting';
    lockEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function lockEscapement() {
    if (isLocked()) {
      score += 120;
      idx = (idx + 1) % RATIOS.length;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    t += dt * 3;
    ctx.clearRect(0, 0, W, H);

    // Shared wooden beam
    ctx.fillStyle = '#78350f';
    ctx.fillRect(180, 90, 540, 16);

    const a1 = Math.sin(t) * 0.45;
    const a2 = Math.sin(t * parseFloat(bobSlider.value)) * 0.45;

    [[300, a1], [600, a2]].forEach(([px, ang]) => {
      const bx = px + Math.sin(ang) * 230;
      const by = 106 + Math.cos(ang) * 230;
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px, 106);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(bx, by, 22, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  bobSlider.addEventListener('input', () => { bobVal.textContent = parseFloat(bobSlider.value).toFixed(2); updateHud(); });
  lockBtn.addEventListener('click', lockEscapement);
  resetBtn.addEventListener('click', () => { idx = 0; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockEscapement(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
