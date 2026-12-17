(function () {
  'use strict';

  const canvas = document.getElementById('ct-canvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('ct-stage');
  const phaseEl = document.getElementById('ct-phase');
  const modal = document.getElementById('ct-modal');

  let stage = 1;
  let plane = 'RED';
  let player = { x: 60, y: 190, r: 10 };
  const barriers = [
    { x: 240, plane: 'CYAN' },
    { x: 420, plane: 'RED' },
    { x: 580, plane: 'CYAN' }
  ];

  function resetStage() {
    player = { x: 60, y: 190, r: 10 };
  }

  function tick() {
    for (const b of barriers) {
      if (Math.abs(player.x - b.x) < player.r + 6 && b.plane !== plane) {
        resetStage();
      }
    }

    if (player.x > canvas.width - 36) {
      stage = (stage % 10) + 1;
      resetStage();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Goal
    ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
    ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

    // Barriers
    for (const b of barriers) {
      ctx.fillStyle = b.plane === 'RED' ? '#f43f5e' : '#22d3ee';
      ctx.globalAlpha = b.plane === plane ? 0.25 : 0.9;
      ctx.fillRect(b.x - 6, 0, 12, canvas.height);
    }
    ctx.globalAlpha = 1;

    // Player
    ctx.fillStyle = plane === 'RED' ? '#f43f5e' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    stageEl.textContent = `Stage ${stage} / 10`;
    phaseEl.textContent = `Plane: ${plane}`;
    requestAnimationFrame(tick);
  }

  function togglePhase() {
    plane = plane === 'RED' ? 'CYAN' : 'RED';
  }

  document.getElementById('ct-shift-btn').addEventListener('click', togglePhase);
  document.getElementById('ct-reset-btn').addEventListener('click', resetStage);
  document.getElementById('ct-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ct-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    const step = 18;
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') player.y = Math.max(16, player.y - step);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') player.y = Math.min(canvas.height - 16, player.y + step);
    else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') player.x = Math.max(16, player.x - step);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') player.x = Math.min(canvas.width - 16, player.x + step);
    else if (e.code === 'Space' || e.key === 'Shift') { e.preventDefault(); togglePhase(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  tick();
})();
