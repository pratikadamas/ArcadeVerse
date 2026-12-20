(() => {
  'use strict';

  const canvas = document.getElementById('alignCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const gripEl = document.getElementById('gripDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const camberSlider = document.getElementById('camberSlider');
  const toeSlider = document.getElementById('toeSlider');
  const camberVal = document.getElementById('camberVal');
  const toeVal = document.getElementById('toeVal');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let targetCamber = -2.2;
  let targetToe = 0.10;

  function setupStage(lvl) {
    stage = lvl;
    targetCamber = +(-1.0 - ((lvl * 0.4) % 2.8)).toFixed(1);
    targetToe = +(0.05 + ((lvl * 0.05) % 0.25)).toFixed(2);
    statusEl.textContent = `Track ${stage}: Dial alignment shims for 90%+ apex grip.`;
    updateHud();
    render();
  }

  function getGrip() {
    const c = parseFloat(camberSlider.value);
    const t = parseFloat(toeSlider.value);
    const err = Math.abs(c - targetCamber) * 14 + Math.abs(t - targetToe) * 60;
    return Math.max(30, Math.round(100 - err));
  }

  function updateHud() {
    const g = getGrip();
    stageEl.textContent = `${stage} / 10`;
    gripEl.textContent = `${g}%`;
    gripEl.style.color = g >= 90 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const c = parseFloat(camberSlider.value);
    const g = getGrip();

    // Axle track line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(140, 330);
    ctx.lineTo(W - 140, 330);
    ctx.stroke();

    // Left & Right front tires showing live camber tilt
    [[290, 1], [610, -1]].forEach(([tx, sign]) => {
      ctx.save();
      ctx.translate(tx, 230);
      ctx.rotate((c * sign * Math.PI) / 45);
      ctx.fillStyle = g >= 90 ? '#4ade80' : '#f43f5e';
      ctx.fillRect(-38, -90, 76, 180);
      ctx.restore();
    });

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Target Camber: ${targetCamber.toFixed(1)} deg  |  Target Toe: ${targetToe.toFixed(2)} deg`, W / 2, 60);
  }

  function lockSetup() {
    const g = getGrip();
    if (g >= 90) {
      score += g + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Apex grip ${g}% — adjust camber/toe closer to target.`;
      updateHud();
    }
  }

  camberSlider.addEventListener('input', () => { camberVal.textContent = parseFloat(camberSlider.value).toFixed(1); updateHud(); render(); });
  toeSlider.addEventListener('input', () => { toeVal.textContent = parseFloat(toeSlider.value).toFixed(2); updateHud(); render(); });
  lockBtn.addEventListener('click', lockSetup);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockSetup(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
