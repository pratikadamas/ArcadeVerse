(() => {
  'use strict';

  const canvas = document.getElementById('gateCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const logsEl = document.getElementById('logsDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const flashBtn = document.getElementById('flashBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CHUTE_X = W / 2;

  let stage = 1;
  let passed = 0;
  let score = 0;
  let logX = 140;
  let dir = 1;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    logsEl.textContent = `${passed} / 6`;
    scoreEl.textContent = String(score);
  }

  function tripGate() {
    if (Math.abs(logX - CHUTE_X) <= 68) {
      passed += 1;
      score += 100 + stage * 15;
      if (passed >= 6) {
        passed = 0;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Run cleared! Advancing to splashdam ${stage}.`;
      } else {
        statusEl.textContent = `Log flushed down chute! ${6 - passed} remaining.`;
      }
      logX = 140;
    } else {
      score = Math.max(0, score - 20);
      statusEl.textContent = 'Missed chute — wait until the log enters the green center zone!';
    }
    updateHud();
  }

  function render(dt) {
    const speed = 175 + stage * 22;
    logX += dir * speed * dt;
    if (logX > W - 120 || logX < 120) dir *= -1;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#075985';
    ctx.fillRect(0, 80, W, H - 160);

    // Mill intake grates (avoid)
    ctx.fillStyle = '#334155';
    ctx.fillRect(100, 120, 180, 220);
    ctx.fillRect(W - 280, 120, 180, 220);

    // Open river chute (target)
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.fillRect(CHUTE_X - 70, 80, 140, H - 160);

    // Floating timber log
    ctx.fillStyle = Math.abs(logX - CHUTE_X) <= 68 ? '#4ade80' : '#b45309';
    ctx.fillRect(logX - 42, H / 2 - 14, 84, 28);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  flashBtn.addEventListener('click', tripGate);
  resetBtn.addEventListener('click', () => { stage = 1; passed = 0; score = 0; logX = 140; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); tripGate(); }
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
