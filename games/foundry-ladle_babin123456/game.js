(function () {
  'use strict';

  const SHIFTS = [
    'Gear Blank', 'Anvil Base', 'Bell Yoke', 'Flywheel', 'Valve Body',
    'Piston Crown', 'Brake Drum', 'Turbine Housing', 'Anchor Fluke', 'Grand Ingot'
  ];

  const canvas = document.getElementById('ladle-canvas');
  const ctx = canvas.getContext('2d');
  const tiltSlider = document.getElementById('tilt-slider');
  const shiftLabel = document.getElementById('shift-label');
  const tempLabel = document.getElementById('temp-label');
  const fillLabel = document.getElementById('fill-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let temp = 1380;
  let skimmed = false;
  let fill = 0;

  function render() {
    shiftLabel.textContent = 'Shift ' + (idx + 1) + ' / ' + SHIFTS.length + ' (' + SHIFTS[idx] + ')';
    tempLabel.textContent = 'Temp: ' + Math.round(temp) + ' C';
    fillLabel.textContent = 'Mold Fill: ' + fill + '%';

    ctx.fillStyle = '#0f0806';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ladle
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(140, 80, 120, 90);
    ctx.fillStyle = '#f0883e';
    ctx.fillRect(146, 100, 108, 64);
    if (!skimmed) {
      ctx.fillStyle = '#555';
      ctx.fillRect(146, 94, 108, 10);
    }

    // Sand mold
    ctx.strokeStyle = '#a89984';
    ctx.lineWidth = 4;
    ctx.strokeRect(460, 190, 180, 100);
    ctx.fillStyle = '#f0883e';
    ctx.fillRect(464, 286 - fill * 0.9, 172, fill * 0.9);
  }

  document.getElementById('skim-btn').addEventListener('click', function () {
    skimmed = true;
    feedbackMsg.textContent = 'Slag skimmed cleanly!';
    render();
  });

  document.getElementById('pour-btn').addEventListener('click', function () {
    if (!skimmed) {
      feedbackMsg.textContent = 'Skim slag before pouring!';
      return;
    }
    const tilt = parseInt(tiltSlider.value, 10);
    if (tilt >= 25 && tilt <= 75 && temp >= 1280) {
      fill = 100;
      feedbackMsg.textContent = 'Clean casting! Advancing to next shift.';
      idx = (idx + 1) % SHIFTS.length;
      skimmed = false;
      fill = 0;
      temp = 1380;
    } else {
      feedbackMsg.textContent = 'Keep Ladle Tilt between 25 and 75 to avoid splash.';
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
