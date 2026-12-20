(() => {
  'use strict';

  const canvas = document.getElementById('towCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const clearEl = document.getElementById('clearDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const winchSlider = document.getElementById('winchSlider');
  const winchVal = document.getElementById('winchVal');
  const upBtn = document.getElementById('upBtn');
  const downBtn = document.getElementById('downBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const FISH_X = 340;

  let stage = 1;
  let score = 0;
  let scrollX = 0;
  let distAcc = 0;
  let rafId = null;
  let lastTime = performance.now();

  function seabedY(x) {
    return 335 + Math.sin(x * 0.012) * 55 + Math.cos(x * 0.031 + stage) * 35;
  }

  function setWinch(val) {
    const v = Math.max(80, Math.min(320, val));
    winchSlider.value = String(v);
    winchVal.textContent = String(v);
  }

  function step(dt) {
    scrollX += (95 + stage * 12) * dt;
    const fishY = 65 + parseInt(winchSlider.value, 10) * 0.95;
    const floorY = seabedY(scrollX + FISH_X);
    const clearance = Math.round(floorY - fishY);

    if (clearance >= 30 && clearance <= 85) {
      distAcc += dt * 10;
      if (distAcc >= 100) {
        distAcc = 0;
        score += 130 + stage * 15;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Survey reach complete! Advancing to ridge ${stage}.`;
      }
    } else if (clearance < 8) {
      score = Math.max(0, score - 25);
      setWinch(140);
      statusEl.textContent = 'Basalt snag! Reel in cable immediately to protect the depth-fish.';
    }

    stageEl.textContent = `${stage} / 10`;
    clearEl.textContent = `${Math.max(0, clearance)} m`;
    clearEl.style.color = clearance >= 30 && clearance <= 85 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Water gradient
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 58, W, H - 58);

    // Survey ship at surface
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(100, 32, 110, 26);

    // Seafloor volcanic ridge
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 12) {
      ctx.lineTo(x, seabedY(scrollX + x));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Tow cable & depth-fish
    const fishY = 65 + parseInt(winchSlider.value, 10) * 0.95;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(155, 58);
    ctx.lineTo(FISH_X, fishY);
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(FISH_X - 18, fishY - 7, 36, 14);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  winchSlider.addEventListener('input', () => { winchVal.textContent = winchSlider.value; });
  upBtn.addEventListener('click', () => setWinch(parseInt(winchSlider.value, 10) - 20));
  downBtn.addEventListener('click', () => setWinch(parseInt(winchSlider.value, 10) + 20));
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; distAcc = 0; setWinch(180); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); setWinch(parseInt(winchSlider.value, 10) - 15); }
    if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); setWinch(parseInt(winchSlider.value, 10) + 15); }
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
