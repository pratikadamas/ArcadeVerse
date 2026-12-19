(() => {
  const canvas = document.getElementById('tanCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const barkSlider = document.getElementById('barkSlider');
  const barkVal = document.getElementById('barkVal');
  const soakBtn = document.getElementById('soakBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let stage = 1;
  let score = 0;

  function getTargetBark() {
    return 4 + stage * 3;
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    targetEl.textContent = `${getTargetBark()} deg Bk`;
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const bk = parseInt(barkSlider.value, 10);
    const alpha = Math.min(0.95, 0.25 + bk / 42);

    // Tanning pit
    ctx.fillStyle = '#292524';
    ctx.fillRect(160, 120, 580, 240);
    ctx.fillStyle = `rgba(146, 64, 14, ${alpha})`;
    ctx.fillRect(180, 150, 540, 190);

    // Rawhide suspended in pit
    ctx.fillStyle = Math.abs(bk - getTargetBark()) <= 2 ? '#fcd34d' : '#a8a29e';
    ctx.fillRect(320, 175, 260, 140);
  }

  function transferHide() {
    const bk = parseInt(barkSlider.value, 10);
    if (Math.abs(bk - getTargetBark()) <= 2) {
      score += 110 + stage * 15;
      stage = stage >= 10 ? 1 : stage + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  barkSlider.addEventListener('input', () => { barkVal.textContent = barkSlider.value; draw(); });
  soakBtn.addEventListener('click', transferHide);
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); transferHide(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  draw();
})();
