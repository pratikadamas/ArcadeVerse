(function () {
  'use strict';
  const canvas = document.getElementById('wd-canvas');
  const ctx = canvas.getContext('2d');
  const angleInput = document.getElementById('wd-angle');
  const danceEl = document.getElementById('wd-dance');
  const modal = document.getElementById('wd-modal');

  let dance = 1;
  let targetDeg = 60;

  function draw() {
    const deg = parseInt(angleInput.value, 10);
    const rad = (deg * Math.PI) / 180;
    const tRad = (targetDeg * Math.PI) / 180;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.stroke();

    // Target nectar grove
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(tRad) * 120, cy + Math.sin(tRad) * 120, 10, 0, Math.PI * 2);
    ctx.fill();

    // Waggle vector
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * 110, cy + Math.sin(rad) * 110);
    ctx.stroke();

    danceEl.textContent = `Dance ${dance} / 10`;
  }

  function signal() {
    const deg = parseInt(angleInput.value, 10);
    if (Math.abs(deg - targetDeg) <= 15) {
      dance = (dance % 10) + 1;
      targetDeg = (dance * 47) % 360;
      draw();
    }
  }

  angleInput.addEventListener('input', draw);
  document.getElementById('wd-signal-btn').addEventListener('click', signal);
  document.getElementById('wd-reset-btn').addEventListener('click', () => { dance = 1; targetDeg = 60; draw(); });
  document.getElementById('wd-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('wd-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); signal(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });
  draw();
})();
