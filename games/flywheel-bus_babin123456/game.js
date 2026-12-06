(function () {
  'use strict';

  const ROUTES = [
    { name: 'Market Flat', minRpm: 2500 },
    { name: 'Station Grade', minRpm: 3000 },
    { name: 'Clocktower Hill', minRpm: 3500 },
    { name: 'Viaduct Climb', minRpm: 4000 },
    { name: 'Cathedral Rise', minRpm: 4500 },
    { name: 'Quarry Road', minRpm: 5000 },
    { name: 'Highland Ave', minRpm: 5500 },
    { name: 'Alpine Switchback', minRpm: 6000 },
    { name: 'Summit Loop', minRpm: 6500 },
    { name: 'Grand Terminus', minRpm: 7000 }
  ];

  const canvas = document.getElementById('bus-canvas');
  const ctx = canvas.getContext('2d');
  const routeLabel = document.getElementById('route-label');
  const rpmLabel = document.getElementById('rpm-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let rpm = 2000;

  function render() {
    const r = ROUTES[idx];
    routeLabel.textContent = 'Route ' + (idx + 1) + ' / ' + ROUTES.length + ' (' + r.name + ', Need ' + r.minRpm + ' RPM)';
    rpmLabel.textContent = 'Flywheel: ' + rpm + ' RPM';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#303b4e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(60, 260);
    ctx.lineTo(700, 120);
    ctx.stroke();

    ctx.fillStyle = '#d4af37';
    ctx.fillRect(140, 210, 80, 34);
  }

  document.getElementById('charge-btn').addEventListener('click', function () {
    rpm = Math.min(8000, rpm + 1000);
    render();
  });

  document.getElementById('drive-btn').addEventListener('click', function () {
    const r = ROUTES[idx];
    if (rpm >= r.minRpm) {
      rpm = Math.max(1500, rpm - r.minRpm * 0.6);
      feedbackMsg.textContent = 'Hill climbed! Advancing to next route.';
      idx = (idx + 1) % ROUTES.length;
    } else {
      feedbackMsg.textContent = 'Insufficient kinetic energy! Spin up to >= ' + r.minRpm + ' RPM.';
    }
    render();
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();
