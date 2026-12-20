(() => {
  'use strict';

  const canvas = document.getElementById('bargeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const progEl = document.getElementById('progDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const portBtn = document.getElementById('portBtn');
  const stbdBtn = document.getElementById('stbdBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let bargeX = 140;
  let nextSpud = 'port';
  let tilt = 0;

  function updateHud() {
    const pct = Math.min(100, Math.round(((bargeX - 140) / (W - 280)) * 100));
    stageEl.textContent = `${stage} / 10`;
    progEl.textContent = `${Math.max(0, pct)}%`;
    scoreEl.textContent = String(score);
  }

  function stepSpud(side) {
    if (side === nextSpud) {
      bargeX += 68;
      tilt = side === 'port' ? -0.14 : 0.14;
      nextSpud = side === 'port' ? 'stbd' : 'port';
      score += 45 + stage * 5;
      if (bargeX >= W - 140) {
        bargeX = 140;
        tilt = 0;
        score += 120;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Channel ${stage - 1 || 10} cleared! Starting reach ${stage}.`;
      } else {
        statusEl.textContent = `Pinned ${side}! Next pin ${nextSpud.toUpperCase()} spud.`;
      }
    } else {
      score = Math.max(0, score - 15);
      statusEl.textContent = `Already pivoted on ${side} — alternate to ${nextSpud.toUpperCase()} spud!`;
    }
    updateHud();
    render();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Mud banks & shallow channel
    ctx.fillStyle = '#3f2e1d';
    ctx.fillRect(0, 0, W, 90);
    ctx.fillRect(0, H - 90, W, 90);
    ctx.fillStyle = '#075985';
    ctx.fillRect(0, 90, W, H - 180);

    // Finish line marker
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(W - 110, 90, 12, H - 180);

    // Dredging barge hull
    ctx.save();
    ctx.translate(bargeX, H / 2);
    ctx.rotate(tilt);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-55, -34, 110, 68);
    // Port & Starboard spud pins
    ctx.fillStyle = nextSpud === 'port' ? '#f59e0b' : '#4ade80';
    ctx.beginPath();
    ctx.arc(-40, -24, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = nextSpud === 'stbd' ? '#f59e0b' : '#4ade80';
    ctx.beginPath();
    ctx.arc(-40, 24, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  portBtn.addEventListener('click', () => stepSpud('port'));
  stbdBtn.addEventListener('click', () => stepSpud('stbd'));
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; bargeX = 140; nextSpud = 'port'; tilt = 0; updateHud(); render(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'ArrowLeft') stepSpud('port');
    if (e.key === 'd' || e.key === 'ArrowRight') stepSpud('stbd');
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  updateHud();
  render();
})();
