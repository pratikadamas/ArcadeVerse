(function () {
  'use strict';

  const MAPS = [
    { name: 'Steep Gully', minDams: 2 },
    { name: 'Red Ravine', minDams: 3 },
    { name: 'Monsoon Gorge', minDams: 3 },
    { name: 'Terrace Creek', minDams: 4 },
    { name: 'Silt Basin', minDams: 2 },
    { name: 'Loess Slope', minDams: 4 },
    { name: 'Granite Chute', minDams: 5 },
    { name: 'Cloudburst Run', minDams: 5 },
    { name: 'Alluvial Fan', minDams: 3 },
    { name: 'Highland Wadi', minDams: 4 },
    { name: 'Canyon Arroyo', minDams: 5 },
    { name: 'Grand Watershed', minDams: 6 }
  ];

  const canvas = document.getElementById('weir-canvas');
  const ctx = canvas.getContext('2d');
  const damSlider = document.getElementById('dam-slider');
  const mapLabel = document.getElementById('map-label');
  const flowLabel = document.getElementById('flow-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const m = MAPS[idx];
    const dams = parseInt(damSlider.value, 10);
    const peakFlow = Math.max(15, 100 - dams * 15);
    mapLabel.textContent = 'Valley ' + (idx + 1) + ' / ' + MAPS.length + ' (' + m.name + ')';
    flowLabel.textContent = 'Peak Flow: ' + peakFlow + '%';

    ctx.fillStyle = '#08100b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Slope
    ctx.strokeStyle = '#3fb950';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 80);
    ctx.lineTo(720, 290);
    ctx.stroke();

    // Gabion dams
    ctx.fillStyle = '#a89984';
    for (let i = 0; i < dams; i++) {
      const t = (i + 1) / (dams + 1);
      const x = 40 + t * 680;
      const y = 80 + t * 210;
      ctx.fillRect(x - 8, y - 22, 16, 22);
    }
  }

  damSlider.addEventListener('input', render);

  document.getElementById('monsoon-btn').addEventListener('click', function () {
    const m = MAPS[idx];
    const dams = parseInt(damSlider.value, 10);
    if (dams >= m.minDams) {
      feedbackMsg.textContent = 'Silt trapped and peak flow tamed! Advancing to next valley.';
      idx = (idx + 1) % MAPS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Flash flood scoured the gully! Place at least ' + m.minDams + ' gabion dams.';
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
