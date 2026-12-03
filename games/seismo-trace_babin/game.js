'use strict';

(() => {
  const canvas = document.getElementById('st-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudLag = document.getElementById('hud-lag');
  const hudScore = document.getElementById('hud-score');
  const banner = document.getElementById('st-banner');
  const modal = document.getElementById('st-modal');

  const STATIONS = [
    { name: 'A', x: 110, y: 120, color: '#38bdf8' },
    { name: 'B', x: 410, y: 140, color: '#4ade80' },
    { name: 'C', x: 240, y: 420, color: '#f472b6' }
  ];

  let lvlIdx = 0;
  let epicenter = { x: 260, y: 260 };
  let score = 0;
  let solved = false;
  let time = 0;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    epicenter = {
      x: 150 + ((lvlIdx * 67) % 240),
      y: 160 + ((lvlIdx * 83) % 210)
    };
    solved = false;
    banner.classList.add('hidden');
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    const lags = STATIONS.map(s => (Math.hypot(s.x - epicenter.x, s.y - epicenter.y) / 35).toFixed(1));
    hudLag.textContent = `${lags[0]} / ${lags[1]} / ${lags[2]} s`;
  }

  function draw() {
    time += 0.03;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Fault map (left 500px)
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 500; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 520); ctx.stroke(); }
    for (let y = 0; y <= 520; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(500, y); ctx.stroke(); }

    // Distance circles & stations
    STATIONS.forEach(s => {
      const dist = Math.hypot(s.x - epicenter.x, s.y - epicenter.y);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, dist, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5f5f4';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(s.name, s.x + 10, s.y + 4);
    });

    // Seismograph traces (right 380px)
    STATIONS.forEach((s, idx) => {
      const baseY = 110 + idx * 150;
      const dist = Math.hypot(s.x - epicenter.x, s.y - epicenter.y);
      const pPos = 60;
      const sPos = 60 + dist * 0.75;

      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x < 350; x += 2) {
        const px = 530 + x;
        let amp = (Math.sin(x * 0.5 + time * 4) * 2);
        if (Math.abs(x - pPos) < 18) amp += Math.sin(x * 0.9) * 14;
        if (Math.abs(x - sPos) < 28) amp += Math.sin(x * 0.7) * 34;
        if (x === 0) ctx.moveTo(px, baseY + amp); else ctx.lineTo(px, baseY + amp);
      }
      ctx.stroke();
      ctx.fillStyle = '#a8a29e';
      ctx.font = '11px monospace';
      ctx.fillText(`STATION ${s.name} (S-P = ${(dist / 35).toFixed(1)}s)`, 530, baseY - 48);
    });
  }

  canvas.addEventListener('click', e => {
    if (solved) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    if (mx > 500) return;

    const err = Math.hypot(mx - epicenter.x, my - epicenter.y);
    if (err < 28) {
      solved = true;
      score += Math.round(200 - err * 3);
      hudScore.textContent = String(score);
      banner.innerHTML = `<div>Epicenter Pinpointed!</div><div style="font-size:0.95rem;color:#f5f5f4">Error: ${err.toFixed(1)} km — Click Next</div>`;
      banner.classList.remove('hidden');
    }
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }
  loadLevel(0);
  requestAnimationFrame(loop);
})();
