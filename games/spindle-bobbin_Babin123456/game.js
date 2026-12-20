(() => {
  'use strict';

  const canvas = document.getElementById('spindleCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const tenEl = document.getElementById('tenDisplay');
  const woundEl = document.getElementById('woundDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const rpmSlider = document.getElementById('rpmSlider');
  const rpmVal = document.getElementById('rpmVal');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;

  let stage = 1;
  let score = 0;
  let wound = 0;
  let angle = 0;
  let railPhase = 0;
  let rafId = null;
  let lastTime = performance.now();

  function getTension() {
    const rpm = parseInt(rpmSlider.value, 10);
    const wave = Math.sin(railPhase) * (8 + stage * 1.4);
    return Math.max(15, Math.round(rpm * 0.85 + wave));
  }

  function step(dt) {
    const rpm = parseInt(rpmSlider.value, 10);
    angle += dt * (rpm * 0.09);
    railPhase += dt * (1.2 + stage * 0.14);
    const ten = getTension();

    if (ten >= 42 && ten <= 68) {
      wound = Math.min(100, wound + (8 + rpm * 0.12) * dt);
      if (wound >= 100) {
        wound = 0;
        score += 130 + stage * 15;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Cop complete! Starting cop ${stage}.`;
      }
    } else if (ten > 78) {
      wound = Math.max(0, wound - 6 * dt);
      statusEl.textContent = 'High yarn balloon tension! Lower spindle speed.';
    }

    stageEl.textContent = `${stage} / 10`;
    tenEl.textContent = `${ten} cN`;
    tenEl.style.color = ten >= 42 && ten <= 68 ? '#4ade80' : '#f87171';
    woundEl.textContent = `${Math.round(wound)}%`;
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const ten = getTension();
    const ok = ten >= 42 && ten <= 68;
    const railY = 230 + Math.sin(railPhase) * 85;

    // Spindle shaft & wound yarn cop
    ctx.fillStyle = '#475569';
    ctx.fillRect(CX - 14, 90, 28, 280);
    const copW = 36 + (wound / 100) * 44;
    ctx.fillStyle = ok ? '#c084fc' : '#f59e0b';
    ctx.fillRect(CX - copW / 2, 140, copW, 180);

    // Yarn balloon arc
    const balloon = 80 + ten * 0.7;
    ctx.strokeStyle = ok ? '#4ade80' : '#f87171';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(CX, 75);
    ctx.quadraticCurveTo(CX + Math.sin(angle) * balloon, railY - 40, CX + Math.cos(angle) * 65, railY);
    ctx.stroke();

    // Ring rail & traveler
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(CX - 110, railY, 220, 10);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  rpmSlider.addEventListener('input', () => { rpmVal.textContent = rpmSlider.value; });
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; wound = 0; });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  rafId = requestAnimationFrame(loop);
})();
