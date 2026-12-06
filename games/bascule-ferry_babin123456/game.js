(function () {
  'use strict';

  const SCHEDULES = [
    { name: 'Slack Tide', target: 40 },
    { name: 'Morning Ebb', target: 55 },
    { name: 'Flood Surge', target: 70 },
    { name: 'Spring Current', target: 80 },
    { name: 'Neap Drift', target: 35 },
    { name: 'Mid-Day Rush', target: 65 },
    { name: 'Evening Tide', target: 50 },
    { name: 'Gale Crossing', target: 85 },
    { name: 'Storm Ebb', target: 90 },
    { name: 'Grand Ferry', target: 75 }
  ];

  const canvas = document.getElementById('bascule-canvas');
  const ctx = canvas.getContext('2d');
  const tensionSlider = document.getElementById('tension-slider');
  const schedLabel = document.getElementById('sched-label');
  const tensionLabel = document.getElementById('tension-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const s = SCHEDULES[idx];
    const ten = parseFloat(tensionSlider.value);
    schedLabel.textContent = 'Schedule ' + (idx + 1) + ' / ' + SCHEDULES.length + ' (' + s.name + ', Target ' + s.target + '%)';
    tensionLabel.textContent = 'Chain Tension: ' + ten + '%';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Catenary guide chain
    const sag = (100 - ten) * 0.8;
    ctx.strokeStyle = '#d29922';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 180);
    ctx.quadraticCurveTo(380, 180 + sag, 700, 180);
    ctx.stroke();

    // Ferry
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(350, 165 + sag * 0.5, 60, 22);
  }

  tensionSlider.addEventListener('input', render);

  document.getElementById('cross-btn').addEventListener('click', function () {
    const s = SCHEDULES[idx];
    const ten = parseFloat(tensionSlider.value);
    if (Math.abs(ten - s.target) <= 8) {
      feedbackMsg.textContent = 'Ferry docked cleanly! Advancing to next schedule.';
      idx = (idx + 1) % SCHEDULES.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust chain tension near ' + s.target + '%.';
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
