(() => {
  'use strict';

  const canvas = document.getElementById('sailCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const angEl = document.getElementById('angDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const throatSlider = document.getElementById('throatSlider');
  const peakSlider = document.getElementById('peakSlider');
  const throatVal = document.getElementById('throatVal');
  const peakVal = document.getElementById('peakVal');
  const cleatBtn = document.getElementById('cleatBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let targetThroat = 55;

  function setupStage(lvl) {
    stage = lvl;
    targetThroat = 40 + ((lvl * 11) % 45);
    statusEl.textContent = `Hoist ${stage}: Raise Throat near ${targetThroat}% with Gaff Angle 32-46 deg.`;
    updateHud();
    render();
  }

  function getGaffAngle() {
    const throat = parseInt(throatSlider.value, 10);
    const peak = parseInt(peakSlider.value, 10);
    return Math.round(25 + (peak - throat) * 1.1);
  }

  function isReady() {
    const throat = parseInt(throatSlider.value, 10);
    const ang = getGaffAngle();
    return Math.abs(throat - targetThroat) <= 8 && ang >= 32 && ang <= 46;
  }

  function updateHud() {
    const ang = getGaffAngle();
    const ok = isReady();
    stageEl.textContent = `${stage} / 10`;
    angEl.textContent = `${ang} deg`;
    angEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const throat = parseInt(throatSlider.value, 10);
    const peak = parseInt(peakSlider.value, 10);
    const ok = isReady();

    const mastX = 240;
    const throatY = 360 - (throat / 100) * 230;
    const peakY = 360 - (peak / 100) * 270;

    // Mast
    ctx.fillStyle = '#92400e';
    ctx.fillRect(mastX - 10, 50, 20, 350);

    // Target throat band
    const targetY = 360 - (targetThroat / 100) * 230;
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.fillRect(mastX - 24, targetY - 18, 48, 36);

    // Gaff sail canvas
    ctx.fillStyle = ok ? 'rgba(74, 222, 128, 0.3)' : 'rgba(241, 245, 249, 0.22)';
    ctx.beginPath();
    ctx.moveTo(mastX + 10, 360);
    ctx.lineTo(mastX + 10, throatY);
    ctx.lineTo(mastX + 290, peakY);
    ctx.lineTo(mastX + 310, 360);
    ctx.closePath();
    ctx.fill();

    // Gaff spar
    ctx.strokeStyle = ok ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(mastX + 8, throatY);
    ctx.lineTo(mastX + 290, peakY);
    ctx.stroke();
  }

  function cleatHalyards() {
    if (isReady()) {
      score += 130 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = 'Jaws jammed! Balance Throat height and Peak angle before cleating.';
      updateHud();
    }
  }

  throatSlider.addEventListener('input', () => { throatVal.textContent = throatSlider.value; updateHud(); render(); });
  peakSlider.addEventListener('input', () => { peakVal.textContent = peakSlider.value; updateHud(); render(); });
  cleatBtn.addEventListener('click', cleatHalyards);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); cleatHalyards(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
