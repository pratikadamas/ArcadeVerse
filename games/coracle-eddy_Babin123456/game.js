(() => {
  const canvas = document.getElementById('ce-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('ce-level');
  const eddiesEl = document.getElementById('ce-eddies');
  const yawEl = document.getElementById('ce-yaw');
  const scoreEl = document.getElementById('ce-score');
  const modal = document.getElementById('ce-modal');

  let level = 1;
  let eddies = 0;
  let score = 0;
  let x = 380;
  let y = 290;
  let yaw = 0;
  let eddy = { x: 200 + Math.random() * 360, y: 110, r: 34 };

  function sweep(dir) { yaw += dir * 18; }
  function bowDraw() {
    const rad = (yaw * Math.PI) / 180;
    x = Math.max(40, Math.min(canvas.width - 40, x + Math.sin(rad) * 32));
    y = Math.max(40, Math.min(canvas.height - 40, y - Math.cos(rad) * 32));
  }

  function loop() {
    y = Math.min(canvas.height - 35, y + 0.5 + level * 0.08);
    if (Math.hypot(x - eddy.x, y - eddy.y) < eddy.r + 18) {
      eddies += 1;
      score += 100 * level;
      level = Math.min(10, 1 + Math.floor(eddies / 3));
      eddy = { x: 120 + Math.random() * (canvas.width - 240), y: 80 + Math.random() * 140, r: 34 };
    }
    levelEl.textContent = `${level} / 10`;
    eddiesEl.textContent = `${eddies}`;
    yawEl.textContent = `${Math.round(yaw)} deg`;
    scoreEl.textContent = `${score}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.beginPath();
    ctx.arc(eddy.x, eddy.y, eddy.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(loop);
  }

  document.getElementById('ce-left').addEventListener('click', () => sweep(-1));
  document.getElementById('ce-right').addEventListener('click', () => sweep(1));
  document.getElementById('ce-draw').addEventListener('click', bowDraw);
  document.getElementById('ce-restart-btn').addEventListener('click', () => {
    level = 1; eddies = 0; score = 0; x = 380; y = 290; yaw = 0;
  });
  document.getElementById('ce-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ce-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') sweep(-1);
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') sweep(1);
    if (e.key === ' ') { e.preventDefault(); bowDraw(); }
    if (e.key === 'Escape') modal.hidden = true;
  });

  requestAnimationFrame(loop);
})();
