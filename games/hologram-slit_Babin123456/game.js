(() => {
  const canvas = document.getElementById('optCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const lockEl = document.getElementById('lockDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const pinSlider = document.getElementById('pinSlider');
  const pinVal = document.getElementById('pinVal');
  const exposeBtn = document.getElementById('exposeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let targetY = 12;

  function setupLevel(lvl) {
    targetY = (lvl % 2 === 0 ? 1 : -1) * (6 + (lvl % 5) * 6);
    updateHud();
    draw();
  }

  function isLocked() {
    return Math.abs(parseInt(pinSlider.value, 10) - targetY) <= 4;
  }

  function updateHud() {
    const ok = isLocked();
    levelEl.textContent = `${level} / 10`;
    lockEl.textContent = ok ? 'Clean TEM00' : 'Clipped';
    lockEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const curY = parseInt(pinSlider.value, 10);
    const ok = isLocked();

    // Laser beam path
    ctx.strokeStyle = ok ? '#4ade80' : '#f43f5e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(60, H / 2 + targetY * 2);
    ctx.lineTo(W / 2, H / 2 + targetY * 2);
    ctx.stroke();

    // Spatial filter aperture plate
    ctx.fillStyle = '#475569';
    ctx.fillRect(W / 2 - 8, 60, 16, H / 2 + curY * 2 - 78);
    ctx.fillRect(W / 2 - 8, H / 2 + curY * 2 + 18, 16, H - 60);

    // Output beam if aligned
    if (ok) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(W / 2, H / 2 + targetY * 2);
      ctx.lineTo(W - 60, H / 2 + targetY * 2);
      ctx.stroke();
    }
  }

  function exposePlate() {
    if (isLocked()) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  pinSlider.addEventListener('input', () => { pinVal.textContent = pinSlider.value; updateHud(); draw(); });
  exposeBtn.addEventListener('click', exposePlate);
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); exposePlate(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupLevel(1);
})();
