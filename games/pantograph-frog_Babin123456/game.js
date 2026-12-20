(() => {
  'use strict';

  const canvas = document.getElementById('frogCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const tramsEl = document.getElementById('tramsDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const toggleBtn = document.getElementById('toggleBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const FROG_X = 430;

  let stage = 1;
  let routed = 0;
  let score = 0;
  let frogDir = 'MAIN';
  let tramX = 60;
  let wanted = 'MAIN';
  let rafId = null;
  let lastTime = performance.now();

  function spawnTram() {
    tramX = 60;
    wanted = Math.random() > 0.5 ? 'MAIN' : 'BRANCH';
    statusEl.textContent = `Approaching tram needs ${wanted} overhead wire!`;
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    tramsEl.textContent = `${routed} / 8`;
    scoreEl.textContent = String(score);
  }

  function step(dt) {
    tramX += (165 + stage * 20) * dt;
    if (tramX >= FROG_X) {
      if (frogDir === wanted) {
        routed += 1;
        score += 100 + stage * 15;
        if (routed >= 8) {
          routed = 0;
          stage = stage >= 10 ? 1 : stage + 1;
          statusEl.textContent = `Line complete! Starting tramway line ${stage}.`;
        }
      } else {
        score = Math.max(0, score - 25);
        statusEl.textContent = `Dewired! Tram needed ${wanted}.`;
      }
      updateHud();
      spawnTram();
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Overhead catenary wires
    ctx.strokeStyle = frogDir === 'MAIN' ? '#4ade80' : '#475569';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(FROG_X, H / 2);
    ctx.lineTo(W, 130);
    ctx.stroke();

    ctx.strokeStyle = frogDir === 'BRANCH' ? '#4ade80' : '#475569';
    ctx.beginPath();
    ctx.moveTo(FROG_X, H / 2);
    ctx.lineTo(W, 330);
    ctx.stroke();

    // Frog switch node
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(FROG_X, H / 2, 16, 0, Math.PI * 2);
    ctx.fill();

    // Approaching tram pantograph
    ctx.fillStyle = wanted === 'MAIN' ? '#38bdf8' : '#f43f5e';
    ctx.fillRect(tramX - 30, H / 2 - 14, 60, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wanted, tramX, H / 2);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  toggleBtn.addEventListener('click', () => { frogDir = frogDir === 'MAIN' ? 'BRANCH' : 'MAIN'; });
  resetBtn.addEventListener('click', () => { stage = 1; routed = 0; score = 0; updateHud(); spawnTram(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); frogDir = frogDir === 'MAIN' ? 'BRANCH' : 'MAIN'; }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  updateHud();
  spawnTram();
  rafId = requestAnimationFrame(loop);
})();
