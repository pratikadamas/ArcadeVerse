(function () {
  'use strict';

  const CONTRACTS = [
    { name: 'Creek Truss', target: 60 },
    { name: 'Canal Span', target: 70 },
    { name: 'Rail Viaduct', target: 80 },
    { name: 'River Girder', target: 90 },
    { name: 'Timber Trestle', target: 50 },
    { name: 'Arch Abutment', target: 100 },
    { name: 'Swing Pier', target: 84 },
    { name: 'Box Culvert', target: 66 },
    { name: 'Bascule Leaf', target: 96 },
    { name: 'Grand Suspension', target: 110 }
  ];

  const canvas = document.getElementById('jack-canvas');
  const ctx = canvas.getContext('2d');
  const leftSlider = document.getElementById('left-slider');
  const rightSlider = document.getElementById('right-slider');
  const contractLabel = document.getElementById('contract-label');
  const torsionLabel = document.getElementById('torsion-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const c = CONTRACTS[idx];
    const l = parseInt(leftSlider.value, 10);
    const r = parseInt(rightSlider.value, 10);
    const diff = Math.abs(l - r);

    contractLabel.textContent = 'Contract ' + (idx + 1) + ' / ' + CONTRACTS.length + ' (' + c.name + ', Target ' + c.target + ' mm)';
    torsionLabel.textContent = 'Torsion: ' + diff + ' mm';

    ctx.fillStyle = '#0d0b09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const ly = 250 - l * 1.3;
    const ry = 250 - r * 1.3;

    // Jacks
    ctx.fillStyle = '#f0883e';
    ctx.fillRect(150, ly, 24, 250 - ly);
    ctx.fillRect(586, ry, 24, 250 - ry);

    // Truss span
    ctx.strokeStyle = diff <= 6 ? '#7ee787' : '#f85149';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(120, ly);
    ctx.lineTo(640, ry);
    ctx.stroke();
  }

  leftSlider.addEventListener('input', render);
  rightSlider.addEventListener('input', render);

  document.getElementById('shim-btn').addEventListener('click', function () {
    const c = CONTRACTS[idx];
    const l = parseInt(leftSlider.value, 10);
    const r = parseInt(rightSlider.value, 10);
    const avg = (l + r) * 0.5;
    if (Math.abs(l - r) <= 6 && Math.abs(avg - c.target) <= 4) {
      feedbackMsg.textContent = 'Cribbing shims locked! Advancing to next contract.';
      idx = (idx + 1) % CONTRACTS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Match target ' + c.target + ' mm with differential <= 6 mm.';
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
