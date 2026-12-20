(() => {
  'use strict';

  const canvas = document.getElementById('kilnCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const coneEl = document.getElementById('coneDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const damperSlider = document.getElementById('damperSlider');
  const damperVal = document.getElementById('damperVal');
  const stokeBtn = document.getElementById('stokeBtn');
  const shutBtn = document.getElementById('shutBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  let stage = 1;
  let score = 0;
  let temp = 1080;
  let slump = 0;
  let rafId = null;
  let lastTime = performance.now();

  function setupStage(lvl) {
    stage = lvl;
    temp = 1060;
    slump = 0;
    statusEl.textContent = `Firing ${stage}: Stoke pine to hold 1220-1290 C until cone reaches 80-100% slump.`;
    updateHud();
  }

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    tempEl.textContent = `${Math.round(temp)} C`;
    tempEl.style.color = temp >= 1220 && temp <= 1290 ? '#4ade80' : (temp > 1290 ? '#f87171' : '#facc15');
    coneEl.textContent = `${Math.round(slump)}%`;
    scoreEl.textContent = String(score);
  }

  function step(dt) {
    const damper = parseInt(damperSlider.value, 10);
    temp = Math.max(980, temp - (14 + damper * 0.25) * dt);

    if (temp >= 1200) {
      slump = Math.min(120, slump + ((temp - 1180) * 0.14) * dt);
    }
    if (slump > 110) {
      score = Math.max(0, score - 20);
      statusEl.textContent = 'Witness cone over-fired! Restarting firing cycle.';
      setupStage(stage);
    }
    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // Kiln chamber glow
    const glow = Math.min(0.85, Math.max(0.15, (temp - 980) / 360));
    ctx.fillStyle = `rgba(234, 88, 12, ${glow * 0.45})`;
    ctx.fillRect(140, 80, 620, 280);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 6;
    ctx.strokeRect(140, 80, 620, 280);

    // Witness pyrometric cone bending
    const bendRad = (Math.min(100, slump) / 100) * (Math.PI * 0.48);
    ctx.save();
    ctx.translate(W / 2, 340);
    ctx.rotate(bendRad);
    ctx.fillStyle = slump >= 80 && slump <= 100 ? '#4ade80' : '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
    ctx.lineTo(4, -175);
    ctx.lineTo(-4, -175);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  damperSlider.addEventListener('input', () => { damperVal.textContent = damperSlider.value; });
  stokeBtn.addEventListener('click', () => { temp = Math.min(1340, temp + 48); updateHud(); });
  shutBtn.addEventListener('click', () => {
    if (slump >= 80 && slump <= 100) {
      score += 140 + stage * 15;
      setupStage(stage >= 10 ? 1 : stage + 1);
    } else {
      score = Math.max(0, score - 25);
      statusEl.textContent = `Cone slump at ${Math.round(slump)}% — clam between 80% and 100%.`;
      updateHud();
    }
  });
  resetBtn.addEventListener('click', () => { score = 0; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); stokeBtn.click(); }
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
