(function () {
  'use strict';

  const LEGS = [
    { name: 'Bay Reach', wind: 18 },
    { name: 'Headland Gust', wind: 24 },
    { name: 'Channel Beat', wind: 28 },
    { name: 'Squall Line', wind: 34 },
    { name: 'Gale Reach', wind: 38 },
    { name: 'Cape Horn', wind: 44 },
    { name: 'Cross Sea', wind: 32 },
    { name: 'Trade Squall', wind: 36 },
    { name: 'Storm Front', wind: 46 },
    { name: 'Final Landfall', wind: 40 }
  ];

  const canvas = document.getElementById('halyard-canvas');
  const ctx = canvas.getContext('2d');
  const sailSlider = document.getElementById('sail-slider');
  const legLabel = document.getElementById('leg-label');
  const heelLabel = document.getElementById('heel-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function getHeel() {
    const l = LEGS[idx];
    const sail = parseFloat(sailSlider.value) / 100;
    return l.wind * sail * 0.85;
  }

  function render() {
    const l = LEGS[idx];
    const heel = getHeel();
    legLabel.textContent = 'Leg ' + (idx + 1) + ' / ' + LEGS.length + ' (' + l.name + ', ' + l.wind + ' kn)';
    heelLabel.textContent = 'Heel: ' + heel.toFixed(1) + ' deg';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width * 0.5, 250);
    ctx.rotate((heel * Math.PI) / 180);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -160);
    ctx.stroke();

    const sailH = 140 * (parseFloat(sailSlider.value) / 100);
    ctx.fillStyle = '#e6edf3';
    ctx.beginPath();
    ctx.moveTo(0, -150);
    ctx.lineTo(90, -150 + sailH);
    ctx.lineTo(0, -150 + sailH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  sailSlider.addEventListener('input', render);

  document.getElementById('sail-btn').addEventListener('click', function () {
    if (getHeel() <= 25) {
      feedbackMsg.textContent = 'Squall leg cleared! Advancing to next leg.';
      idx = (idx + 1) % LEGS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Heel angle > 25 deg! Reef sail area further.';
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
