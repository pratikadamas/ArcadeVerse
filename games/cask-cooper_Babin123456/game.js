(() => {
  const canvas = document.getElementById('cooperCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const sealEl = document.getElementById('sealDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const bevelSlider = document.getElementById('bevelSlider');
  const hoopSlider = document.getElementById('hoopSlider');
  const bevelVal = document.getElementById('bevelVal');
  const hoopVal = document.getElementById('hoopVal');
  const testBtn = document.getElementById('testBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let targetBevel = 11.2;

  function setupLevel(lvl) {
    const staves = 14 + (lvl % 6) * 2;
    targetBevel = +(180 / staves).toFixed(1);
    updateHud();
    draw();
  }

  function isSealed() {
    const b = parseFloat(bevelSlider.value);
    const h = parseInt(hoopSlider.value, 10);
    return Math.abs(b - targetBevel) <= 0.4 && h >= 75 && h <= 95;
  }

  function updateHud() {
    const ok = isSealed();
    levelEl.textContent = `${level} / 10`;
    targetEl.textContent = `${targetBevel.toFixed(1)} deg`;
    sealEl.textContent = ok ? 'Watertight' : 'Weeping';
    sealEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    const hoop = parseInt(hoopSlider.value, 10);

    // Oak barrel body
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 130, 165, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Iron hoops
    [-95, -35, 35, 95].forEach((dy) => {
      ctx.fillStyle = hoop >= 75 && hoop <= 95 ? '#94a3b8' : '#475569';
      ctx.fillRect(cx - 122, cy + dy - 6, 244, 12);
    });
  }

  function testCask() {
    if (isSealed()) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  bevelSlider.addEventListener('input', () => { bevelVal.textContent = parseFloat(bevelSlider.value).toFixed(1); updateHud(); draw(); });
  hoopSlider.addEventListener('input', () => { hoopVal.textContent = hoopSlider.value; updateHud(); draw(); });
  testBtn.addEventListener('click', testCask);
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); testCask(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLevel(1);
})();
