(() => {
  const canvas = document.getElementById('seismoCanvas');
  const ctx = canvas.getContext('2d');
  const quakeEl = document.getElementById('quakeDisplay');
  const trueLagEl = document.getElementById('trueLagDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const dampSlider = document.getElementById('dampSlider');
  const lagSlider = document.getElementById('lagSlider');
  const dampVal = document.getElementById('dampVal');
  const lagVal = document.getElementById('lagVal');
  const logBtn = document.getElementById('logBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let quake = 1;
  let score = 0;
  let trueLag = 12.0;
  let tOffset = 0;
  let lastTime = performance.now();

  function setupQuake(lvl) {
    trueLag = +(6.0 + ((lvl * 2.5) % 16)).toFixed(1);
    updateHud();
  }

  function updateHud() {
    quakeEl.textContent = `${quake} / 10`;
    trueLagEl.textContent = `${trueLag.toFixed(1)} s`;
    scoreEl.textContent = `${score}`;
  }

  function logEpicenter() {
    const damp = parseFloat(dampSlider.value);
    const lag = parseFloat(lagSlider.value);
    const dampOk = damp >= 0.60 && damp <= 0.90;
    const lagOk = Math.abs(lag - trueLag) <= 1.0;

    if (dampOk && lagOk) {
      score += 120 + quake * 15;
      quake = quake >= 10 ? 1 : quake + 1;
      setupQuake(quake);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  function draw(dt) {
    tOffset += dt * 40;
    const damp = parseFloat(dampSlider.value);
    ctx.clearRect(0, 0, W, H);

    // Smoked paper drum
    ctx.fillStyle = '#18181b';
    ctx.fillRect(40, 60, W - 80, H - 120);
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 60, W - 80, H - 120);

    // Seismogram trace
    ctx.beginPath();
    const pX = 220;
    const sX = pX + trueLag * 22;
    for (let x = 50; x < W - 50; x += 3) {
      let amp = 0;
      if (x > pX) amp += Math.exp(-(x - pX) * 0.015 * damp) * Math.sin((x - pX) * 0.25) * 35;
      if (x > sX) amp += Math.exp(-(x - sX) * 0.01 * damp) * Math.sin((x - sX) * 0.16) * 85;
      const y = H / 2 + amp;
      if (x === 50) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // P and S markers
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('P-Wave', pX, 85);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('S-Wave', sX, 85);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  dampSlider.addEventListener('input', () => { dampVal.textContent = parseFloat(dampSlider.value).toFixed(2); });
  lagSlider.addEventListener('input', () => { lagVal.textContent = parseFloat(lagSlider.value).toFixed(1); });
  logBtn.addEventListener('click', logEpicenter);
  resetBtn.addEventListener('click', () => { quake = 1; score = 0; setupQuake(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); logEpicenter(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupQuake(1);
  requestAnimationFrame(loop);
})();
