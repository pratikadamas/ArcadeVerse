(function () {
  'use strict';

  const DAMS = [
    { name: 'Mill Weir', targetVent: 25 },
    { name: 'Granite Dam', targetVent: 35 },
    { name: 'Valley Crest', targetVent: 20 },
    { name: 'Highland Basin', targetVent: 45 },
    { name: 'Canyon Arch', targetVent: 30 },
    { name: 'Timber Reservoir', targetVent: 50 },
    { name: 'Silt Pond', targetVent: 15 },
    { name: 'Spring Floodway', targetVent: 40 },
    { name: 'Gorge Spillway', targetVent: 55 },
    { name: 'Basalt Wall', targetVent: 60 },
    { name: 'Deep Storage', targetVent: 35 },
    { name: 'Grand Hydro', targetVent: 65 }
  ];

  const canvas = document.getElementById('siphon-canvas');
  const ctx = canvas.getContext('2d');
  const ventSlider = document.getElementById('vent-slider');
  const damLabel = document.getElementById('dam-label');
  const cavLabel = document.getElementById('cav-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const d = DAMS[idx];
    const vent = parseInt(ventSlider.value, 10);
    damLabel.textContent = 'Dam ' + (idx + 1) + ' / ' + DAMS.length + ' (' + d.name + ', Target ' + d.targetVent + '%)';
    cavLabel.textContent = vent < d.targetVent - 10 ? 'Cavitation: High' : 'Cavitation: Safe';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Reservoir & hood profile
    ctx.fillStyle = 'rgba(88, 166, 255, 0.5)';
    ctx.fillRect(40, 140, 260, 150);

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(280, 290);
    ctx.lineTo(280, 120);
    ctx.quadraticCurveTo(360, 70, 440, 150);
    ctx.lineTo(560, 290);
    ctx.stroke();
  }

  ventSlider.addEventListener('input', render);

  document.getElementById('prime-btn').addEventListener('click', function () {
    const d = DAMS[idx];
    const vent = parseInt(ventSlider.value, 10);
    if (Math.abs(vent - d.targetVent) <= 10) {
      feedbackMsg.textContent = 'Siphon primed smoothly! Advancing to next dam.';
      idx = (idx + 1) % DAMS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust Air-Vent Opening near ' + d.targetVent + '% to avoid cavitation.';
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
