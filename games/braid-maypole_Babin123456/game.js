(() => {
  'use strict';

  const canvas = document.getElementById('braidCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const crossEl = document.getElementById('crossDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const swapBtn = document.getElementById('swapBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;
  const CY = H / 2;

  let stage = 1;
  let crossings = 0;
  let score = 0;
  let gateState = 'OVER';
  let expectedState = 'OVER';
  let angle = 0;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    crossEl.textContent = `${crossings} / 10`;
    scoreEl.textContent = String(score);
  }

  function flipGate() {
    gateState = gateState === 'OVER' ? 'UNDER' : 'OVER';
    if (gateState === expectedState) {
      crossings += 1;
      score += 80 + stage * 10;
      expectedState = expectedState === 'OVER' ? 'UNDER' : 'OVER';
      if (crossings >= 10) {
        crossings = 0;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Sheath complete! Starting stage ${stage}. Next gate: ${expectedState}.`;
      } else {
        statusEl.textContent = `Clean braid crossing! Next required: ${expectedState}.`;
      }
    } else {
      score = Math.max(0, score - 20);
      statusEl.textContent = `Tangle warning! Need ${expectedState} crossing next.`;
    }
    updateHud();
  }

  function render(dt) {
    angle += dt * (1.8 + stage * 0.22);
    ctx.clearRect(0, 0, W, H);

    // Figure-8 horn-gear tracks
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(CX - 130, CY, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX + 130, CY, 110, 0, Math.PI * 2);
    ctx.stroke();

    // Central crossing gate
    ctx.fillStyle = gateState === expectedState ? '#4ade80' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(CX, CY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gateState, CX, CY);

    // Bobbin carriers
    const b1x = CX - 130 + Math.cos(angle) * 110;
    const b1y = CY + Math.sin(angle) * 110;
    const b2x = CX + 130 - Math.cos(angle) * 110;
    const b2y = CY - Math.sin(angle) * 110;

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(b1x, b1y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(b2x, b2y, 16, 0, Math.PI * 2);
    ctx.fill();

    // Indicator label
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Next Required: ${expectedState}`, CX, 55);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  swapBtn.addEventListener('click', flipGate);
  resetBtn.addEventListener('click', () => { stage = 1; crossings = 0; score = 0; gateState = 'OVER'; expectedState = 'OVER'; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); flipGate(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();
