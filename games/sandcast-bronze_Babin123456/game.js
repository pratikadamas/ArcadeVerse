(() => {
  const canvas = document.getElementById('sandCanvas');
  const ctx = canvas.getContext('2d');
  const patternEl = document.getElementById('patternDisplay');
  const soundEl = document.getElementById('soundDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const ramSlider = document.getElementById('ramSlider');
  const chokeSlider = document.getElementById('chokeSlider');
  const ramVal = document.getElementById('ramVal');
  const chokeVal = document.getElementById('chokeVal');
  const pourBtn = document.getElementById('pourBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let pattern = 1;
  let score = 0;

  function getSoundness() {
    const ram = parseInt(ramSlider.value, 10);
    const choke = parseInt(chokeSlider.value, 10);
    const ramErr = Math.max(0, Math.abs(ram - 65) - 10) * 1.5;
    const chokeErr = Math.max(0, Math.abs(choke - 18) - 4) * 3.0;
    return Math.max(20, Math.round(100 - ramErr - chokeErr));
  }

  function updateHud() {
    const s = getSoundness();
    patternEl.textContent = `${pattern} / 10`;
    soundEl.textContent = `${s}%`;
    soundEl.style.color = s >= 85 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Cope and drag flask
    ctx.fillStyle = '#44403c';
    ctx.fillRect(180, 90, 540, 280);
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 4;
    ctx.strokeRect(180, 90, 540, 280);

    // Sprue, runner, and casting cavity
    ctx.fillStyle = '#d97706';
    ctx.fillRect(260, 90, parseInt(chokeSlider.value, 10) * 1.4, 150);
    ctx.fillRect(260, 220, 320, 24);
    ctx.fillRect(360, 170, 220, 120);
  }

  function pourBronze() {
    const s = getSoundness();
    if (s >= 85) {
      score += s + pattern * 15;
      pattern = pattern >= 10 ? 1 : pattern + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  ramSlider.addEventListener('input', () => { ramVal.textContent = ramSlider.value; updateHud(); draw(); });
  chokeSlider.addEventListener('input', () => { chokeVal.textContent = chokeSlider.value; updateHud(); draw(); });
  pourBtn.addEventListener('click', pourBronze);
  resetBtn.addEventListener('click', () => { pattern = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pourBronze(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  draw();
})();
