(() => {
  'use strict';

  const canvas = document.getElementById('swageCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const pressSlider = document.getElementById('pressSlider');
  const pressVal = document.getElementById('pressVal');
  const crimpBtn = document.getElementById('crimpBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let targetOd = 12.0;

  function setupStage(lvl) {
    stage = lvl;
    targetOd = +(9.0 + (lvl % 6) * 1.4).toFixed(1);
    statusEl.textContent = `Sling ${stage}: Compress aluminum ferrule to ${targetOd.toFixed(1)} mm OD.`;
    updateHud();
    render();
  }

  function getActualOd() {
    const p = parseInt(pressSlider.value, 10);
    return +(19.5 - p * 0.11).toFixed(1);
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    targetEl.textContent = `${targetOd.toFixed(1)} mm`;
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const actual = getActualOd();
    const ok = Math.abs(actual - targetOd) <= 0.5;
    const h = 40 + actual * 6;

    // Hydraulic press jaws
    ctx.fillStyle = '#475569';
    ctx.fillRect(W / 2 - 120, H / 2 - h / 2 - 55, 240, 48);
    ctx.fillRect(W / 2 - 120, H / 2 + h / 2 + 7, 240, 48);

    // Wire-rope ferrule sleeve
    ctx.fillStyle = ok ? '#4ade80' : '#94a3b8';
    ctx.fillRect(W / 2 - 90, H / 2 - h / 2, 180, h);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Current OD: ${actual.toFixed(1)} mm  |  Target: ${targetOd.toFixed(1)} mm`, W / 2, 65);
  }

  function crimpFerrule() {
    const err = Math.abs(getActualOd() - targetOd);
    if (err <= 0.5) {
      score += 130 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Crimp OD ${getActualOd().toFixed(1)} mm missed target ${targetOd.toFixed(1)} mm.`;
      updateHud();
    }
  }

  pressSlider.addEventListener('input', () => { pressVal.textContent = pressSlider.value; render(); });
  crimpBtn.addEventListener('click', crimpFerrule);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); crimpFerrule(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
