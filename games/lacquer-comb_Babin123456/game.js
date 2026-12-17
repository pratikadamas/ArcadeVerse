(() => {
  const canvas = document.getElementById('lc-canvas');
  const ctx = canvas.getContext('2d');
  const modal = document.getElementById('lc-modal');

  let level = 1;
  let drops = 0;
  let passes = 0;
  let circles = [];

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    circles.forEach((c) => {
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    });
    document.getElementById('lc-level').textContent = `${level} / 10`;
    document.getElementById('lc-drops').textContent = `${drops}`;
    document.getElementById('lc-passes').textContent = `${passes} / 3`;
  }

  document.getElementById('lc-drop-btn').addEventListener('click', () => {
    const palette = ['#f472b6', '#38bdf8', '#fbbf24', '#34d399'];
    circles.push({
      x: 80 + Math.random() * (canvas.width - 160),
      y: 60 + Math.random() * (canvas.height - 120),
      r: 22 + Math.random() * 18,
      color: palette[drops % palette.length]
    });
    drops += 1;
    draw();
  });

  document.getElementById('lc-rake-btn').addEventListener('click', () => {
    circles.forEach((c, i) => { c.y += Math.sin(i + passes) * 18; });
    passes += 1;
    if (passes >= 3) {
      level = level >= 10 ? 1 : level + 1;
      passes = 0;
      circles = [];
    }
    draw();
  });

  document.getElementById('lc-reset-btn').addEventListener('click', () => { circles = []; drops = 0; passes = 0; draw(); });
  document.getElementById('lc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('lc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  draw();
})();
