(function () {
  'use strict';

  const MISSIONS = [
    { name: 'Shelf Arch', targetPitch: 5 },
    { name: 'Kelp Canyon', targetPitch: -8 },
    { name: 'Basalt Gate', targetPitch: 12 },
    { name: 'Thermocline', targetPitch: -14 },
    { name: 'Rift Narrows', targetPitch: 9 },
    { name: 'Sunken Arch', targetPitch: -6 },
    { name: 'Coral Tunnel', targetPitch: 15 },
    { name: 'Abyssal Sill', targetPitch: -12 },
    { name: 'Trench Lip', targetPitch: 18 },
    { name: 'Mariana Gate', targetPitch: -16 }
  ];

  const canvas = document.getElementById('trim-canvas');
  const ctx = canvas.getContext('2d');
  const trimSlider = document.getElementById('trim-slider');
  const missionLabel = document.getElementById('mission-label');
  const pitchLabel = document.getElementById('pitch-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const m = MISSIONS[idx];
    const pitch = parseInt(trimSlider.value, 10);
    missionLabel.textContent = 'Trench ' + (idx + 1) + ' / ' + MISSIONS.length + ' (' + m.name + ', Target ' + m.targetPitch + ' deg)';
    pitchLabel.textContent = 'Pitch: ' + pitch + ' deg';

    ctx.fillStyle = '#050f1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Submarine
    ctx.save();
    ctx.translate(220, 160);
    ctx.rotate((pitch * Math.PI) / 180);
    ctx.fillStyle = '#8b949e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 55, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Target arch
    ctx.save();
    ctx.translate(540, 160);
    ctx.rotate((m.targetPitch * Math.PI) / 180);
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 4;
    ctx.strokeRect(-20, -32, 40, 64);
    ctx.restore();
  }

  trimSlider.addEventListener('input', render);

  document.getElementById('thread-btn').addEventListener('click', function () {
    const m = MISSIONS[idx];
    const pitch = parseInt(trimSlider.value, 10);
    if (Math.abs(pitch - m.targetPitch) <= 3) {
      feedbackMsg.textContent = 'Arch threaded cleanly! Advancing to next trench.';
      idx = (idx + 1) % MISSIONS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust Trim Tank Balance near ' + m.targetPitch + ' deg.';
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
