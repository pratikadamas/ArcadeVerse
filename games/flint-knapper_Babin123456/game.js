(function () {
  'use strict';

  const canvas = document.getElementById('fk-canvas');
  const ctx = canvas.getContext('2d');
  const angleInput = document.getElementById('fk-angle');
  const coreEl = document.getElementById('fk-core');
  const flakesEl = document.getElementById('fk-flakes');
  const modal = document.getElementById('fk-modal');

  let core = 1;
  let flakes = 0;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Obsidian biface core
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(260, 220);
    ctx.lineTo(380, 120 + flakes * 6);
    ctx.lineTo(500, 220);
    ctx.lineTo(380, 280);
    ctx.closePath();
    ctx.fill();

    // Strike vector
    const ang = (parseInt(angleInput.value, 10) * Math.PI) / 180;
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(380 - Math.cos(ang) * 70, 120 - Math.sin(ang) * 70);
    ctx.lineTo(380, 120 + flakes * 6);
    ctx.stroke();

    coreEl.textContent = `Core ${core} / 10`;
    flakesEl.textContent = `Flakes: ${flakes} / 5`;
  }

  function strike() {
    const ang = parseInt(angleInput.value, 10);
    if (ang >= 55 && ang <= 70) {
      flakes++;
      if (flakes >= 5) {
        core = (core % 10) + 1;
        flakes = 0;
      }
    }
    draw();
  }

  angleInput.addEventListener('input', draw);
  document.getElementById('fk-strike-btn').addEventListener('click', strike);
  document.getElementById('fk-reset-btn').addEventListener('click', () => { flakes = 0; draw(); });
  document.getElementById('fk-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('fk-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); strike(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  draw();
})();
