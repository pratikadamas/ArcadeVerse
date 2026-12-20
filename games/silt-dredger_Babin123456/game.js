(() => {
  'use strict';

  const canvas = document.getElementById('dredgeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const densityEl = document.getElementById('densityDisplay');
  const clearEl = document.getElementById('clearDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const cutterSlider = document.getElementById('cutterSlider');
  const pumpSlider = document.getElementById('pumpSlider');
  const cutterVal = document.getElementById('cutterVal');
  const pumpVal = document.getElementById('pumpVal');
  const flushBtn = document.getElementById('flushBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let density = 1.24;
  let cleared = 0;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    cleared = 0;
    density = 1.22;
    statusEl.textContent = `Reach ${stage}: Hold slurry density 1.15-1.38 kg/L to dredge cleanly.`;
    updateHud();
  }

  function updateHud() {
    const ok = density >= 1.15 && density <= 1.38;
    stageEl.textContent = `${stage} / 10`;
    densityEl.textContent = `${density.toFixed(2)} kg/L`;
    densityEl.style.color = ok ? '#4ade80' : '#f87171';
    clearEl.textContent = `${Math.round(cleared)}%`;
    scoreEl.textContent = String(score);
  }

  function step(dt) {
    const cut = parseInt(cutterSlider.value, 10);
    const pump = parseInt(pumpSlider.value, 10);
    const targetDensity = 1.0 + (cut / 100) * 0.55 - (pump / 100) * 0.14 + stage * 0.01;
    density += (targetDensity - density) * Math.min(1, dt * 1.4);

    if (density >= 1.15 && density <= 1.38) {
      cleared = Math.min(100, cleared + (6 + pump * 0.08) * dt);
      if (cleared >= 100) {
        score += 140 + stage * 20;
        setupStage(stage >= 10 ? 1 : stage + 1);
      }
    } else if (density > 1.45) {
      statusEl.textContent = 'Pipe sand-plugging! Press Space to flush or raise pump flow.';
      score = Math.max(0, score - 2 * dt);
    }

    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Water column
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 140, W, H - 140);

    // Remaining silt bank
    const siltH = (1 - cleared / 100) * 115;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, H - siltH - 25, W, siltH + 25);

    // Dredger barge
    ctx.fillStyle = '#334155';
    ctx.fillRect(180, 110, 220, 42);

    // Cutterhead ladder
    const cut = parseInt(cutterSlider.value, 10);
    const tipY = 170 + (cut / 100) * 210;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(390, 138);
    ctx.lineTo(540, tipY);
    ctx.stroke();

    // Discharge pipeline
    ctx.strokeStyle = density >= 1.15 && density <= 1.38 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(180, 130);
    ctx.lineTo(40, 130);
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  cutterSlider.addEventListener('input', () => { cutterVal.textContent = cutterSlider.value; });
  pumpSlider.addEventListener('input', () => { pumpVal.textContent = pumpSlider.value; });
  flushBtn.addEventListener('click', () => { density = Math.max(1.05, density - 0.14); updateHud(); });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); flushBtn.click(); }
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
