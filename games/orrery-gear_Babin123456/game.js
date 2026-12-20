(() => {
  'use strict';

  const canvas = document.getElementById('orreryCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const actualEl = document.getElementById('actualDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const sunSlider = document.getElementById('sunSlider');
  const planetSlider = document.getElementById('planetSlider');
  const sunVal = document.getElementById('sunVal');
  const planetVal = document.getElementById('planetVal');
  const lockBtn = document.getElementById('lockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const TARGETS = [2.0, 1.5, 2.5, 1.25, 3.0, 1.75, 2.25, 0.75, 1.33, 2.67];

  let stage = 1;
  let score = 0;
  let angle = 0;
  let rafId = null;
  let lastTime = performance.now();

  function getTarget() {
    return TARGETS[(stage - 1) % TARGETS.length];
  }

  function getActual() {
    return parseInt(sunSlider.value, 10) / parseInt(planetSlider.value, 10);
  }

  function updateHud() {
    const tgt = getTarget();
    const act = getActual();
    const ok = Math.abs(act - tgt) <= 0.08;
    stageEl.textContent = `${stage} / 10`;
    targetEl.textContent = `${tgt.toFixed(2)}x`;
    actualEl.textContent = `${act.toFixed(2)}x`;
    actualEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function drawGear(cx, cy, radius, teeth, rot, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(radius - 3, -4, 10, 8);
      ctx.restore();
    }
    ctx.fillStyle = '#0a0906';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render(dt) {
    const drive = parseInt(sunSlider.value, 10);
    const driven = parseInt(planetSlider.value, 10);
    const ratio = drive / driven;
    angle += dt * 1.1;

    ctx.clearRect(0, 0, W, H);
    drawGear(320, H / 2, 30 + drive * 1.8, Math.floor(drive / 2), angle, '#ca8a04');
    drawGear(580, H / 2, 26 + driven * 1.8, Math.floor(driven / 2), -angle * ratio, '#eab308');
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  function meshLock() {
    const err = Math.abs(getActual() - getTarget());
    if (err <= 0.08) {
      score += 120 + stage * 15;
      stage = stage >= 10 ? 1 : stage + 1;
      statusEl.textContent = `Synodic ratio locked! Advancing to stage ${stage}.`;
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Ratio mismatch (${getActual().toFixed(2)}x vs ${getTarget().toFixed(2)}x).`;
    }
    updateHud();
  }

  sunSlider.addEventListener('input', () => { sunVal.textContent = sunSlider.value; updateHud(); });
  planetSlider.addEventListener('input', () => { planetVal.textContent = planetSlider.value; updateHud(); });
  lockBtn.addEventListener('click', meshLock);
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); meshLock(); }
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
