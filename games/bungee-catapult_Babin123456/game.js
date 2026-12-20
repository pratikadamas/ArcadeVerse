(() => {
  'use strict';

  const canvas = document.getElementById('launchCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const targetEl = document.getElementById('targetDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const tensionSlider = document.getElementById('tensionSlider');
  const angleSlider = document.getElementById('angleSlider');
  const tensionVal = document.getElementById('tensionVal');
  const angleVal = document.getElementById('angleVal');
  const launchBtn = document.getElementById('launchBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const START_X = 95;
  const START_Y = 235;
  const GROUND_Y = 395;

  let stage = 1;
  let score = 0;
  let targetX = 580;
  let glider = null;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    targetX = 390 + ((lvl * 67) % 380);
    glider = null;
    statusEl.textContent = `Launch ${stage}: Aim the elastic bungee trajectory onto the green target pad.`;
    updateHud();
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    targetEl.textContent = `${targetX} m`;
    scoreEl.textContent = String(score);
  }

  function releaseHook() {
    if (glider) return;
    const speed = 180 + parseInt(tensionSlider.value, 10) * 3.1;
    const ang = (parseInt(angleSlider.value, 10) * Math.PI) / 180;
    glider = {
      x: START_X,
      y: START_Y,
      vx: Math.cos(ang) * speed,
      vy: -Math.sin(ang) * speed
    };
  }

  function step(dt) {
    if (!glider) return;
    glider.vy += 190 * dt;
    glider.x += glider.vx * dt;
    glider.y += glider.vy * dt;

    if (glider.y >= GROUND_Y || glider.x > W + 30) {
      const dist = Math.abs(glider.x - targetX);
      if (dist <= 48) {
        score += 140 + Math.round((48 - dist) * 2);
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        score = Math.max(0, score - 20);
        statusEl.textContent = `Missed pad by ${Math.round(dist)} m — adjust tension or pitch and retry.`;
        glider = null;
        updateHud();
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Hillside launch ramp
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, START_Y);
    ctx.lineTo(130, START_Y + 20);
    ctx.lineTo(250, GROUND_Y);
    ctx.lineTo(W, GROUND_Y);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Target landing zone
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(targetX - 45, GROUND_Y - 8, 90, 12);

    // Dashed preview arc
    if (!glider) {
      const speed = 180 + parseInt(tensionSlider.value, 10) * 3.1;
      const ang = (parseInt(angleSlider.value, 10) * Math.PI) / 180;
      const vx = Math.cos(ang) * speed;
      const vy = -Math.sin(ang) * speed;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let t = 0; t < 3.0; t += 0.08) {
        const px = START_X + vx * t;
        const py = START_Y + vy * t + 0.5 * 190 * t * t;
        if (py > GROUND_Y) break;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Glider
    const gx = glider ? glider.x : START_X;
    const gy = glider ? glider.y : START_Y;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(gx - 16, gy + 5);
    ctx.lineTo(gx + 18, gy);
    ctx.lineTo(gx - 10, gy - 8);
    ctx.closePath();
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  tensionSlider.addEventListener('input', () => { tensionVal.textContent = tensionSlider.value; });
  angleSlider.addEventListener('input', () => { angleVal.textContent = angleSlider.value; });
  launchBtn.addEventListener('click', releaseHook);
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); releaseHook(); }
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
