(() => {
  const canvas = document.getElementById('skyCanvas');
  const ctx = canvas.getContext('2d');
  const relayEl = document.getElementById('relayDisplay');
  const windEl = document.getElementById('windDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const headingSlider = document.getElementById('headingSlider');
  const headVal = document.getElementById('headVal');
  const launchBtn = document.getElementById('launchBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let relay = 1;
  let score = 0;
  let wind = 8;

  function setupRelay(lvl) {
    wind = (lvl % 2 === 0 ? -1 : 1) * (6 + (lvl % 5) * 4);
    updateHud();
    draw();
  }

  function updateHud() {
    relayEl.textContent = `${relay} / 10`;
    windEl.textContent = `${wind >= 0 ? '+' : ''}${wind} kt`;
    scoreEl.textContent = `${score}`;
  }

  function getLandingY() {
    const hdg = parseInt(headingSlider.value, 10);
    return H / 2 + (hdg + wind) * 5;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Target dovecote
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(W - 90, H / 2 - 28, 36, 56);

    // Predicted flight path
    const endY = getLandingY();
    ctx.strokeStyle = Math.abs(endY - H / 2) <= 28 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(80, H / 2);
    ctx.lineTo(W - 90, endY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function releasePigeon() {
    const err = Math.abs(getLandingY() - H / 2);
    if (err <= 28) {
      score += 120 + relay * 15;
      relay = relay >= 10 ? 1 : relay + 1;
      setupRelay(relay);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  headingSlider.addEventListener('input', () => { headVal.textContent = headingSlider.value; draw(); });
  launchBtn.addEventListener('click', releasePigeon);
  resetBtn.addEventListener('click', () => { relay = 1; score = 0; setupRelay(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); releasePigeon(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupRelay(1);
})();
