(function () {
  'use strict';

  const EVAS = [
    { name: 'Vacuum Depressurize', target: 0 },
    { name: 'Suit Pre-breathe', target: 30 },
    { name: 'Module Dock', target: 100 },
    { name: 'Cargo Transfer', target: 50 },
    { name: 'Hull Patch', target: 0 },
    { name: 'Lab Equalize', target: 85 },
    { name: 'Solar Array', target: 0 },
    { name: 'Cupola Seal', target: 100 },
    { name: 'Thruster EVA', target: 25 },
    { name: 'Grand Station', target: 100 }
  ];

  const canvas = document.getElementById('airlock-canvas');
  const ctx = canvas.getContext('2d');
  const pressSlider = document.getElementById('press-slider');
  const evaLabel = document.getElementById('eva-label');
  const pressLabel = document.getElementById('press-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const e = EVAS[idx];
    const p = parseInt(pressSlider.value, 10);
    evaLabel.textContent = 'EVA ' + (idx + 1) + ' / ' + EVAS.length + ' (' + e.name + ', Target ' + e.target + ' kPa)';
    pressLabel.textContent = 'Chamber: ' + p + ' kPa';

    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 4;
    ctx.strokeRect(220, 70, 320, 180);

    ctx.fillStyle = 'rgba(88, 166, 255, ' + (p / 120) + ')';
    ctx.fillRect(224, 74, 312, 172);
  }

  pressSlider.addEventListener('input', render);

  document.getElementById('cycle-btn').addEventListener('click', function () {
    const e = EVAS[idx];
    const p = parseInt(pressSlider.value, 10);
    if (Math.abs(p - e.target) <= 5) {
      feedbackMsg.textContent = 'Airlock cycled safely! Advancing to next EVA.';
      idx = (idx + 1) % EVAS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Match target pressure ' + e.target + ' kPa (+/- 5 kPa).';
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
