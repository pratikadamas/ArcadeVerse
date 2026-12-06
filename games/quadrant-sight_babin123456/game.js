(function () {
  'use strict';

  const RANGES = [
    { name: 'Meadow', targetX: 420, wind: 0 },
    { name: 'Ridge', targetX: 480, wind: -2 },
    { name: 'Valley', targetX: 540, wind: 3 },
    { name: 'Gorge', targetX: 380, wind: -4 },
    { name: 'Plateau', targetX: 600, wind: 2 },
    { name: 'Canyon', targetX: 510, wind: -5 },
    { name: 'Bastion', targetX: 640, wind: 4 },
    { name: 'Outpost', targetX: 450, wind: -3 },
    { name: 'Escarpment', targetX: 580, wind: -6 },
    { name: 'Redoubt', targetX: 660, wind: 5 },
    { name: 'Citadel', targetX: 520, wind: -7 },
    { name: 'Grand Range', targetX: 680, wind: -4 }
  ];

  const canvas = document.getElementById('quad-canvas');
  const ctx = canvas.getContext('2d');
  const elevSlider = document.getElementById('elev-slider');
  const chargeSlider = document.getElementById('charge-slider');
  const rangeLabel = document.getElementById('range-label');
  const windLabel = document.getElementById('wind-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let lastImpactX = null;

  function simulateShot() {
    const r = RANGES[idx];
    const rad = (parseFloat(elevSlider.value) * Math.PI) / 180;
    const v0 = parseFloat(chargeSlider.value) * 0.14;
    let x = 60, y = 290;
    let vx = Math.cos(rad) * v0;
    let vy = -Math.sin(rad) * v0;
    const pts = [{ x: x, y: y }];

    for (let step = 0; step < 300; step++) {
      vx += r.wind * 0.004;
      vy += 0.12;
      x += vx;
      y += vy;
      pts.push({ x: x, y: y });
      if (y >= 290) break;
    }
    return { x: x, pts: pts };
  }

  function render(pts) {
    const r = RANGES[idx];
    rangeLabel.textContent = 'Range ' + (idx + 1) + ' / ' + RANGES.length + ' (' + r.name + ')';
    windLabel.textContent = 'Wind: ' + (r.wind >= 0 ? '+' : '') + r.wind.toFixed(1) + ' m/s';

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#2d3b4e';
    ctx.fillRect(0, 290, canvas.width, 50);

    // Target
    ctx.fillStyle = '#f85149';
    ctx.fillRect(r.targetX - 12, 276, 24, 14);

    if (pts) {
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }
  }

  document.getElementById('fire-btn').addEventListener('click', function () {
    const r = RANGES[idx];
    const res = simulateShot();
    lastImpactX = res.x;
    render(res.pts);
    if (Math.abs(lastImpactX - r.targetX) <= 28) {
      feedbackMsg.textContent = 'Direct hit! Advancing to next range.';
      idx = (idx + 1) % RANGES.length;
    } else {
      feedbackMsg.textContent = 'Landed at x=' + Math.round(lastImpactX) + ' (target ' + r.targetX + '). Adjust and re-fire.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render(null);
})();
