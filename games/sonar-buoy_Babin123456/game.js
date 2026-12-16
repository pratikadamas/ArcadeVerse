(function () {
  'use strict';

  const canvas = document.getElementById('sb-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('sb-level');
  const buoysEl = document.getElementById('sb-buoys');
  const modal = document.getElementById('sb-modal');

  const SECTORS = [
    { name: 'Continental Shelf', axisY: 190, tx: 560, ty: 200 },
    { name: 'Polar Halocline', axisY: 130, tx: 610, ty: 145 },
    { name: 'Trench Relay', axisY: 260, tx: 520, ty: 250 },
    { name: 'Submarine Canyon', axisY: 210, tx: 640, ty: 220 },
    { name: 'Abyssal Plain', axisY: 240, tx: 490, ty: 235 },
    { name: 'Seamount Ridge', axisY: 170, tx: 600, ty: 165 },
    { name: 'Thermal Front', axisY: 200, tx: 540, ty: 195 },
    { name: 'Equatorial Duct', axisY: 220, tx: 650, ty: 225 },
    { name: 'Bering Basin', axisY: 150, tx: 580, ty: 155 },
    { name: 'Mariana Deep', axisY: 280, tx: 620, ty: 275 }
  ];

  let sectorIdx = 0;
  let buoys = [];
  let revealed = false;

  function draw() {
    const sec = SECTORS[sectorIdx];
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // SOFAR axis
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(0, sec.axisY);
    ctx.lineTo(canvas.width, sec.axisY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Buoys and refracted rays
    for (const b of buoys) {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.quadraticCurveTo((b.x + sec.tx) * 0.5, sec.axisY, sec.tx, sec.ty);
      ctx.stroke();
    }

    if (revealed) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(sec.tx, sec.ty, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    levelEl.textContent = `Sector ${sectorIdx + 1} / ${SECTORS.length} (${sec.name})`;
    buoysEl.textContent = `Buoys: ${buoys.length} / 3`;
  }

  canvas.addEventListener('click', (e) => {
    if (buoys.length >= 3) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    buoys.push({ x, y });
    draw();
  });

  document.getElementById('sb-ping-btn').addEventListener('click', () => {
    if (buoys.length === 0) return;
    revealed = true;
    draw();
    setTimeout(() => {
      sectorIdx = (sectorIdx + 1) % SECTORS.length;
      buoys = [];
      revealed = false;
      draw();
    }, 900);
  });

  document.getElementById('sb-reset-btn').addEventListener('click', () => {
    buoys = [];
    revealed = false;
    draw();
  });

  document.getElementById('sb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      document.getElementById('sb-ping-btn').click();
    } else if (e.key === 'Escape') {
      modal.hidden = true;
    }
  });

  draw();
})();
