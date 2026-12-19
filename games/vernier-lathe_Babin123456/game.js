(() => {
  const canvas = document.getElementById('latheCanvas');
  const ctx = canvas.getContext('2d');
  const passEl = document.getElementById('passDisplay');
  const tpiEl = document.getElementById('tpiDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const infeedSlider = document.getElementById('infeedSlider');
  const infeedVal = document.getElementById('infeedVal');
  const engageBtn = document.getElementById('engageBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let pass = 1;
  let score = 0;
  let dialAngle = 0;
  let lastTime = performance.now();

  function updateHud() {
    passEl.textContent = `${pass} / 10`;
    tpiEl.textContent = `${12 + (pass % 4) * 4} TPI`;
    scoreEl.textContent = `${score}`;
  }

  function engageHalfNut() {
    const norm = ((dialAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dist = Math.min(norm, Math.PI * 2 - norm);
    const infeed = parseFloat(infeedSlider.value);
    const goodInfeed = infeed >= 0.010 && infeed <= 0.025;

    if (dist < 0.35 && goodInfeed) {
      score += 120 + pass * 15;
      pass = pass >= 10 ? 1 : pass + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    dialAngle += (1.8 + pass * 0.15) * dt;
    ctx.clearRect(0, 0, W, H);

    // Workpiece & chuck
    ctx.fillStyle = '#475569';
    ctx.fillRect(100, 140, 90, 180);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(190, 185, 360, 90);

    // Thread grooves
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (let x = 210; x < 530; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 185);
      ctx.lineTo(x + 6, 275);
      ctx.stroke();
    }

    // Thread-chasing dial
    const cx = 720;
    const cy = H / 2;
    const r = 95;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Target index at top
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(cx - 8, cy - r - 8, 16, 16);

    // Rotating dial hand
    const hx = cx + Math.sin(dialAngle) * (r - 15);
    const hy = cy - Math.cos(dialAngle) * (r - 15);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  infeedSlider.addEventListener('input', () => { infeedVal.textContent = parseFloat(infeedSlider.value).toFixed(3); });
  engageBtn.addEventListener('click', engageHalfNut);
  resetBtn.addEventListener('click', () => { pass = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); engageHalfNut(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
