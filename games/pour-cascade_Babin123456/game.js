(function () {
  'use strict';

  const canvas = document.getElementById('pc-canvas');
  const ctx = canvas.getContext('2d');
  const seqEl = document.getElementById('pc-seq');
  const fillEl = document.getElementById('pc-fill');
  const modal = document.getElementById('pc-modal');

  let seq = 1;
  let fill = 0;
  let pouring = false;
  let spoutX = 380;
  let t = 0;

  function tick() {
    t += 0.04;
    spoutX = 380 + Math.sin(t) * 140;
    const aligned = Math.abs(spoutX - 380) < 55;

    if (pouring && aligned) {
      fill = Math.min(100, fill + 1.1);
    }
    if (fill >= 100) {
      seq = (seq % 10) + 1;
      fill = 0;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Spout
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(spoutX - 12, 30, 24, 30);

    // Viscous stream
    if (pouring) {
      ctx.fillStyle = aligned ? '#38bdf8' : '#f43f5e';
      ctx.fillRect(spoutX - 4, 60, 8, 220);
    }

    // Target vessel
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.strokeRect(320, 200, 120, 140);
    ctx.fillStyle = '#38bdf8';
    const h = (fill / 100) * 136;
    ctx.fillRect(322, 338 - h, 116, h);

    seqEl.textContent = `Sequence ${seq} / 10`;
    fillEl.textContent = `Fill: ${Math.round(fill)}%`;
    requestAnimationFrame(tick);
  }

  const pBtn = document.getElementById('pc-pour-btn');
  pBtn.addEventListener('pointerdown', () => { pouring = true; });
  pBtn.addEventListener('pointerup', () => { pouring = false; });
  document.getElementById('pc-reset-btn').addEventListener('click', () => { fill = 0; });
  document.getElementById('pc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('pc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pouring = true; }
    else if (e.key === 'Escape') modal.hidden = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') pouring = false;
  });

  tick();
})();
