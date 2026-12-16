(function () {
  'use strict';

  const canvas = document.getElementById('rb-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('rb-level');
  const ribbonsEl = document.getElementById('rb-ribbons');
  const aoaEl = document.getElementById('rb-aoa');
  const modal = document.getElementById('rb-modal');

  let course = 1;
  let ribbons = 0;
  let plane = { x: 100, y: 180, vy: 0, aoa: 0, inverted: false };
  let target = { x: 540, y: 255, snagged: false };

  function resetCourse() {
    plane = { x: 80, y: 180, vy: 0, aoa: 0, inverted: false };
    target = { x: 520, y: 255, snagged: false };
  }

  function tick() {
    plane.x += 2.6;
    plane.y = Math.max(30, Math.min(275, plane.y + plane.vy));
    plane.vy *= 0.94;

    if (!target.snagged && Math.hypot(plane.x - target.x, plane.y - target.y) < 34 && plane.inverted) {
      target.snagged = true;
      ribbons++;
    }

    if (plane.x > canvas.width + 20) {
      if (target.snagged) course = (course % 10) + 1;
      resetCourse();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Pylon & ribbon
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(target.x, 285);
    ctx.lineTo(target.x, 235);
    ctx.stroke();

    if (!target.snagged) {
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(target.x - 16, target.y - 4, 32, 8);
    }

    // Biplane
    ctx.save();
    ctx.translate(plane.x, plane.y);
    if (plane.inverted) ctx.scale(1, -1);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-18, -6, 36, 12);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-8, -14, 18, 6);
    ctx.restore();

    levelEl.textContent = `Course ${course} / 10`;
    ribbonsEl.textContent = `Ribbons: ${ribbons}`;
    aoaEl.textContent = `AoA: ${Math.round(plane.aoa)} deg${Math.abs(plane.aoa) > 16 ? ' (STALL)' : ''}`;
    requestAnimationFrame(tick);
  }

  function pitch(delta) {
    plane.vy += delta;
    plane.aoa = Math.max(-22, Math.min(22, plane.aoa + delta * 3));
  }

  document.getElementById('rb-up-btn').addEventListener('click', () => pitch(-1.8));
  document.getElementById('rb-down-btn').addEventListener('click', () => pitch(1.8));
  document.getElementById('rb-roll-btn').addEventListener('click', () => { plane.inverted = !plane.inverted; });
  document.getElementById('rb-reset-btn').addEventListener('click', resetCourse);
  document.getElementById('rb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('rb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') pitch(-1.8);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') pitch(1.8);
    else if (e.code === 'Space') { e.preventDefault(); plane.inverted = !plane.inverted; }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  tick();
})();
