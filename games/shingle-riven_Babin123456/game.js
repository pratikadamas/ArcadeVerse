(function () {
  'use strict';

  const canvas = document.getElementById('sr-canvas');
  const ctx = canvas.getContext('2d');
  const flexInput = document.getElementById('sr-flex');
  const levelEl = document.getElementById('sr-level');
  const scoreEl = document.getElementById('sr-score');
  const modal = document.getElementById('sr-modal');

  let billet = 1;
  let shakes = 0;
  let crack = [{ x: 380, y: 40 }];
  let knot = { x: 395, y: 200, r: 24 };

  function resetBillet() {
    crack = [{ x: 380, y: 40 }];
    knot = { x: 340 + ((billet * 37) % 80), y: 150 + ((billet * 29) % 120), r: 22 };
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Cedar billet
    ctx.fillStyle = '#78350f';
    ctx.fillRect(260, 40, 240, 320);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.strokeRect(260, 40, 240, 320);

    // Knot
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(knot.x, knot.y, knot.r, 0, Math.PI * 2);
    ctx.fill();

    // Split crack
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    crack.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    levelEl.textContent = `Billet ${billet} / 10`;
    scoreEl.textContent = `Shakes: ${shakes}`;
  }

  function strike() {
    const last = crack[crack.length - 1];
    if (last.y >= 360) {
      shakes++;
      billet = (billet % 10) + 1;
      resetBillet();
      return;
    }
    const flex = parseFloat(flexInput.value);
    const drift = flex * 22 + (Math.random() - 0.5) * 6;
    const nx = Math.max(270, Math.min(490, last.x + drift));
    const ny = Math.min(360, last.y + 32);
    crack.push({ x: nx, y: ny });
    draw();
  }

  document.getElementById('sr-strike-btn').addEventListener('click', strike);
  document.getElementById('sr-reset-btn').addEventListener('click', resetBillet);
  document.getElementById('sr-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sr-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); strike(); }
    else if (e.key === 'ArrowLeft') { flexInput.value = Math.max(-1, parseFloat(flexInput.value) - 0.2).toFixed(1); }
    else if (e.key === 'ArrowRight') { flexInput.value = Math.min(1, parseFloat(flexInput.value) + 0.2).toFixed(1); }
    else if (e.key === 'Escape') { modal.hidden = true; }
  });

  resetBillet();
})();
