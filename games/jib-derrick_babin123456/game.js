(function () {
  'use strict';

  const CONTRACTS = [
    { name: 'Limestone Slab', loadTons: 5, targetAngle: 45 },
    { name: 'Granite Ashlar', loadTons: 7, targetAngle: 40 },
    { name: 'Marble Column', loadTons: 8, targetAngle: 55 },
    { name: 'Basalt Key', loadTons: 9, targetAngle: 35 },
    { name: 'Sandstone Lintel', loadTons: 6, targetAngle: 60 },
    { name: 'Quarry Obelisk', loadTons: 11, targetAngle: 50 },
    { name: 'Bridge Pier', loadTons: 12, targetAngle: 38 },
    { name: 'Cathedral Boss', loadTons: 10, targetAngle: 65 },
    { name: 'Dockside Cap', loadTons: 13, targetAngle: 42 },
    { name: 'Viaduct Voussoir', loadTons: 14, targetAngle: 48 },
    { name: 'Monolith Base', loadTons: 15, targetAngle: 52 },
    { name: 'Grand Pedestal', loadTons: 16, targetAngle: 45 }
  ];

  const canvas = document.getElementById('derrick-canvas');
  const ctx = canvas.getContext('2d');
  const boomSlider = document.getElementById('boom-slider');
  const ballastSlider = document.getElementById('ballast-slider');
  const contractLabel = document.getElementById('contract-label');
  const torqueLabel = document.getElementById('torque-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function computeNetTorque() {
    const c = CONTRACTS[idx];
    const angleRad = (parseFloat(boomSlider.value) * Math.PI) / 180;
    const ballast = parseFloat(ballastSlider.value);
    const loadTorque = c.loadTons * 10 * Math.cos(angleRad) * 9.8;
    const ballastTorque = ballast * 5 * 9.8;
    return loadTorque - ballastTorque;
  }

  function render() {
    const c = CONTRACTS[idx];
    const angleDeg = parseFloat(boomSlider.value);
    const angleRad = (angleDeg * Math.PI) / 180;
    const netTorque = computeNetTorque();

    contractLabel.textContent = 'Contract ' + (idx + 1) + ' / ' + CONTRACTS.length + ' (' + c.name + ', ' + c.loadTons + 't)';
    torqueLabel.textContent = 'Net Torque: ' + netTorque.toFixed(1) + ' kNm';

    ctx.fillStyle = '#0d0b09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const mastX = 320;
    const mastY = 330;
    const boomLen = 220;
    const tipX = mastX + Math.cos(angleRad) * boomLen;
    const tipY = mastY - Math.sin(angleRad) * boomLen;

    // Mast
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(mastX, mastY);
    ctx.lineTo(mastX, mastY - 190);
    ctx.stroke();

    // Boom
    ctx.strokeStyle = '#f0883e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(mastX, mastY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Load block
    ctx.fillStyle = '#a89984';
    ctx.fillRect(tipX - 18, tipY + 40, 36, 28);

    // Target wagon
    const targetX = mastX + Math.cos((c.targetAngle * Math.PI) / 180) * boomLen;
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 2;
    ctx.strokeRect(targetX - 28, 315, 56, 20);
  }

  boomSlider.addEventListener('input', render);
  ballastSlider.addEventListener('input', render);

  document.getElementById('hoist-btn').addEventListener('click', function () {
    const c = CONTRACTS[idx];
    const angleDeg = parseFloat(boomSlider.value);
    const netTorque = computeNetTorque();
    if (Math.abs(angleDeg - c.targetAngle) <= 4 && Math.abs(netTorque) <= 45) {
      feedbackMsg.textContent = 'Block loaded safely! Advancing to next contract.';
      idx = (idx + 1) % CONTRACTS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Target angle ' + c.targetAngle + ' deg & keep |Net Torque| <= 45 kNm.';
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
