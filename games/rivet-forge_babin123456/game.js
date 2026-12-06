(function () {
  'use strict';

  const SHIFTS = [
    { name: 'Floor 12', targetAngle: 48 },
    { name: 'Floor 18', targetAngle: 54 },
    { name: 'Floor 24', targetAngle: 42 },
    { name: 'Floor 30', targetAngle: 60 },
    { name: 'Floor 36', targetAngle: 38 },
    { name: 'Floor 42', targetAngle: 52 },
    { name: 'Floor 48', targetAngle: 44 },
    { name: 'Floor 54', targetAngle: 58 },
    { name: 'Floor 60', targetAngle: 46 },
    { name: 'Spire Crown', targetAngle: 50 }
  ];

  const canvas = document.getElementById('rivet-canvas');
  const ctx = canvas.getContext('2d');
  const angleSlider = document.getElementById('angle-slider');
  const shiftLabel = document.getElementById('shift-label');
  const tempLabel = document.getElementById('temp-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const s = SHIFTS[idx];
    const ang = parseInt(angleSlider.value, 10);
    shiftLabel.textContent = 'Girder ' + (idx + 1) + ' / ' + SHIFTS.length + ' (' + s.name + ', Target ' + s.targetAngle + ' deg)';
    tempLabel.textContent = 'Rivet: 1100 C';

    ctx.fillStyle = '#0f0906';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Girder beam
    ctx.fillStyle = '#303b4e';
    ctx.fillRect(60, 260, 640, 24);

    // Catcher cone
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.moveTo(580, 260);
    ctx.lineTo(560, 220);
    ctx.lineTo(600, 220);
    ctx.closePath();
    ctx.fill();

    // Toss arc preview
    ctx.strokeStyle = '#f0883e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(120, 260);
    ctx.quadraticCurveTo(350, 260 - ang * 3.2, 580, 240);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  angleSlider.addEventListener('input', render);

  document.getElementById('toss-btn').addEventListener('click', function () {
    const s = SHIFTS[idx];
    const ang = parseInt(angleSlider.value, 10);
    if (Math.abs(ang - s.targetAngle) <= 4) {
      feedbackMsg.textContent = 'Rivet caught and peened! Advancing to next girder.';
      idx = (idx + 1) % SHIFTS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Missed cone! Aim near ' + s.targetAngle + ' deg.';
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
