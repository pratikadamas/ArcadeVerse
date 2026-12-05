(function () {
  'use strict';

  const HAULS = [
    { name: 'Coal Barge', boatTons: 18 },
    { name: 'Timber Scow', boatTons: 22 },
    { name: 'Grain Packet', boatTons: 26 },
    { name: 'Iron Ore Boat', boatTons: 32 },
    { name: 'Limestone Flat', boatTons: 36 },
    { name: 'Slate Barge', boatTons: 28 },
    { name: 'Brick Lighter', boatTons: 34 },
    { name: 'Salt Boat', boatTons: 40 },
    { name: 'Copper Scow', boatTons: 44 },
    { name: 'Granite Flat', boatTons: 48 },
    { name: 'Steam Tug', boatTons: 52 },
    { name: 'Grand Packet', boatTons: 56 }
  ];

  const canvas = document.getElementById('incline-canvas');
  const ctx = canvas.getContext('2d');
  const ballastSlider = document.getElementById('ballast-slider');
  const shiftLabel = document.getElementById('shift-label');
  const ballastLabel = document.getElementById('ballast-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const h = HAULS[idx];
    const bal = parseInt(ballastSlider.value, 10);
    shiftLabel.textContent = 'Haul ' + (idx + 1) + ' / ' + HAULS.length + ' (' + h.name + ', ' + h.boatTons + ' t)';
    ballastLabel.textContent = 'Ballast: ' + bal + ' t';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, 280);
    ctx.lineTo(680, 80);
    ctx.stroke();

    ctx.fillStyle = '#d29922';
    ctx.fillRect(180, 215, 70, 26);
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(520, 105, 60, 26);
  }

  ballastSlider.addEventListener('input', render);

  document.getElementById('haul-btn').addEventListener('click', function () {
    const h = HAULS[idx];
    const bal = parseInt(ballastSlider.value, 10);
    if (bal >= h.boatTons + 2 && bal <= h.boatTons + 12) {
      feedbackMsg.textContent = 'Smooth cradle ascent! Advancing to next haul.';
      idx = (idx + 1) % HAULS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Set ballast between ' + (h.boatTons + 2) + ' t and ' + (h.boatTons + 12) + ' t.';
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
