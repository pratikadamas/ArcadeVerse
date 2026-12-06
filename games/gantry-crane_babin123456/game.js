(function () {
  'use strict';

  const SHIFTS = [
    { name: 'Berth A1', targetX: 240 },
    { name: 'Berth A2', targetX: 520 },
    { name: 'Berth B1', targetX: 180 },
    { name: 'Berth B2', targetX: 580 },
    { name: 'Berth C1', targetX: 310 },
    { name: 'Berth C2', targetX: 460 },
    { name: 'Berth D1', targetX: 150 },
    { name: 'Berth D2', targetX: 610 },
    { name: 'Berth E1', targetX: 280 },
    { name: 'Berth E2', targetX: 490 },
    { name: 'Berth F1', targetX: 210 },
    { name: 'Grand Terminal', targetX: 550 }
  ];

  const canvas = document.getElementById('crane-canvas');
  const ctx = canvas.getContext('2d');
  const trolleySlider = document.getElementById('trolley-slider');
  const cableSlider = document.getElementById('cable-slider');
  const shiftLabel = document.getElementById('shift-label');
  const swayLabel = document.getElementById('sway-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let shiftIdx = 0;
  let theta = 0.25;
  let omega = 0;
  let prevTrolleyX = 380;
  let t = 0;

  function loadShift(idx) {
    shiftIdx = (idx + SHIFTS.length) % SHIFTS.length;
    const s = SHIFTS[shiftIdx];
    shiftLabel.textContent = 'Manifest ' + (shiftIdx + 1) + ' / ' + SHIFTS.length + ' (' + s.name + ')';
  }

  function step() {
    t += 0.03;
    const trolleyX = parseFloat(trolleySlider.value);
    const L = parseFloat(cableSlider.value);
    const accel = (trolleyX - prevTrolleyX) * 0.002;
    prevTrolleyX = trolleyX;

    // Pendulum dynamics: alpha = -(g/L)*sin(theta) - damping*omega - accel
    const gOverL = 12.0 / L;
    const alpha = -gOverL * Math.sin(theta) - 0.04 * omega - accel;
    omega += alpha;
    theta += omega;

    const containerX = trolleyX + Math.sin(theta) * L;
    const containerY = 40 + Math.cos(theta) * L;
    swayLabel.textContent = 'Sway: ' + ((theta * 180) / Math.PI).toFixed(1) + ' deg';

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Gantry rail
    ctx.fillStyle = '#303b4e';
    ctx.fillRect(60, 28, 640, 12);

    // Trolley
    ctx.fillStyle = '#f0883e';
    ctx.fillRect(trolleyX - 18, 24, 36, 20);

    // Cable
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(trolleyX, 40);
    ctx.lineTo(containerX, containerY);
    ctx.stroke();

    // Container
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(containerX - 24, containerY, 48, 24);

    // Rocking barge target
    const s = SHIFTS[shiftIdx];
    const heave = Math.sin(t * 1.5) * 4;
    ctx.fillStyle = '#2d4a3e';
    ctx.fillRect(s.targetX - 45, 330 + heave, 90, 26);

    requestAnimationFrame(step);
  }

  document.getElementById('drop-btn').addEventListener('click', function () {
    const trolleyX = parseFloat(trolleySlider.value);
    const L = parseFloat(cableSlider.value);
    const containerX = trolleyX + Math.sin(theta) * L;
    const s = SHIFTS[shiftIdx];
    if (Math.abs(containerX - s.targetX) <= 35) {
      feedbackMsg.textContent = 'Container stacked cleanly! Advancing to next manifest.';
      loadShift(shiftIdx + 1);
    } else {
      feedbackMsg.textContent = 'Missed barge bay! Align container over target and dampen sway.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadShift(0);
  step();
})();
