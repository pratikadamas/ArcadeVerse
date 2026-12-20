(() => {
  'use strict';

  const canvas = document.getElementById('valveCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const sealEl = document.getElementById('sealDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const gritSlider = document.getElementById('gritSlider');
  const gritVal = document.getElementById('gritVal');
  const lapBtn = document.getElementById('lapBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;
  const CY = H / 2;

  let stage = 1;
  let score = 0;
  let sectors = new Array(8).fill(0);
  let angle = 0;

  function setupStage(lvl) {
    stage = lvl;
    sectors = new Array(8).fill(0);
    statusEl.textContent = `Valve ${stage}: Oscillate the lapping stick to polish all 8 seat sectors.`;
    updateHud();
    render();
  }

  function getSealPct() {
    const sum = sectors.reduce((a, b) => a + b, 0);
    return Math.round(sum / sectors.length);
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    sealEl.textContent = `${getSealPct()}%`;
    scoreEl.textContent = String(score);
  }

  function spinLap() {
    const grit = parseInt(gritSlider.value, 10);
    const stepGain = grit < 260 ? 28 : 20;
    angle += 0.9;
    sectors = sectors.map((v) => Math.min(100, v + stepGain + Math.round(Math.random() * 8)));
    score += 35;
    if (getSealPct() >= 100) {
      score += 120 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      updateHud();
      render();
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const r = 130;

    // 8 valve seat sectors
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + angle;
      const a1 = ((i + 1) / 8) * Math.PI * 2 + angle;
      ctx.beginPath();
      ctx.arc(CX, CY, r, a0, a1);
      ctx.arc(CX, CY, r - 38, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = sectors[i] >= 100 ? '#4ade80' : (sectors[i] >= 50 ? '#38bdf8' : '#64748b');
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Center valve stem cap
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(CX, CY, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  gritSlider.addEventListener('input', () => { gritVal.textContent = gritSlider.value; });
  lapBtn.addEventListener('click', spinLap);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); spinLap(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupStage(1);
})();
