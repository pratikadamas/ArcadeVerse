(function () {
  'use strict';

  const STAGES = [
    'Lower Terrace', 'Olive Grove', 'Fig Orchard', 'Vineyard', 'Cedar Slope',
    'Stone Aqueduct', 'Hilltop Cistern', 'Spring Basin', 'Ridge Garden', 'Summit Reservoir'
  ];

  const canvas = document.getElementById('screw-canvas');
  const ctx = canvas.getContext('2d');
  const pitchSlider = document.getElementById('pitch-slider');
  const stageLabel = document.getElementById('stage-label');
  const basinLabel = document.getElementById('basin-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let basin = 0;

  function render() {
    const pitch = parseInt(pitchSlider.value, 10);
    stageLabel.textContent = 'Terrace ' + (idx + 1) + ' / ' + STAGES.length + ' (' + STAGES[idx] + ')';
    basinLabel.textContent = 'Basin: ' + basin + ' / 100 L';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Helical screw shaft
    const rad = (pitch * Math.PI) / 180;
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(160, 260);
    ctx.lineTo(160 + Math.cos(rad) * 260, 260 - Math.sin(rad) * 260);
    ctx.stroke();

    // Terrace basin
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(480, 120, 180, 140);
    ctx.fillStyle = 'rgba(88, 166, 255, 0.55)';
    ctx.fillRect(483, 257 - basin * 1.3, 174, basin * 1.3);
  }

  pitchSlider.addEventListener('input', render);

  document.getElementById('crank-btn').addEventListener('click', function () {
    const pitch = parseInt(pitchSlider.value, 10);
    const lift = pitch >= 20 && pitch <= 40 ? 25 : 10;
    basin = Math.min(100, basin + lift);
    if (basin >= 100) {
      feedbackMsg.textContent = 'Terrace irrigated! Advancing to next stage.';
      idx = (idx + 1) % STAGES.length;
      basin = 0;
    } else {
      feedbackMsg.textContent = 'Lifted +' + lift + ' L.';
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
