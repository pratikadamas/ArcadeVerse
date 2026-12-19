(() => {
  const canvas = document.getElementById('sawCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const angleSlider = document.getElementById('angleSlider');
  const angleVal = document.getElementById('angleVal');
  const cutBtn = document.getElementById('cutBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const RATIOS = [
    { label: '1 : 8', deg: 7.1 },
    { label: '1 : 7', deg: 8.1 },
    { label: '1 : 6', deg: 9.5 },
    { label: '1 : 5', deg: 11.3 }
  ];
  let level = 1;
  let score = 0;

  function getTarget() {
    return RATIOS[(level - 1) % RATIOS.length];
  }

  function updateHud() {
    const t = getTarget();
    levelEl.textContent = `${level} / 10`;
    targetEl.textContent = `${t.label} (${t.deg} deg)`;
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Hardwood board
    ctx.fillStyle = '#92400e';
    ctx.fillRect(180, 120, 540, 260);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(180, 120, 540, 260);

    // Baseline gauge line
    ctx.strokeStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(180, 300);
    ctx.lineTo(720, 300);
    ctx.stroke();

    // Target kerf line vs current saw line
    const t = getTarget();
    const cur = parseFloat(angleSlider.value);
    const dxTarget = Math.tan((t.deg * Math.PI) / 180) * 180;
    const dxCur = Math.tan((cur * Math.PI) / 180) * 180;

    ctx.strokeStyle = 'rgba(74, 222, 128, 0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(450, 120);
    ctx.lineTo(450 + dxTarget, 300);
    ctx.stroke();

    ctx.strokeStyle = Math.abs(cur - t.deg) <= 0.3 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(450, 120);
    ctx.lineTo(450 + dxCur, 300);
    ctx.stroke();
  }

  function cutKerf() {
    const t = getTarget();
    const cur = parseFloat(angleSlider.value);
    if (Math.abs(cur - t.deg) <= 0.3) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  angleSlider.addEventListener('input', () => { angleVal.textContent = parseFloat(angleSlider.value).toFixed(1); draw(); });
  cutBtn.addEventListener('click', cutKerf);
  resetBtn.addEventListener('click', () => { level = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); cutKerf(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  updateHud();
  draw();
})();
