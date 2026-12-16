(function () {
  'use strict';

  const canvas = document.getElementById('ou-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('ou-level');
  const stepEl = document.getElementById('ou-step');
  const modal = document.getElementById('ou-modal');

  let level = 1;
  let folds = 0;
  const maxFolds = 3;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Target span
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(260, 120, 240, 160);
    ctx.setLineDash([]);

    // Folded paper polygon
    const shrink = folds * 28;
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(220 + shrink, 100 + shrink * 0.4);
    ctx.lineTo(540 - shrink, 100 + shrink * 0.4);
    ctx.lineTo(540 - shrink * 0.5, 300 - shrink * 0.4);
    ctx.lineTo(220 + shrink * 0.5, 300 - shrink * 0.4);
    ctx.closePath();
    ctx.fill();

    // Crease line
    if (folds < maxFolds) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(380, 90);
      ctx.lineTo(380, 310);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    levelEl.textContent = `Fold ${level} / 10`;
    stepEl.textContent = `Creases: ${folds} / ${maxFolds}`;
  }

  canvas.addEventListener('click', () => {
    if (folds < maxFolds) {
      folds++;
      draw();
    }
  });

  document.getElementById('ou-glide-btn').addEventListener('click', () => {
    if (folds >= maxFolds) {
      level = (level % 10) + 1;
      folds = 0;
      draw();
    }
  });

  document.getElementById('ou-reset-btn').addEventListener('click', () => { folds = 0; draw(); });
  document.getElementById('ou-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ou-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('ou-glide-btn').click(); }
    else if (e.key === 'Escape') { modal.hidden = true; }
  });

  draw();
})();
