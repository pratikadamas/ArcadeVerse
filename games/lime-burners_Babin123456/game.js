(() => {
  'use strict';

  const canvas = document.getElementById('kilnCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const yieldEl = document.getElementById('yieldDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const chalkBtn = document.getElementById('chalkBtn');
  const coalBtn = document.getElementById('coalBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let temp = 940;
  let yieldPct = 0;
  let layers = ['chalk', 'coal', 'chalk', 'coal'];
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    tempEl.textContent = `${Math.round(temp)} C`;
    tempEl.style.color = temp >= 900 && temp <= 1000 ? '#4ade80' : '#f87171';
    yieldEl.textContent = `${Math.round(yieldPct)}%`;
    scoreEl.textContent = String(score);
  }

  function charge(kind) {
    layers.unshift(kind);
    if (layers.length > 6) layers.pop();
    if (kind === 'chalk') {
      temp = Math.max(820, temp - 36);
      yieldPct = Math.min(100, yieldPct + 14);
    } else {
      temp = Math.min(1090, temp + 48);
    }
    if (yieldPct >= 100) {
      yieldPct = 0;
      score += 140 + stage * 15;
      stage = stage >= 10 ? 1 : stage + 1;
      statusEl.textContent = `Batch calcined! Starting kiln run ${stage}.`;
    }
    updateHud();
  }

  function step(dt) {
    temp = Math.max(800, temp - (6 + stage * 0.8) * dt);
    if (temp >= 900 && temp <= 1000) {
      yieldPct = Math.min(100, yieldPct + 4 * dt);
    }
    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Draw-kiln shaft
    ctx.fillStyle = '#44403c';
    ctx.fillRect(260, 60, 380, 340);

    // Stacked alternating layers
    layers.forEach((l, i) => {
      ctx.fillStyle = l === 'chalk' ? '#e7e5e4' : '#1c1917';
      ctx.fillRect(285, 85 + i * 48, 330, 42);
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  chalkBtn.addEventListener('click', () => charge('chalk'));
  coalBtn.addEventListener('click', () => charge('coal'));
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; temp = 940; yieldPct = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'ArrowLeft') charge('chalk');
    if (e.key === 'd' || e.key === 'ArrowRight') charge('coal');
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
