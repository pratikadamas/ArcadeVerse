(function () {
  'use strict';

  const SHIFTS = [
    { name: 'Mill Crossing', currentMax: 1.4 },
    { name: 'Willow Bend', currentMax: 1.8 },
    { name: 'ford Rapids', currentMax: 2.1 },
    { name: 'Timber Narrows', currentMax: 2.4 },
    { name: 'Stone Pier', currentMax: 2.7 },
    { name: 'Spring Flood', currentMax: 3.0 },
    { name: 'Eddy Reach', currentMax: 3.2 },
    { name: 'Gorge Ferry', currentMax: 3.5 },
    { name: 'High Water', currentMax: 3.8 },
    { name: 'Grand Confluence', currentMax: 4.1 }
  ];

  const canvas = document.getElementById('ferry-canvas');
  const ctx = canvas.getContext('2d');
  const rudderSlider = document.getElementById('rudder-slider');
  const shiftLabel = document.getElementById('shift-label');
  const posLabel = document.getElementById('pos-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let shiftIdx = 0;
  let crossings = 0;
  let boat = { x: 80, y: 195, running: false };

  function resetBoat() {
    boat = { x: 80, y: 195, running: false };
    const s = SHIFTS[shiftIdx];
    shiftLabel.textContent = 'Shift ' + (shiftIdx + 1) + ' / ' + SHIFTS.length + ' (' + s.name + ')';
    posLabel.textContent = 'Crossings: ' + crossings;
  }

  function step() {
    const s = SHIFTS[shiftIdx];
    if (boat.running) {
      const normX = (boat.x - 80) / (canvas.width - 160);
      const parabolicCurrent = s.currentMax * 4 * normX * (1 - normX);
      const rudderRad = (parseFloat(rudderSlider.value) * Math.PI) / 180;
      boat.x += 2.6 * Math.cos(rudderRad);
      boat.y += parabolicCurrent - 2.6 * Math.sin(rudderRad);

      if (boat.x >= canvas.width - 80) {
        boat.running = false;
        if (Math.abs(boat.y - 195) <= 45) {
          crossings += 1;
          shiftIdx = (shiftIdx + 1) % SHIFTS.length;
          feedbackMsg.textContent = 'Docked safely! Advancing to next shift.';
        } else {
          feedbackMsg.textContent = 'Missed the landing dock! Adjust rudder angle and retry.';
        }
        resetBoat();
      }
    }

    ctx.fillStyle = '#061320';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Banks
    ctx.fillStyle = '#2d4a3e';
    ctx.fillRect(0, 0, 70, canvas.height);
    ctx.fillRect(canvas.width - 70, 0, 70, canvas.height);

    // Target dock
    ctx.fillStyle = '#d29922';
    ctx.fillRect(canvas.width - 75, 150, 12, 90);

    // Boat
    ctx.fillStyle = '#e6edf3';
    ctx.beginPath();
    ctx.arc(boat.x, boat.y, 10, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(step);
  }

  document.getElementById('launch-btn').addEventListener('click', function () {
    boat.running = true;
  });

  document.getElementById('reset-btn').addEventListener('click', resetBoat);

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  resetBoat();
  step();
})();
