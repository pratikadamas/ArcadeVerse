(() => {
  const canvas = document.getElementById('yardCanvas');
  const ctx = canvas.getContext('2d');
  const carsEl = document.getElementById('carsDisplay');
  const speedEl = document.getElementById('speedDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const brakeBtn = document.getElementById('brakeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let cars = 0;
  let score = 0;
  let carX = 80;
  let speed = 7.5;
  let rafId = null;
  let lastTime = performance.now();

  function spawnCar() {
    carX = 80;
    speed = 6.5 + (cars % 5) * 1.1;
    updateHud();
  }

  function updateHud() {
    carsEl.textContent = `${cars} / 12`;
    speedEl.textContent = `${speed.toFixed(1)} mph`;
    speedEl.style.color = speed >= 2.0 && speed <= 4.5 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function applyRetarder() {
    speed = Math.max(1.2, speed - 1.4);
    updateHud();
  }

  function step(dt) {
    carX += speed * 28 * dt;
    if (carX >= W - 120) {
      if (speed >= 2.0 && speed <= 4.5) {
        cars = cars >= 12 ? 1 : cars + 1;
        score += 110 + cars * 10;
      } else {
        score = Math.max(0, score - 25);
      }
      spawnCar();
    }

    ctx.clearRect(0, 0, W, H);
    // Hump track
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 260);
    ctx.lineTo(W - 40, 260);
    ctx.stroke();

    // Retarder zone
    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.fillRect(360, 210, 180, 70);

    // Standing coupler car
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(W - 110, 224, 60, 32);

    // Rolling freight car
    ctx.fillStyle = speed >= 2.0 && speed <= 4.5 ? '#4ade80' : '#f59e0b';
    ctx.fillRect(carX - 30, 224, 60, 32);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    rafId = requestAnimationFrame(loop);
  }

  brakeBtn.addEventListener('click', applyRetarder);
  resetBtn.addEventListener('click', () => { cars = 0; score = 0; spawnCar(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); applyRetarder(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  spawnCar();
  rafId = requestAnimationFrame(loop);
})();
