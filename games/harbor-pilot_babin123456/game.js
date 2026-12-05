(function () {
  'use strict';

  const CHARTS = [
    { name: 'Calm Basin', tideY: 0.01, slipX: 600, slipY: 195 },
    { name: 'Cross-Tide Pier', tideY: 0.03, slipX: 610, slipY: 140 },
    { name: 'South Quay', tideY: -0.04, slipX: 610, slipY: 250 },
    { name: 'Narrow Slip', tideY: 0.05, slipX: 620, slipY: 195 },
    { name: 'Ebb Channel', tideY: -0.06, slipX: 600, slipY: 120 },
    { name: 'Flood Berth', tideY: 0.07, slipX: 620, slipY: 260 },
    { name: 'Tanker Terminal', tideY: -0.07, slipX: 630, slipY: 195 },
    { name: 'Outer Mole', tideY: 0.08, slipX: 610, slipY: 150 },
    { name: 'Gale Quay', tideY: -0.09, slipX: 620, slipY: 235 },
    { name: 'Grand Drydock', tideY: 0.1, slipX: 635, slipY: 195 }
  ];

  const canvas = document.getElementById('harbor-canvas');
  const ctx = canvas.getContext('2d');
  const thrustSlider = document.getElementById('thrust-slider');
  const rudderSlider = document.getElementById('rudder-slider');
  const bowSlider = document.getElementById('bow-slider');
  const chartLabel = document.getElementById('chart-label');
  const speedLabel = document.getElementById('speed-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let chartIdx = 0;
  let ship = { x: 110, y: 195, vx: 0, vy: 0, angle: 0, omega: 0 };

  function resetShip() {
    ship = { x: 110, y: 195, vx: 0, vy: 0, angle: 0, omega: 0 };
    const c = CHARTS[chartIdx];
    chartLabel.textContent = 'Chart ' + (chartIdx + 1) + ' / ' + CHARTS.length + ' (' + c.name + ')';
  }

  function step() {
    const c = CHARTS[chartIdx];
    const thrust = parseFloat(thrustSlider.value) * 0.08;
    const rudder = (parseFloat(rudderSlider.value) * Math.PI) / 180;
    const bow = parseFloat(bowSlider.value) * 0.002;

    const cosA = Math.cos(ship.angle);
    const sinA = Math.sin(ship.angle);
    ship.vx += cosA * thrust;
    ship.vy += sinA * thrust + c.tideY * 0.25;
    ship.omega += thrust * Math.sin(rudder) * 0.04 + bow;

    ship.vx *= 0.96;
    ship.vy *= 0.94;
    ship.omega *= 0.9;

    ship.x = Math.max(40, Math.min(canvas.width - 40, ship.x + ship.vx));
    ship.y = Math.max(40, Math.min(canvas.height - 40, ship.y + ship.vy));
    ship.angle += ship.omega;

    const speed = Math.hypot(ship.vx, ship.vy);
    speedLabel.textContent = 'Speed: ' + speed.toFixed(2) + ' kn';

    if (Math.hypot(ship.x - c.slipX, ship.y - c.slipY) < 28 && speed < 1.2) {
      feedbackMsg.textContent = 'Berthed cleanly! Advancing to next harbor chart.';
      chartIdx = (chartIdx + 1) % CHARTS.length;
      resetShip();
    }

    ctx.fillStyle = '#05111d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Slip target
    ctx.strokeStyle = '#d29922';
    ctx.lineWidth = 3;
    ctx.strokeRect(c.slipX - 42, c.slipY - 22, 84, 44);

    // Ship hull
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(-32, -11, 64, 22);
    ctx.fillStyle = '#f85149';
    ctx.fillRect(22, -8, 10, 16);
    ctx.restore();

    requestAnimationFrame(step);
  }

  document.getElementById('reset-btn').addEventListener('click', resetShip);
  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  resetShip();
  step();
})();
