(() => {
  const canvas = document.getElementById('cs-canvas');
  const ctx = canvas.getContext('2d');
  const modal = document.getElementById('cs-modal');

  let level = 1;
  let score = 0;
  let x = 100;
  let y = 170;
  let heading = 0;
  let gate = { x: 640, y: 170, r: 24 };

  function loop() {
    const rad = (heading * Math.PI) / 180;
    x = (x + Math.cos(rad) * 2.2 + canvas.width) % canvas.width;
    y = Math.max(24, Math.min(canvas.height - 24, y + Math.sin(rad) * 2.2));

    if (Math.hypot(x - gate.x, y - gate.y) < gate.r + 12) {
      score += 100 * level;
      level = level >= 10 ? 1 : level + 1;
      gate = { x: 140 + Math.random() * 520, y: 50 + Math.random() * 240, r: 24 };
    }

    document.getElementById('cs-level').textContent = `${level} / 10`;
    document.getElementById('cs-head').textContent = `${Math.round(heading)} deg`;
    document.getElementById('cs-score').textContent = `${score}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(gate.x, gate.y, gate.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(loop);
  }

  document.getElementById('cs-left').addEventListener('click', () => { heading -= 18; });
  document.getElementById('cs-right').addEventListener('click', () => { heading += 18; });
  document.getElementById('cs-restart-btn').addEventListener('click', () => { level = 1; score = 0; x = 100; y = 170; heading = 0; });
  document.getElementById('cs-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cs-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') heading -= 15;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') heading += 15;
    if (e.key === 'Escape') modal.hidden = true;
  });

  requestAnimationFrame(loop);
})();
