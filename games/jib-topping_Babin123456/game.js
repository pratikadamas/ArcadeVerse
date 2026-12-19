(() => {
  const canvas = document.getElementById('craneCanvas');
  const ctx = canvas.getContext('2d');
  const liftEl = document.getElementById('liftDisplay');
  const heelEl = document.getElementById('heelDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const boomSlider = document.getElementById('boomSlider');
  const ballastSlider = document.getElementById('ballastSlider');
  const boomVal = document.getElementById('boomVal');
  const ballastVal = document.getElementById('ballastVal');
  const hoistBtn = document.getElementById('hoistBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let lift = 1;
  let score = 0;
  let cargoMass = 40;

  function setupLift(lvl) {
    cargoMass = 30 + lvl * 7;
    updateHud();
    draw();
  }

  function getDeckHeel() {
    const ang = (parseInt(boomSlider.value, 10) * Math.PI) / 180;
    const ballast = parseInt(ballastSlider.value, 10);
    const loadMoment = cargoMass * Math.cos(ang) * 1.4;
    const ballastMoment = ballast * 0.9;
    return (loadMoment - ballastMoment) * 0.12;
  }

  function updateHud() {
    const heel = getDeckHeel();
    liftEl.textContent = `${lift} / 10`;
    heelEl.textContent = `${heel.toFixed(1)} deg`;
    heelEl.style.color = Math.abs(heel) <= 2.0 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 320, W, H - 320);

    const heel = getDeckHeel();
    ctx.save();
    ctx.translate(W / 2, 315);
    ctx.rotate((heel * Math.PI) / 180);

    // Barge hull
    ctx.fillStyle = '#334155';
    ctx.fillRect(-200, -25, 400, 50);

    // Sheerlegs boom
    const ang = (parseInt(boomSlider.value, 10) * Math.PI) / 180;
    const bx = 90 + Math.cos(ang) * 190;
    const by = -25 - Math.sin(ang) * 190;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(90, -25);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Cargo block
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx, by + 70);
    ctx.stroke();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(bx - 18, by + 70, 36, 28);

    ctx.restore();
  }

  function hoist() {
    const heel = Math.abs(getDeckHeel());
    if (heel <= 2.0) {
      score += 120 + lift * 15;
      lift = lift >= 10 ? 1 : lift + 1;
      setupLift(lift);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  boomSlider.addEventListener('input', () => { boomVal.textContent = boomSlider.value; updateHud(); draw(); });
  ballastSlider.addEventListener('input', () => { ballastVal.textContent = ballastSlider.value; updateHud(); draw(); });
  hoistBtn.addEventListener('click', hoist);
  resetBtn.addEventListener('click', () => { lift = 1; score = 0; setupLift(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); hoist(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLift(1);
})();
