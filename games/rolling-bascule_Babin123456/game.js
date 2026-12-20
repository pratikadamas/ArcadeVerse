(() => {
  'use strict';

  const canvas = document.getElementById('bridgeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const angleEl = document.getElementById('angleDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const torqueSlider = document.getElementById('torqueSlider');
  const torqueVal = document.getElementById('torqueVal');
  const liftBtn = document.getElementById('liftBtn');
  const lowerBtn = document.getElementById('lowerBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let spanAngle = 0;
  let targetDir = 0;
  let shipX = W + 60;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    spanAngle = 0;
    targetDir = 0;
    shipX = W - 60;
    statusEl.textContent = `Vessel ${stage}: Raise the rolling-lift span past 65 deg before the mast arrives!`;
    updateHud();
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    angleEl.textContent = `${Math.round(spanAngle)} deg`;
    angleEl.style.color = spanAngle >= 65 ? '#4ade80' : '#f59e0b';
    scoreEl.textContent = String(score);
  }

  function step(dt) {
    const torque = parseInt(torqueSlider.value, 10);
    if (targetDir !== 0) {
      spanAngle = Math.max(0, Math.min(82, spanAngle + targetDir * (22 + torque * 0.45) * dt));
    }

    shipX -= (75 + stage * 10) * dt;
    if (shipX <= 360) {
      if (spanAngle >= 65) {
        score += 130 + stage * 15;
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        score = Math.max(0, score - 30);
        statusEl.textContent = 'Mast clearance failed! Raise the bascule earlier with higher torque.';
        setupStage(stage);
      }
    }

    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // River channel
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 320, W, H - 320);

    // Masonry abutment pier
    ctx.fillStyle = '#475569';
    ctx.fillRect(100, 260, 170, 200);

    // Rolling-lift bascule leaf
    const rad = (-spanAngle * Math.PI) / 180;
    ctx.save();
    ctx.translate(270, 265);
    ctx.rotate(rad);
    ctx.fillStyle = spanAngle >= 65 ? '#4ade80' : '#f59e0b';
    ctx.fillRect(0, -14, 290, 22);
    ctx.restore();

    // Approaching tall-masted vessel
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(shipX - 38, 300, 76, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(shipX - 4, 150, 8, 150);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  torqueSlider.addEventListener('input', () => { torqueVal.textContent = torqueSlider.value; });
  liftBtn.addEventListener('click', () => { targetDir = 1; });
  lowerBtn.addEventListener('click', () => { targetDir = -1; });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); targetDir = 1; }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  setupStage(1);
  rafId = requestAnimationFrame(loop);
})();
