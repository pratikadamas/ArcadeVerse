(() => {
  'use strict';

  const canvas = document.getElementById('ironCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const fabricEl = document.getElementById('fabricDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const draftSlider = document.getElementById('draftSlider');
  const steamSlider = document.getElementById('steamSlider');
  const draftVal = document.getElementById('draftVal');
  const steamVal = document.getElementById('steamVal');
  const pressBtn = document.getElementById('pressBtn');
  const coolBtn = document.getElementById('coolBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;

  const FABRICS = [
    { name: 'Silk', min: 120, max: 145, color: '#e2e8f0' },
    { name: 'Wool', min: 150, max: 175, color: '#94a3b8' },
    { name: 'Linen', min: 190, max: 220, color: '#fde68a' }
  ];

  let stage = 1;
  let score = 0;
  let temp = 150;
  let progress = 0;
  let ironX = 220;
  let ironDir = 1;
  let steamPuffs = [];
  let rafId = null;
  let lastTime = performance.now();

  function getFabric() {
    return FABRICS[(stage - 1) % FABRICS.length];
  }

  function setupStage(lvl) {
    stage = lvl;
    progress = 0;
    const f = getFabric();
    statusEl.textContent = `Stage ${stage}: Hold soleplate between ${f.min}-${f.max} C for ${f.name}.`;
    updateHud();
  }

  function updateHud() {
    const f = getFabric();
    const ok = temp >= f.min && temp <= f.max;
    stageEl.textContent = `${stage} / 10`;
    fabricEl.textContent = f.name;
    tempEl.textContent = `${Math.round(temp)} C`;
    tempEl.style.color = ok ? '#4ade80' : (temp > f.max ? '#f87171' : '#facc15');
    scoreEl.textContent = `${score}`;
  }

  function spawnSteam(x, y) {
    for (let i = 0; i < 6; i++) {
      steamPuffs.push({
        x: x + (Math.random() - 0.5) * 60,
        y,
        vy: -25 - Math.random() * 35,
        r: 6 + Math.random() * 8,
        life: 0.7
      });
    }
  }

  function pressSeam() {
    const f = getFabric();
    if (temp >= f.min && temp <= f.max) {
      progress += 35;
      score += 80 + stage * 10;
      spawnSteam(ironX, 245);
      if (progress >= 100) {
        score += 100;
        setupStage(stage >= 10 ? 1 : stage + 1);
      } else {
        statusEl.textContent = `Crisp ${f.name} seam pressed! (${Math.min(100, progress)}%)`;
        updateHud();
      }
    } else if (temp > f.max) {
      score = Math.max(0, score - 30);
      statusEl.textContent = `Too hot! Scorched ${f.name}. Increase mist or lower damper.`;
      updateHud();
    } else {
      statusEl.textContent = `Too cool for ${f.name}. Open the charcoal damper slightly.`;
    }
  }

  function step(dt) {
    const draft = parseInt(draftSlider.value, 10);
    const steam = parseInt(steamSlider.value, 10);
    const heatIn = draft * 0.28;
    const coolOut = 6.5 + steam * 0.16;
    temp = Math.max(80, Math.min(260, temp + (heatIn - coolOut) * dt * 2.2));

    ironX += ironDir * 95 * dt;
    if (ironX > W - 210 || ironX < 210) ironDir *= -1;

    steamPuffs = steamPuffs.filter((p) => p.life > 0);
    steamPuffs.forEach((p) => {
      p.life -= dt;
      p.y += p.vy * dt;
      p.r += dt * 10;
    });

    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const f = getFabric();

    // Tailor pressing table
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(120, 260, W - 240, 120);

    // Fabric bolt
    ctx.fillStyle = f.color;
    ctx.fillRect(150, 238, W - 300, 28);

    // Press progress bar
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(150, 405, W - 300, 18);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(150, 405, (W - 300) * (Math.min(100, progress) / 100), 18);

    // Temperature band gauge
    const gX = 150;
    const gW = W - 300;
    ctx.fillStyle = '#292524';
    ctx.fillRect(gX, 65, gW, 24);
    const minP = (f.min - 80) / 180;
    const maxP = (f.max - 80) / 180;
    ctx.fillStyle = 'rgba(74, 222, 128, 0.5)';
    ctx.fillRect(gX + gW * minP, 65, gW * (maxP - minP), 24);
    const curP = (temp - 80) / 180;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(gX + gW * curP - 4, 58, 8, 38);

    // Charcoal goose iron body
    ctx.fillStyle = '#44403c';
    ctx.beginPath();
    ctx.moveTo(ironX - 58, 236);
    ctx.lineTo(ironX + 58, 236);
    ctx.lineTo(ironX + 42, 182);
    ctx.lineTo(ironX - 42, 182);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = temp > f.max ? '#ef4444' : '#f97316';
    ctx.fillRect(ironX - 28, 198, 56, 12);

    // Steam puffs
    steamPuffs.forEach((p) => {
      ctx.fillStyle = `rgba(241, 245, 249, ${p.life * 0.6})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  draftSlider.addEventListener('input', () => { draftVal.textContent = draftSlider.value; });
  steamSlider.addEventListener('input', () => { steamVal.textContent = steamSlider.value; });
  pressBtn.addEventListener('click', pressSeam);
  coolBtn.addEventListener('click', () => { temp = Math.max(80, temp - 22); updateHud(); });
  resetBtn.addEventListener('click', () => { score = 0; temp = 150; setupStage(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pressSeam(); }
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
