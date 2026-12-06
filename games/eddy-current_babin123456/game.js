(function () {
  'use strict';

  const RUNS = [
    { name: 'Track 1', v0: 6.0, stopX: 560 },
    { name: 'Track 2', v0: 7.0, stopX: 580 },
    { name: 'Track 3', v0: 8.0, stopX: 540 },
    { name: 'Track 4', v0: 9.0, stopX: 600 },
    { name: 'Track 5', v0: 7.5, stopX: 520 },
    { name: 'Track 6', v0: 8.5, stopX: 620 },
    { name: 'Track 7', v0: 9.5, stopX: 590 },
    { name: 'Track 8', v0: 10.0, stopX: 630 },
    { name: 'Track 9', v0: 10.5, stopX: 570 },
    { name: 'Grand Maglev', v0: 11.5, stopX: 640 }
  ];

  const canvas = document.getElementById('eddy-canvas');
  const ctx = canvas.getContext('2d');
  const fieldSlider = document.getElementById('field-slider');
  const runLabel = document.getElementById('run-label');
  const velLabel = document.getElementById('vel-label');
  const heatLabel = document.getElementById('heat-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let sled = { x: 80, vx: 0, running: false, temp: 25 };

  function resetSled() {
    sled = { x: 80, vx: 0, running: false, temp: 25 };
    const r = RUNS[idx];
    runLabel.textContent = 'Run ' + (idx + 1) + ' / ' + RUNS.length + ' (' + r.name + ')';
  }

  function step() {
    const r = RUNS[idx];
    const B = parseFloat(fieldSlider.value);
    if (sled.running) {
      const drag = 0.004 * B * B * sled.vx;
      sled.vx = Math.max(0, sled.vx - drag);
      sled.x += sled.vx;
      sled.temp = Math.min(200, sled.temp + drag * 12);

      if (sled.vx < 0.05 || sled.x > canvas.width - 40) {
        sled.running = false;
        if (Math.abs(sled.x - r.stopX) <= 40) {
          feedbackMsg.textContent = 'Stopped inside target zone! Advancing to next run.';
          idx = (idx + 1) % RUNS.length;
        } else {
          feedbackMsg.textContent = 'Missed target zone (stopped at ' + Math.round(sled.x) + ', target ' + r.stopX + ').';
        }
        resetSled();
      }
    }

    velLabel.textContent = 'Speed: ' + (sled.vx * 10).toFixed(1) + ' m/s';
    heatLabel.textContent = 'Coil Temp: ' + Math.round(sled.temp) + ' C';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Track
    ctx.fillStyle = '#303b4e';
    ctx.fillRect(40, 220, 680, 10);

    // Stop zone
    ctx.fillStyle = 'rgba(126, 231, 135, 0.35)';
    ctx.fillRect(r.stopX - 40, 180, 80, 40);

    // Sled
    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(sled.x - 24, 194, 48, 26);

    requestAnimationFrame(step);
  }

  document.getElementById('launch-btn').addEventListener('click', function () {
    const r = RUNS[idx];
    sled = { x: 80, vx: r.v0, running: true, temp: 25 };
  });

  document.getElementById('reset-btn').addEventListener('click', resetSled);
  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  resetSled();
  step();
})();
