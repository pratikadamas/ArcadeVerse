(() => {
  'use strict';

  const canvas = document.getElementById('scullCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const distEl = document.getElementById('distDisplay');
  const streakEl = document.getElementById('streakDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const strokeBtn = document.getElementById('strokeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let dist = 0;
  let streak = 0;
  let score = 0;
  let phase = 0;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    distEl.textContent = `${Math.round(dist)} / 2000 m`;
    streakEl.textContent = String(streak);
    scoreEl.textContent = String(score);
  }

  function pullStroke() {
    const norm = (Math.sin(phase) + 1) / 2;
    if (norm >= 0.38 && norm <= 0.62) {
      streak += 1;
      const gain = 220 + streak * 30;
      dist += gain;
      score += 100 + streak * 15;
      if (dist >= 2000) {
        dist = 0;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Heat finished! Advancing to regatta heat ${stage}.`;
      } else {
        statusEl.textContent = `Clean catch & feather! +${gain}m boat run.`;
      }
    } else {
      streak = 0;
      score = Math.max(0, score - 20);
      statusEl.textContent = 'Caught a crab! Wait for the green feather window.';
    }
    updateHud();
  }

  function render(dt) {
    phase += dt * (2.2 + stage * 0.2);
    ctx.clearRect(0, 0, W, H);

    // Water lane
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 120, W, 190);

    // Single-scull shell
    const bx = 120 + (dist / 2000) * (W - 240);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx - 45, 206, 90, 16);

    // Feather timing bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(150, 360, 600, 26);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(150 + 600 * 0.38, 360, 600 * 0.24, 26);

    const norm = (Math.sin(phase) + 1) / 2;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(150 + norm * 600 - 5, 352, 10, 42);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  strokeBtn.addEventListener('click', pullStroke);
  resetBtn.addEventListener('click', () => { stage = 1; dist = 0; streak = 0; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pullStroke(); }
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
