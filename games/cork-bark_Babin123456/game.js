(function () {
  'use strict';

  const canvas = document.getElementById('cb-canvas');
  const ctx = canvas.getContext('2d');
  const depthInput = document.getElementById('cb-depth');
  const levelEl = document.getElementById('cb-level');
  const healthEl = document.getElementById('cb-health');
  const modal = document.getElementById('cb-modal');

  let grove = 1;
  let health = 100;
  let targetDepth = 26;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Trunk cross-section
    ctx.fillStyle = '#991b1b'; // Crimson mother layer
    ctx.fillRect(280, 50, 200, 280);

    ctx.fillStyle = '#92400e'; // Outer cork phellem
    ctx.fillRect(250, 50, 30, 280);
    ctx.fillRect(480, 50, 30, 280);

    // Blade depth indicator
    const d = parseInt(depthInput.value, 10);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(250 + d, 40);
    ctx.lineTo(250 + d, 340);
    ctx.stroke();

    levelEl.textContent = `Grove ${grove} / 10 (Target: ${targetDepth} mm)`;
    healthEl.textContent = `Cambium: ${health}%`;
  }

  function strip() {
    const d = parseInt(depthInput.value, 10);
    if (d > targetDepth + 4) {
      health = Math.max(0, health - 20);
    } else if (Math.abs(d - targetDepth) <= 4) {
      grove = (grove % 10) + 1;
      targetDepth = 20 + ((grove * 3) % 14);
    }
    draw();
  }

  depthInput.addEventListener('input', draw);
  document.getElementById('cb-strip-btn').addEventListener('click', strip);
  document.getElementById('cb-reset-btn').addEventListener('click', () => { grove = 1; health = 100; draw(); });
  document.getElementById('cb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); strip(); }
    else if (e.key === 'Escape') { modal.hidden = true; }
  });

  draw();
})();
