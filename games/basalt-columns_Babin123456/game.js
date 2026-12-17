(function () {
  'use strict';

  const canvas = document.getElementById('bc-canvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('bc-stage');
  const ventsEl = document.getElementById('bc-vents');
  const modal = document.getElementById('bc-modal');

  let sill = 1;
  let vents = [];

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (vents.length >= 2) {
      const step = 8;
      for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) {
          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < vents.length; i++) {
            const d = (x - vents[i].x) ** 2 + (y - vents[i].y) ** 2;
            if (d < bestD) { bestD = d; best = i; }
          }
          ctx.fillStyle = `hsl(${(best * 45) % 360}, 35%, 22%)`;
          ctx.fillRect(x, y, step, step);
        }
      }
    }

    for (const v of vents) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    stageEl.textContent = `Sill ${sill} / 10`;
    ventsEl.textContent = `Vents: ${vents.length} / 6`;
  }

  canvas.addEventListener('click', (e) => {
    if (vents.length >= 6) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    vents.push({ x, y });
    draw();
  });

  document.getElementById('bc-cool-btn').addEventListener('click', () => {
    if (vents.length >= 3) {
      sill = (sill % 10) + 1;
      vents = [];
      draw();
    }
  });
  document.getElementById('bc-reset-btn').addEventListener('click', () => { vents = []; draw(); });
  document.getElementById('bc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('bc-cool-btn').click(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  draw();
})();
