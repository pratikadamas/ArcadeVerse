(() => {
  'use strict';

  const canvas = document.getElementById('signalCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const lockEl = document.getElementById('lockDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const NAMES = ['Facing Point', 'Lock Bar', 'Home Signal', 'Distant Signal'];
  const COLORS = ['#38bdf8', '#a78bfa', '#ef4444', '#facc15'];

  let stage = 1;
  let score = 0;
  let pulled = [false, false, false, false];
  let expected = 0;

  function setupStage(lvl) {
    stage = lvl;
    pulled = [false, false, false, false];
    expected = 0;
    statusEl.textContent = `Route ${stage}: Pull lever 1 (${NAMES[0]}) first.`;
    updateHud();
    render();
  }

  function updateHud() {
    const count = pulled.filter(Boolean).length;
    stageEl.textContent = `${stage} / 10`;
    lockEl.textContent = `${count} / 4`;
    scoreEl.textContent = String(score);
  }

  function pullLever(idx) {
    if (idx === expected) {
      pulled[idx] = true;
      expected += 1;
      score += 45 + stage * 5;
      if (expected >= 4) {
        score += 100;
        statusEl.textContent = `All clear! Express passed route ${stage}.`;
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        statusEl.textContent = `${NAMES[idx]} locked! Next pull lever ${expected + 1} (${NAMES[expected]}).`;
        updateHud();
        render();
      }
    } else {
      score = Math.max(0, score - 15);
      statusEl.textContent = `Interlocking blocked! Pull lever ${expected + 1} (${NAMES[expected]}) next.`;
      updateHud();
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Steel gantry bridge
    ctx.fillStyle = '#334155';
    ctx.fillRect(100, 140, W - 200, 22);
    ctx.fillRect(120, 162, 24, 240);
    ctx.fillRect(W - 144, 162, 24, 240);

    // 4 semaphore arms
    for (let i = 0; i < 4; i++) {
      const px = 210 + i * 160;
      ctx.fillStyle = '#475569';
      ctx.fillRect(px - 8, 90, 16, 310);

      ctx.save();
      ctx.translate(px, 118);
      ctx.rotate(pulled[i] ? 0.72 : 0);
      ctx.fillStyle = pulled[i] ? '#4ade80' : COLORS[i];
      ctx.fillRect(0, -10, 92, 20);
      ctx.restore();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(NAMES[i], px, 425);
    }
  }

  for (let i = 0; i < 4; i++) {
    document.getElementById(`lever${i}`).addEventListener('click', () => pullLever(i));
  }
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === '1') pullLever(0);
    if (e.key === '2') pullLever(1);
    if (e.key === '3') pullLever(2);
    if (e.key === '4') pullLever(3);
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
