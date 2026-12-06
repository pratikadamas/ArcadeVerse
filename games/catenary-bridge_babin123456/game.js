(function () {
  'use strict';

  const GORGES = [
    { name: 'Pine Gorge', target: 50 }, { name: 'Red Canyon', target: 60 },
    { name: 'Granite Chasm', target: 70 }, { name: 'Silver Creek', target: 45 },
    { name: 'Cedar Ravine', target: 75 }, { name: 'Basalt Rift', target: 85 },
    { name: 'Timber Gap', target: 55 }, { name: 'Windy Pass', target: 90 },
    { name: 'Iron Gulch', target: 80 }, { name: 'Eagle Span', target: 95 },
    { name: 'Deep Abyss', target: 105 }, { name: 'Grand Suspension', target: 110 }
  ];

  const canvas = document.getElementById('bridge-canvas');
  const ctx = canvas.getContext('2d');
  const tenSlider = document.getElementById('ten-slider');
  const gorgeLabel = document.getElementById('gorge-label');
  const tensionLabel = document.getElementById('tension-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const g = GORGES[idx];
    const ten = parseInt(tenSlider.value, 10);
    gorgeLabel.textContent = 'Gorge ' + (idx + 1) + ' / ' + GORGES.length + ' (' + g.name + ', Target ' + g.target + ' kN)';
    tensionLabel.textContent = 'Anchor Tension: ' + ten + ' kN';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sag = Math.max(10, 120 - ten * 0.8);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, 120);
    ctx.quadraticCurveTo(380, 120 + sag, 680, 120);
    ctx.stroke();

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(80, 220);
    ctx.lineTo(680, 220);
    ctx.stroke();
  }

  tenSlider.addEventListener('input', render);

  document.getElementById('cross-btn').addEventListener('click', function () {
    const g = GORGES[idx];
    const ten = parseInt(tenSlider.value, 10);
    if (Math.abs(ten - g.target) <= 10) {
      feedbackMsg.textContent = 'Pack-mule crossed safely! Advancing to next gorge.';
      idx = (idx + 1) % GORGES.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust Cable Tension near ' + g.target + ' kN.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();
