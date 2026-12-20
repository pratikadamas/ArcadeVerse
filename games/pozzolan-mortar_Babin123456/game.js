(() => {
  'use strict';

  const canvas = document.getElementById('mortarCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const cureEl = document.getElementById('cureDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const ashSlider = document.getElementById('ashSlider');
  const limeSlider = document.getElementById('limeSlider');
  const ashVal = document.getElementById('ashVal');
  const limeVal = document.getElementById('limeVal');
  const pourBtn = document.getElementById('pourBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let targetAsh = 40;
  let targetLime = 30;

  function setupStage(lvl) {
    stage = lvl;
    targetAsh = 30 + ((lvl * 7) % 25);
    targetLime = 20 + ((lvl * 5) % 20);
    statusEl.textContent = `Pier ${stage}: Batch hydraulic mortar to hit 85%+ cure strength.`;
    updateHud();
    render();
  }

  function getCureScore() {
    const ash = parseInt(ashSlider.value, 10);
    const lime = parseInt(limeSlider.value, 10);
    const err = Math.abs(ash - targetAsh) * 1.6 + Math.abs(lime - targetLime) * 1.6;
    return Math.max(20, Math.round(100 - err));
  }

  function updateHud() {
    const c = getCureScore();
    stageEl.textContent = `${stage} / 10`;
    cureEl.textContent = `${c}%`;
    cureEl.style.color = c >= 85 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const ash = parseInt(ashSlider.value, 10);
    const lime = parseInt(limeSlider.value, 10);
    const sand = Math.max(0, 100 - ash - lime);
    const cure = getCureScore();

    // Harbor water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 120, W, H - 120);

    // Timber cofferdam caisson
    ctx.fillStyle = '#475569';
    ctx.fillRect(280, 100, 340, 310);

    // Layered mix ratios inside caisson
    ctx.fillStyle = '#78350f';
    ctx.fillRect(300, 130, 300, (ash / 100) * 250);
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(300, 130 + (ash / 100) * 250, 300, (lime / 100) * 250);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(300, 130 + ((ash + lime) / 100) * 250, 300, (sand / 100) * 250);

    ctx.fillStyle = cure >= 85 ? '#4ade80' : '#f8fafc';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Ash ${ash}%  |  Lime ${lime}%  |  Sand ${sand}%`, W / 2, 70);
  }

  function pourCaisson() {
    const c = getCureScore();
    if (c >= 85) {
      score += c + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Weak cure (${c}%) — adjust Ash and Lime before pouring.`;
      updateHud();
    }
  }

  ashSlider.addEventListener('input', () => { ashVal.textContent = ashSlider.value; updateHud(); render(); });
  limeSlider.addEventListener('input', () => { limeVal.textContent = limeSlider.value; updateHud(); render(); });
  pourBtn.addEventListener('click', pourCaisson);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pourCaisson(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
