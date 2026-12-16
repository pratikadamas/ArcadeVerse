(function () {
  'use strict';

  const canvas = document.getElementById('ts-canvas');
  const ctx = canvas.getContext('2d');
  const legEl = document.getElementById('ts-leg');
  const altEl = document.getElementById('ts-alt');
  const varioEl = document.getElementById('ts-vario');
  const modal = document.getElementById('ts-modal');

  let leg = 1;
  let glider = { x: 80, y: 180, vx: 1.8, alt: 1200 };
  let circling = false;
  const thermals = [
    { x: 260, r: 45, lift: 3.2 },
    { x: 510, r: 45, lift: 3.6 }
  ];

  function resetLeg() {
    glider = { x: 80, y: 180, vx: 1.8, alt: 1200 };
  }

  function tick() {
    let vario = -0.9;
    for (const t of thermals) {
      if (Math.abs(glider.x - t.x) < t.r) {
        vario = t.lift;
        break;
      }
    }

    if (!circling) glider.x += glider.vx;
    glider.alt = Math.max(0, Math.min(2400, glider.alt + vario));
    glider.y = 290 - (glider.alt / 2400) * 240;

    if (glider.x >= canvas.width - 30) {
      leg = (leg % 10) + 1;
      resetLeg();
    } else if (glider.alt <= 0) {
      resetLeg();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const t of thermals) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.fillRect(t.x - t.r, 40, t.r * 2, 260);
    }

    // Glider
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(glider.x + 14, glider.y);
    ctx.lineTo(glider.x - 12, glider.y - 6);
    ctx.lineTo(glider.x - 12, glider.y + 6);
    ctx.closePath();
    ctx.fill();

    legEl.textContent = `Leg ${leg} / 10`;
    altEl.textContent = `Alt: ${Math.round(glider.alt)} m`;
    varioEl.textContent = `Vario: ${vario >= 0 ? '+' : ''}${vario.toFixed(1)} m/s`;
    requestAnimationFrame(tick);
  }

  document.getElementById('ts-left-btn').addEventListener('click', () => { glider.x = Math.max(20, glider.x - 24); });
  document.getElementById('ts-right-btn').addEventListener('click', () => { glider.x = Math.min(canvas.width - 20, glider.x + 24); });
  document.getElementById('ts-circle-btn').addEventListener('click', () => { circling = !circling; });
  document.getElementById('ts-reset-btn').addEventListener('click', resetLeg);
  document.getElementById('ts-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ts-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') glider.x = Math.max(20, glider.x - 20);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') glider.x = Math.min(canvas.width - 20, glider.x + 20);
    else if (e.code === 'Space') { e.preventDefault(); circling = !circling; }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  tick();
})();
