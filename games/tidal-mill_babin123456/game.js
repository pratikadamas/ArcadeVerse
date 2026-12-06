(function () {
  'use strict';

  const CONTRACTS = [
    { name: 'Estuary Mill', targetKg: 80 },
    { name: 'Saltmarsh Weir', targetKg: 100 },
    { name: 'Creekside Wheel', targetKg: 120 },
    { name: 'Harbor Sluice', targetKg: 140 },
    { name: 'Neap Tide', targetKg: 160 },
    { name: 'Spring Tide', targetKg: 180 },
    { name: 'Basin Lock', targetKg: 200 },
    { name: 'Severn Bore', targetKg: 220 },
    { name: 'Abbey Millpond', targetKg: 250 },
    { name: 'Grand Tidal Works', targetKg: 300 }
  ];

  const canvas = document.getElementById('tidal-canvas');
  const ctx = canvas.getContext('2d');
  const gateBtn = document.getElementById('gate-btn');
  const sluiceBtn = document.getElementById('sluice-btn');
  const contractLabel = document.getElementById('contract-label');
  const headLabel = document.getElementById('head-label');
  const flourLabel = document.getElementById('flour-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let t = 0;
  let pondLevel = 2.0;
  let gateOpen = true;
  let sluiceOpen = false;
  let flour = 0;
  let wheelAngle = 0;

  function step() {
    t += 0.03;
    const seaLevel = 3.0 + Math.sin(t) * 2.2;
    if (gateOpen && seaLevel > pondLevel) {
      pondLevel += (seaLevel - pondLevel) * 0.08;
    }
    const head = Math.max(0, pondLevel - seaLevel);
    if (sluiceOpen && head > 0.2) {
      const flow = head * 0.015;
      pondLevel = Math.max(0.5, pondLevel - flow);
      flour += head * 0.15;
      wheelAngle += head * 0.05;
    }

    const c = CONTRACTS[idx];
    if (flour >= c.targetKg) {
      flour = 0;
      idx = (idx + 1) % CONTRACTS.length;
      feedbackMsg.textContent = 'Contract fulfilled! Advancing to next tidal mill.';
    }

    contractLabel.textContent = 'Contract ' + (idx + 1) + ' / ' + CONTRACTS.length + ' (' + c.name + ')';
    headLabel.textContent = 'Head: ' + head.toFixed(2) + ' m';
    flourLabel.textContent = 'Flour Ground: ' + Math.floor(flour) + ' / ' + c.targetKg + ' kg';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Pond (left)
    ctx.fillStyle = 'rgba(88, 166, 255, 0.55)';
    ctx.fillRect(40, 320 - pondLevel * 40, 300, pondLevel * 40);

    // Sea (right)
    ctx.fillStyle = 'rgba(56, 139, 253, 0.45)';
    ctx.fillRect(420, 320 - seaLevel * 40, 300, seaLevel * 40);

    // Undershot wheel
    ctx.save();
    ctx.translate(380, 260);
    ctx.rotate(wheelAngle);
    ctx.strokeStyle = '#d29922';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.moveTo(-32, 0);
    ctx.lineTo(32, 0);
    ctx.moveTo(0, -32);
    ctx.lineTo(0, 32);
    ctx.stroke();
    ctx.restore();

    requestAnimationFrame(step);
  }

  gateBtn.addEventListener('click', function () {
    gateOpen = !gateOpen;
    gateBtn.textContent = 'Toggle Flood Gate (' + (gateOpen ? 'Open' : 'Closed') + ')';
  });

  sluiceBtn.addEventListener('click', function () {
    sluiceOpen = !sluiceOpen;
    sluiceBtn.textContent = 'Toggle Mill Sluice (' + (sluiceOpen ? 'Open' : 'Closed') + ')';
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  step();
})();
