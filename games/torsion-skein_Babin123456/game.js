(function () {
  'use strict';

  const canvas = document.getElementById('tsk-canvas');
  const ctx = canvas.getContext('2d');
  const torqueInput = document.getElementById('tsk-torque');
  const elevInput = document.getElementById('tsk-elev');
  const rangeEl = document.getElementById('tsk-range');
  const windEl = document.getElementById('tsk-wind');
  const modal = document.getElementById('tsk-modal');

  let range = 1;
  let wind = 1.5;
  let targetX = 560;
  let bolt = null;

  function resetRange() {
    wind = ((range % 5) - 2) * 0.8;
    targetX = 420 + ((range * 43) % 260);
    bolt = null;
  }

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ground
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 320, canvas.width, 60);

    // Target beacon
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(targetX - 16, 296, 32, 24);

    if (bolt) {
      bolt.vx += wind * 0.015;
      bolt.vy += 0.28;
      bolt.x += bolt.vx;
      bolt.y += bolt.vy;

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, 5, 0, Math.PI * 2);
      ctx.fill();

      if (Math.abs(bolt.x - targetX) < 22 && bolt.y >= 292 && bolt.y <= 324) {
        range = (range % 10) + 1;
        resetRange();
      } else if (bolt.y > 320 || bolt.x > canvas.width) {
        bolt = null;
      }
    }

    rangeEl.textContent = `Range ${range} / 10`;
    windEl.textContent = `Wind: ${wind >= 0 ? '+' : ''}${wind.toFixed(1)} m/s`;
    requestAnimationFrame(tick);
  }

  function fire() {
    if (bolt) return;
    const speed = parseFloat(torqueInput.value) * 0.16;
    const rad = (parseFloat(elevInput.value) * Math.PI) / 180;
    bolt = { x: 60, y: 310, vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed };
  }

  document.getElementById('tsk-fire-btn').addEventListener('click', fire);
  document.getElementById('tsk-reset-btn').addEventListener('click', resetRange);
  document.getElementById('tsk-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('tsk-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); fire(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  resetRange();
  tick();
})();
