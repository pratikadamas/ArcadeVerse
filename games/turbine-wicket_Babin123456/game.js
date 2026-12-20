(() => {
  'use strict';

  const canvas = document.getElementById('wicketCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const freqEl = document.getElementById('freqDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const gateSlider = document.getElementById('gateSlider');
  const gateVal = document.getElementById('gateVal');
  const lockBtn = document.getElementById('lockBtn');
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
  let demand = 50;
  let angle = 0;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    demand = 30 + ((lvl * 13) % 60);
    statusEl.textContent = `Surge ${stage}: Match wicket gate pitch to hold 60.0 Hz under ${demand}% grid load.`;
    updateHud();
  }

  function getFreq() {
    const gate = parseInt(gateSlider.value, 10);
    return +(60.0 + (gate - demand) * 0.08).toFixed(2);
  }

  function updateHud() {
    const f = getFreq();
    const ok = f >= 59.6 && f <= 60.4;
    stageEl.textContent = `${stage} / 10`;
    freqEl.textContent = `${f.toFixed(2)} Hz`;
    freqEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render(dt) {
    const f = getFreq();
    const ok = f >= 59.6 && f <= 60.4;
    const gate = parseInt(gateSlider.value, 10);
    angle += dt * (1.2 + gate * 0.04);

    ctx.clearRect(0, 0, W, H);

    // Outer scroll case ring
    ctx.strokeStyle = ok ? '#4ade80' : '#38bdf8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(CX, CY, 155, 0, Math.PI * 2);
    ctx.stroke();

    // Wicket guide vanes
    const vaneTilt = (gate / 100) * 1.1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.translate(CX + Math.cos(a) * 125, CY + Math.sin(a) * 125);
      ctx.rotate(a + vaneTilt);
      ctx.fillStyle = ok ? '#4ade80' : '#f59e0b';
      ctx.fillRect(-16, -5, 32, 10);
      ctx.restore();
    }

    // Francis runner
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(angle);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 68, Math.sin(a) * 68);
      ctx.stroke();
    }
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  function syncGrid() {
    const f = getFreq();
    if (f >= 59.6 && f <= 60.4) {
      score += 130 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Grid frequency ${f.toFixed(2)} Hz out of band — target 59.6-60.4 Hz.`;
      updateHud();
    }
  }

  gateSlider.addEventListener('input', () => { gateVal.textContent = gateSlider.value; updateHud(); });
  lockBtn.addEventListener('click', syncGrid);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); syncGrid(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  setupStage(1);
  rafId = requestAnimationFrame(loop);
})();
