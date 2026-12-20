(() => {
  'use strict';

  const canvas = document.getElementById('iceCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const iceEl = document.getElementById('iceDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const throttleSlider = document.getElementById('throttleSlider');
  const throttleVal = document.getElementById('throttleVal');
  const ramBtn = document.getElementById('ramBtn');
  const rockBtn = document.getElementById('rockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let iceHp = 100;
  let shipX = 240;
  let heel = 0;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    iceHp = 100;
    shipX = 230;
    heel = 0;
    statusEl.textContent = `Ridge ${stage}: Shatter the pack ice to open a clear Arctic lead.`;
    updateHud();
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    iceEl.textContent = `${Math.max(0, Math.round(iceHp))}%`;
    scoreEl.textContent = String(score);
  }

  function ramIce() {
    const pwr = parseInt(throttleSlider.value, 10);
    const dmg = Math.max(12, Math.round(pwr * 0.35 - stage * 0.9));
    iceHp = Math.max(0, iceHp - dmg);
    shipX = Math.min(480, shipX + 42);
    score += dmg;
    if (iceHp <= 0) {
      score += 120 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      statusEl.textContent = `Bow impact! Dealt ${dmg}% ridge damage.`;
      updateHud();
    }
  }

  function rockBallast() {
    heel = heel === 0 ? 1 : -heel;
    iceHp = Math.max(0, iceHp - 12);
    statusEl.textContent = 'Ballast tanks shifted — cracked surrounding ice friction.';
    if (iceHp <= 0) {
      score += 120 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    }
    updateHud();
  }

  function step(dt) {
    shipX += (230 - shipX) * Math.min(1, dt * 3);
    heel *= Math.max(0, 1 - dt * 2.5);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Arctic sea
    ctx.fillStyle = '#075985';
    ctx.fillRect(0, 290, W, H - 290);

    // Pack-ice ridge
    if (iceHp > 0) {
      const h = 40 + (iceHp / 100) * 110;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(540, 290 - h * 0.45, 290, h);
    }

    // Icebreaker hull
    ctx.save();
    ctx.translate(shipX, 285);
    ctx.rotate(heel * 0.08);
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(-120, -24);
    ctx.lineTo(130, -24);
    ctx.lineTo(75, 24);
    ctx.lineTo(-105, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-55, -62, 70, 38);
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  throttleSlider.addEventListener('input', () => { throttleVal.textContent = throttleSlider.value; });
  ramBtn.addEventListener('click', ramIce);
  rockBtn.addEventListener('click', rockBallast);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); ramIce(); }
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
