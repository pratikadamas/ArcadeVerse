(() => {
  const canvas = document.getElementById('poolCanvas');
  const ctx = canvas.getContext('2d');
  const cycleEl = document.getElementById('cycleDisplay');
  const salEl = document.getElementById('salDisplay');
  const popEl = document.getElementById('popDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const shadeSlider = document.getElementById('shadeSlider');
  const shadeVal = document.getElementById('shadeVal');
  const freshBtn = document.getElementById('freshBtn');
  const nutrientBtn = document.getElementById('nutrientBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let cycle = 1;
  let salinity = 35;
  let nutrients = 60;
  let score = 0;
  let timer = 0;
  let microbes = [];
  let lastTime = performance.now();

  function spawnMicrobes(count) {
    microbes = [];
    for (let i = 0; i < count; i++) {
      microbes.push({
        x: 80 + Math.random() * (W - 160),
        y: 80 + Math.random() * (H - 160),
        vx: (Math.random() - 0.5) * 70,
        vy: (Math.random() - 0.5) * 70,
        r: 4 + Math.random() * 3
      });
    }
  }

  function updateHud() {
    cycleEl.textContent = `${cycle} / 10`;
    salEl.textContent = `${salinity.toFixed(1)} ppt`;
    popEl.textContent = `${microbes.length}`;
    scoreEl.textContent = `${score}`;
  }

  function step(dt) {
    const shade = parseInt(shadeSlider.value, 10) / 100;
    const evap = (1 - shade) * 0.42 * dt;
    salinity = Math.min(55, Math.max(20, salinity + evap));
    nutrients = Math.max(0, nutrients - microbes.length * 0.08 * dt);

    timer += dt;
    if (timer >= 8) {
      timer = 0;
      const healthy = salinity >= 28 && salinity <= 40 && nutrients > 15;
      if (healthy) {
        score += microbes.length * 5;
        cycle = cycle >= 10 ? 1 : cycle + 1;
        if (microbes.length < 40) microbes.push({ x: W / 2, y: H / 2, vx: 40, vy: -30, r: 5 });
      } else if (microbes.length > 6) {
        microbes.pop();
      }
      salinity = 35;
      updateHud();
    }

    microbes.forEach((m) => {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 50 || m.x > W - 50) m.vx *= -1;
      if (m.y < 50 || m.y > H - 50) m.vy *= -1;
    });

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#072229';
    ctx.fillRect(30, 30, W - 60, H - 60);
    ctx.strokeStyle = '#1e5863';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 30, W - 60, H - 60);

    // Kelp shade overlay
    ctx.fillStyle = `rgba(6, 78, 59, ${shade * 0.35})`;
    ctx.fillRect(30, 30, W - 60, H - 60);

    // Microbes
    microbes.forEach((m) => {
      ctx.fillStyle = salinity > 40 ? '#fbbf24' : '#2dd4bf';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    });

    updateHud();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  shadeSlider.addEventListener('input', () => { shadeVal.textContent = shadeSlider.value; });
  freshBtn.addEventListener('click', () => { salinity = Math.max(20, salinity - 3); updateHud(); });
  nutrientBtn.addEventListener('click', () => { nutrients = Math.min(100, nutrients + 25); score += 10; updateHud(); });
  resetBtn.addEventListener('click', () => { cycle = 1; salinity = 35; nutrients = 60; score = 0; spawnMicrobes(24); updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); nutrients = Math.min(100, nutrients + 25); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  spawnMicrobes(24);
  updateHud();
  requestAnimationFrame(loop);
})();
