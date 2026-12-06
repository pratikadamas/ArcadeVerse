(function () {
  'use strict';

  const BENCHES = [
    { name: 'Bench 1', f: 110, sensorX: 540 },
    { name: 'Bench 2', f: 120, sensorX: 580 },
    { name: 'Bench 3', f: 100, sensorX: 500 },
    { name: 'Bench 4', f: 130, sensorX: 620 },
    { name: 'Bench 5', f: 115, sensorX: 560 },
    { name: 'Bench 6', f: 125, sensorX: 600 },
    { name: 'Bench 7', f: 105, sensorX: 520 },
    { name: 'Bench 8', f: 135, sensorX: 640 },
    { name: 'Bench 9', f: 110, sensorX: 550 },
    { name: 'Bench 10', f: 120, sensorX: 590 },
    { name: 'Bench 11', f: 130, sensorX: 610 },
    { name: 'Grand Bench', f: 140, sensorX: 650 }
  ];

  const canvas = document.getElementById('lens-canvas');
  const ctx = canvas.getContext('2d');
  const posSlider = document.getElementById('pos-slider');
  const benchLabel = document.getElementById('bench-label');
  const focusLabel = document.getElementById('focus-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function computeImageX() {
    const b = BENCHES[idx];
    const lensX = parseFloat(posSlider.value);
    const doDist = lensX - 60;
    if (doDist <= b.f + 5) return 750;
    const diDist = 1 / (1 / b.f - 1 / doDist);
    return lensX + diDist;
  }

  function render() {
    const b = BENCHES[idx];
    const lensX = parseFloat(posSlider.value);
    const imgX = computeImageX();

    benchLabel.textContent = 'Bench ' + (idx + 1) + ' / ' + BENCHES.length + ' (' + b.name + ', f=' + b.f + 'mm)';
    focusLabel.textContent = 'Image Pos: ' + Math.round(imgX) + ' mm (Target ' + b.sensorX + ')';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Optical axis
    ctx.strokeStyle = '#303b4e';
    ctx.beginPath();
    ctx.moveTo(40, 160);
    ctx.lineTo(720, 160);
    ctx.stroke();

    // Rays
    ctx.strokeStyle = '#f85149';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 160);
    ctx.lineTo(lensX, 110);
    ctx.lineTo(imgX, 160);
    ctx.moveTo(60, 160);
    ctx.lineTo(lensX, 210);
    ctx.lineTo(imgX, 160);
    ctx.stroke();

    // Lens
    ctx.strokeStyle = '#79c0ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(lensX, 160, 10, 60, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Photodiode sensor
    ctx.fillStyle = '#7ee787';
    ctx.fillRect(b.sensorX - 4, 140, 8, 40);
  }

  posSlider.addEventListener('input', render);

  document.getElementById('fire-btn').addEventListener('click', function () {
    const b = BENCHES[idx];
    const imgX = computeImageX();
    if (Math.abs(imgX - b.sensorX) <= 22) {
      feedbackMsg.textContent = 'Beam focused on photodiode! Advancing to next bench.';
      idx = (idx + 1) % BENCHES.length;
      render();
    } else {
      feedbackMsg.textContent = 'Out of focus! Align image position near ' + b.sensorX + ' mm.';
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
