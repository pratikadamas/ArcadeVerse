(function () {
  'use strict';

  const canvas = document.getElementById('srx-canvas');
  const ctx = canvas.getContext('2d');
  const chamberEl = document.getElementById('srx-chamber');
  const focusEl = document.getElementById('srx-focus');
  const modal = document.getElementById('srx-modal');

  let chamber = 1;
  let focus = 100;
  let slowMo = false;
  let player = { x: 60, y: 190, r: 10 };
  let shards = [];

  function resetChamber() {
    player = { x: 60, y: 190, r: 10 };
    shards = Array.from({ length: 6 + chamber }, (_, i) => ({
      x: 240 + (i % 3) * 140,
      y: 60 + ((i * 53) % 260),
      vx: -1.6 - (chamber * 0.15),
      vy: (i % 2 === 0 ? 1 : -1) * 1.4,
      r: 14
    }));
  }

  function tick() {
    const dt = slowMo && focus > 0 ? 0.25 : 1.0;
    if (slowMo) focus = Math.max(0, focus - 0.8);
    else focus = Math.min(100, focus + 0.3);

    for (const s of shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < 20 || s.y > canvas.height - 20) s.vy *= -1;
      if (s.x < -20) s.x = canvas.width + 20;
      if (Math.hypot(player.x - s.x, player.y - s.y) < player.r + s.r) {
        resetChamber();
      }
    }

    if (player.x > canvas.width - 30) {
      chamber = (chamber % 10) + 1;
      resetChamber();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Goal zone
    ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
    ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

    // Shards
    ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
    for (const s of shards) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.r);
      ctx.lineTo(s.x + s.r, s.y + s.r * 0.6);
      ctx.lineTo(s.x - s.r, s.y + s.r * 0.6);
      ctx.closePath();
      ctx.fill();
    }

    // Player
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    chamberEl.textContent = `Chamber ${chamber} / 10`;
    focusEl.textContent = `Focus: ${Math.round(focus)}%`;
    requestAnimationFrame(tick);
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    shards = shards.filter((s) => Math.hypot(s.x - cx, s.y - cy) > 45);
  });

  document.getElementById('srx-slow-btn').addEventListener('pointerdown', () => { slowMo = true; });
  document.getElementById('srx-slow-btn').addEventListener('pointerup', () => { slowMo = false; });
  document.getElementById('srx-reset-btn').addEventListener('click', resetChamber);
  document.getElementById('srx-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('srx-close-modal').addEventListener('click', () => { modal.hidden = true; });

  window.addEventListener('keydown', (e) => {
    const step = 18;
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') player.y = Math.max(16, player.y - step);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') player.y = Math.min(canvas.height - 16, player.y + step);
    else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') player.x = Math.max(16, player.x - step);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') player.x = Math.min(canvas.width - 16, player.x + step);
    else if (e.key === 'Shift' || e.code === 'Space') { e.preventDefault(); slowMo = true; }
    else if (e.key === 'Escape') modal.hidden = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' || e.code === 'Space') slowMo = false;
  });

  resetChamber();
  tick();
})();
