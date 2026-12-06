(function () {
  'use strict';

  const CORES = [
    'Vostok 100m', 'Dome C 200m', 'GISP2 300m', 'EPICA 400m', 'Byrd 500m',
    'Taylor Dome', 'Law Dome', 'Siple Dome', 'Talos Dome', 'Deep Basal Ice'
  ];

  const canvas = document.getElementById('glacier-canvas');
  const ctx = canvas.getContext('2d');
  const powerSlider = document.getElementById('power-slider');
  const coreLabel = document.getElementById('core-label');
  const depthLabel = document.getElementById('depth-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let depth = 0;

  function render() {
    coreLabel.textContent = 'Core ' + (idx + 1) + ' / ' + CORES.length + ' (' + CORES[idx] + ')';
    depthLabel.textContent = 'Depth: ' + depth + ' / 100 m';

    ctx.fillStyle = '#071422';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#a5d6ff';
    ctx.fillRect(340, 40, 80, 240);

    ctx.fillStyle = '#f0883e';
    ctx.fillRect(365, 40, 30, depth * 2.2);
  }

  document.getElementById('drill-btn').addEventListener('click', function () {
    const p = parseInt(powerSlider.value, 10);
    if (p > 7) {
      feedbackMsg.textContent = 'Overheated! Bubbles melted. Keep power <= 7 kW.';
      depth = 0;
    } else {
      depth = Math.min(100, depth + p * 5);
      if (depth >= 100) {
        feedbackMsg.textContent = 'Intact core extracted! Advancing to next polar site.';
        idx = (idx + 1) % CORES.length;
        depth = 0;
      }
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
