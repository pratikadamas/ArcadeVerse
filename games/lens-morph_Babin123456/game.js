(function () {
  'use strict';

  const canvas = document.getElementById('lm-canvas');
  const ctx = canvas.getContext('2d');
  const curveInput = document.getElementById('lm-curve');
  const chamberEl = document.getElementById('lm-chamber');
  const modal = document.getElementById('lm-modal');

  let chamber = 1;
  let targetY = 120;

  function draw() {
    const curve = parseFloat(curveInput.value);
    const outY = 190 + curve * 140;
    const hit = Math.abs(outY - targetY) < 18;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Liquid lens droplet
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(380, 190, 24 + Math.abs(curve) * 18, 65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Laser beam
    ctx.strokeStyle = hit ? '#34d399' : '#f43f5e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, 190);
    ctx.lineTo(380, 190);
    ctx.lineTo(700, outY);
    ctx.stroke();

    // Crystal receiver
    ctx.fillStyle = hit ? '#34d399' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(700, targetY, 12, 0, Math.PI * 2);
    ctx.fill();

    chamberEl.textContent = `Chamber ${chamber} / 10`;
    return hit;
  }

  curveInput.addEventListener('input', draw);
  document.getElementById('lm-fire-btn').addEventListener('click', () => {
    if (draw()) {
      chamber = (chamber % 10) + 1;
      targetY = 80 + ((chamber * 47) % 220);
      draw();
    }
  });
  document.getElementById('lm-reset-btn').addEventListener('click', () => { curveInput.value = '0.2'; draw(); });
  document.getElementById('lm-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('lm-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('lm-fire-btn').click(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  draw();
})();
