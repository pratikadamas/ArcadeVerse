(() => {
  const canvas = document.getElementById('simCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const mappedEl = document.getElementById('mappedDisplay');
  const accEl = document.getElementById('accDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const gainSlider = document.getElementById('gainSlider');
  const threshSlider = document.getElementById('threshSlider');
  const gainVal = document.getElementById('gainVal');
  const threshVal = document.getElementById('threshVal');
  const pulseBtn = document.getElementById('pulseBtn');
  const autoBtn = document.getElementById('autoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const SURFACE_Y = 175;
  const BINS = 60;

  let level = 1;
  let score = 0;
  let planeX = 40;
  let planeSpeed = 75;
  let autoScan = false;
  let autoTimer = 0;
  let turbidity = 0.012;
  let seabed = [];
  let measured = new Array(BINS).fill(null);
  let pulses = [];
  let lastTime = performance.now();

  function buildLevel(lvl) {
    turbidity = 0.008 + lvl * 0.0018;
    seabed = [];
    measured.fill(null);
    pulses = [];
    planeX = 40;
    for (let i = 0; i <= BINS; i++) {
      const t = i / BINS;
      const shoal = Math.sin(t * Math.PI * (2 + (lvl % 3))) * (38 + lvl * 3);
      const ridge = Math.cos(t * Math.PI * 5 + lvl) * 18;
      seabed.push(Math.min(H - 35, Math.max(SURFACE_Y + 45, 315 + shoal + ridge)));
    }
    updateHud();
  }

  function firePulse() {
    const bin = Math.max(0, Math.min(BINS - 1, Math.floor((planeX / W) * BINS)));
    const trueDepth = seabed[bin] - SURFACE_Y;
    const gain = parseFloat(gainSlider.value);
    const thresh = parseFloat(threshSlider.value);
    const attenuation = Math.exp(-turbidity * trueDepth * 0.08);
    const signal = Math.min(1.5, attenuation * gain * 0.85);
    const noise = (Math.random() - 0.5) * 0.14;
    const detected = signal + noise >= thresh;

    let estY = null;
    if (detected) {
      const err = (Math.random() - 0.5) * (10 / Math.max(0.4, gain));
      estY = Math.max(SURFACE_Y + 20, Math.min(H - 20, seabed[bin] + err));
      const wasNull = measured[bin] === null;
      measured[bin] = estY;
      const diff = Math.abs(estY - seabed[bin]);
      if (wasNull && diff < 16) score += Math.round(25 - diff);
    }
    pulses.push({ x: planeX, y: SURFACE_Y, targetY: estY || SURFACE_Y + 80, life: 0.45, hit: detected });
    updateHud();
    checkCompletion();
  }

  function checkCompletion() {
    const count = measured.filter((v) => v !== null).length;
    if (count >= Math.floor(BINS * 0.82)) {
      level = level >= 10 ? 1 : level + 1;
      buildLevel(level);
    }
  }

  function updateHud() {
    const count = measured.filter((v) => v !== null).length;
    const pct = Math.round((count / BINS) * 100);
    let errSum = 0;
    measured.forEach((v, i) => { if (v !== null) errSum += Math.abs(v - seabed[i]); });
    const acc = count ? Math.max(0, Math.round(100 - (errSum / count) * 1.4)) : 100;
    levelEl.textContent = `${level} / 10`;
    mappedEl.textContent = `${pct}%`;
    accEl.textContent = `${acc}%`;
    scoreEl.textContent = `${score}`;
  }

  function draw(dt) {
    planeX += planeSpeed * dt;
    if (planeX > W - 20) planeX = 20;
    if (autoScan) {
      autoTimer += dt;
      if (autoTimer > 0.18) { autoTimer = 0; firePulse(); }
    }

    ctx.clearRect(0, 0, W, H);

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
    sky.addColorStop(0, '#091829');
    sky.addColorStop(1, '#123352');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, SURFACE_Y);

    // Water column
    const water = ctx.createLinearGradient(0, SURFACE_Y, 0, H);
    water.addColorStop(0, 'rgba(14, 116, 144, 0.55)');
    water.addColorStop(1, 'rgba(4, 24, 38, 0.95)');
    ctx.fillStyle = water;
    ctx.fillRect(0, SURFACE_Y, W, H - SURFACE_Y);

    // Seabed truth
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i <= BINS; i++) ctx.lineTo((i / BINS) * W, seabed[i]);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Measured points
    for (let i = 0; i < BINS; i++) {
      if (measured[i] !== null) {
        const x = ((i + 0.5) / BINS) * W;
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(x, measured[i], 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pulses
    pulses = pulses.filter((p) => p.life > 0);
    pulses.forEach((p) => {
      p.life -= dt;
      ctx.strokeStyle = p.hit ? 'rgba(34, 211, 238, 0.75)' : 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, 58);
      ctx.lineTo(p.x, p.targetY);
      ctx.stroke();
    });

    // Aircraft
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(planeX - 18, 52);
    ctx.lineTo(planeX + 20, 52);
    ctx.lineTo(planeX + 8, 44);
    ctx.lineTo(planeX - 12, 44);
    ctx.closePath();
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  gainSlider.addEventListener('input', () => { gainVal.textContent = parseFloat(gainSlider.value).toFixed(1); });
  threshSlider.addEventListener('input', () => { threshVal.textContent = parseFloat(threshSlider.value).toFixed(2); });
  pulseBtn.addEventListener('click', firePulse);
  autoBtn.addEventListener('click', () => {
    autoScan = !autoScan;
    autoBtn.textContent = `Auto-Scan: ${autoScan ? 'On' : 'Off'}`;
  });
  resetBtn.addEventListener('click', () => { score = 0; level = 1; buildLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); firePulse(); }
    if (e.key === 'ArrowRight' || e.key === 'd') planeSpeed = Math.min(180, planeSpeed + 20);
    if (e.key === 'ArrowLeft' || e.key === 'a') planeSpeed = Math.max(25, planeSpeed - 20);
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  buildLevel(1);
  requestAnimationFrame(loop);
})();
