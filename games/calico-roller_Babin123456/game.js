(() => {
  'use strict';

  const canvas = document.getElementById('printCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const errEl = document.getElementById('errDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const regXSlider = document.getElementById('regXSlider');
  const regYSlider = document.getElementById('regYSlider');
  const regXVal = document.getElementById('regXVal');
  const regYVal = document.getElementById('regYVal');
  const printBtn = document.getElementById('printBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let offsetX = 24;
  let offsetY = -18;

  function setupStage(lvl) {
    stage = lvl;
    offsetX = ((lvl * 19) % 44) - 22;
    offsetY = ((lvl * 23) % 44) - 22;
    if (offsetX === 0 && offsetY === 0) offsetX = 18;
    statusEl.textContent = `Bolt ${stage}: Align the intaglio roller overlay within 6 px error.`;
    updateHud();
    render();
  }

  function getErr() {
    const dx = parseInt(regXSlider.value, 10) + offsetX;
    const dy = parseInt(regYSlider.value, 10) + offsetY;
    return Math.round(Math.hypot(dx, dy));
  }

  function updateHud() {
    const err = getErr();
    stageEl.textContent = `${stage} / 10`;
    errEl.textContent = `${err} px`;
    errEl.style.color = err <= 6 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function drawMotif(ox, oy, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = 210 + c * 160 + ox;
        const cy = 110 + r * 120 + oy;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 28);
        ctx.lineTo(cx + 28, cy);
        ctx.lineTo(cx, cy + 28);
        ctx.lineTo(cx - 28, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1e1b24';
    ctx.fillRect(100, 40, W - 200, H - 80);

    const err = getErr();
    const dx = parseInt(regXSlider.value, 10) + offsetX;
    const dy = parseInt(regYSlider.value, 10) + offsetY;
    drawMotif(0, 0, 'rgba(56, 189, 248, 0.75)');
    drawMotif(dx, dy, err <= 6 ? '#4ade80' : 'rgba(245, 158, 11, 0.85)');
  }

  function pullPrint() {
    const err = getErr();
    if (err <= 6) {
      score += 130 + (6 - err) * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Misregistration ${err} px — adjust X/Y shifts closer to 0.`;
      updateHud();
    }
  }

  regXSlider.addEventListener('input', () => { regXVal.textContent = regXSlider.value; updateHud(); render(); });
  regYSlider.addEventListener('input', () => { regYVal.textContent = regYSlider.value; updateHud(); render(); });
  printBtn.addEventListener('click', pullPrint);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pullPrint(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
