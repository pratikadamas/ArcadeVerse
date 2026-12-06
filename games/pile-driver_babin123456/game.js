(function () {
  'use strict';

  const PIERS = [
    { name: 'Clay Bank', target: 10, maxStroke: 4.0 },
    { name: 'Silty Loam', target: 12, maxStroke: 3.5 },
    { name: 'Sand Bar', target: 14, maxStroke: 4.5 },
    { name: 'Gravel Bed', target: 16, maxStroke: 4.0 },
    { name: 'Peat Marsh', target: 11, maxStroke: 3.0 },
    { name: 'Shale Shelf', target: 15, maxStroke: 4.5 },
    { name: 'River Pier', target: 18, maxStroke: 4.0 },
    { name: 'Canal Abutment', target: 13, maxStroke: 3.5 },
    { name: 'Tidal Caisson', target: 17, maxStroke: 4.0 },
    { name: 'Viaduct Base', target: 20, maxStroke: 4.5 },
    { name: 'Basalt Sill', target: 19, maxStroke: 5.0 },
    { name: 'Grand Bedrock', target: 22, maxStroke: 4.5 }
  ];

  const canvas = document.getElementById('pile-canvas');
  const ctx = canvas.getContext('2d');
  const strokeSlider = document.getElementById('stroke-slider');
  const pierLabel = document.getElementById('pier-label');
  const depthLabel = document.getElementById('depth-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let depth = 0;

  function render() {
    const p = PIERS[idx];
    pierLabel.textContent = 'Pier ' + (idx + 1) + ' / ' + PIERS.length + ' (' + p.name + ', Max Stroke ' + p.maxStroke + 'm)';
    depthLabel.textContent = 'Pile Depth: ' + depth.toFixed(1) + ' / ' + p.target.toFixed(1) + ' m';

    ctx.fillStyle = '#0d0a08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Strata layers
    ctx.fillStyle = '#3a2e24';
    ctx.fillRect(0, 160, canvas.width, 60);
    ctx.fillStyle = '#524334';
    ctx.fillRect(0, 220, canvas.width, 60);
    ctx.fillStyle = '#6e6259';
    ctx.fillRect(0, 280, canvas.width, 60);

    // Pile
    const pileY = 70 + (depth / p.target) * 140;
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(365, pileY, 30, 140);
  }

  document.getElementById('blow-btn').addEventListener('click', function () {
    const p = PIERS[idx];
    const stroke = parseFloat(strokeSlider.value);
    if (stroke > p.maxStroke) {
      feedbackMsg.textContent = 'Pile buckled! Keep stroke <= ' + p.maxStroke + ' m.';
      depth = 0;
    } else {
      depth = Math.min(p.target, depth + stroke * 1.1);
      if (depth >= p.target) {
        feedbackMsg.textContent = 'Bedrock refusal reached! Advancing to next pier.';
        idx = (idx + 1) % PIERS.length;
        depth = 0;
      } else {
        feedbackMsg.textContent = 'Good blow! Driven to ' + depth.toFixed(1) + ' m.';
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
