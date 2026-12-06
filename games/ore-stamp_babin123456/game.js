(function () {
  'use strict';

  const CONTRACTS = [
    { name: 'Quartz Vein', targetFlow: 45 },
    { name: 'Placer Gravel', targetFlow: 55 },
    { name: 'Pyrite Ore', targetFlow: 65 },
    { name: 'Alluvial Sand', targetFlow: 35 },
    { name: 'Gneiss Seam', targetFlow: 70 },
    { name: 'Granite Lode', targetFlow: 60 },
    { name: 'Schist Pocket', targetFlow: 50 },
    { name: 'Deep Reef', targetFlow: 75 },
    { name: 'Tailings Wash', targetFlow: 40 },
    { name: 'Mother Lode', targetFlow: 80 }
  ];

  const canvas = document.getElementById('stamp-canvas');
  const ctx = canvas.getContext('2d');
  const flowSlider = document.getElementById('flow-slider');
  const contractLabel = document.getElementById('contract-label');
  const goldLabel = document.getElementById('gold-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let gold = 0;
  let camAngle = 0;

  function step() {
    camAngle += 0.06;
    const c = CONTRACTS[idx];
    contractLabel.textContent = 'Contract ' + (idx + 1) + ' / ' + CONTRACTS.length + ' (' + c.name + ', Target Flow ' + c.targetFlow + ')';
    goldLabel.textContent = 'Gold Recovered: ' + gold + ' g';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Stamp hammer
    const lift = Math.max(0, Math.sin(camAngle)) * 45;
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(140, 60 - lift, 60, 120);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(120, 210, 100, 24);

    // Sluice riffles
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(280, 210);
    ctx.lineTo(700, 270);
    ctx.stroke();

    requestAnimationFrame(step);
  }

  document.getElementById('drop-btn').addEventListener('click', function () {
    const c = CONTRACTS[idx];
    const flow = parseInt(flowSlider.value, 10);
    if (Math.abs(flow - c.targetFlow) <= 10) {
      gold += 25;
      feedbackMsg.textContent = 'Gold separated cleanly! +25 g. Advancing to next contract.';
      idx = (idx + 1) % CONTRACTS.length;
    } else {
      feedbackMsg.textContent = 'Adjust Sluice Flow near ' + c.targetFlow + ' to separate gold from quartz.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  step();
})();
