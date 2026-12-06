(function () {
  'use strict';

  const ORDERS = [
    { name: 'White Pine', nailY: 180 },
    { name: 'Red Oak', nailY: 145 },
    { name: 'Douglas Fir', nailY: 215 },
    { name: 'Cedar Beam', nailY: 160 },
    { name: 'Maple Plank', nailY: 200 },
    { name: 'Spruce Joist', nailY: 135 },
    { name: 'Walnut Slab', nailY: 225 },
    { name: 'Hemlock Stud', nailY: 175 },
    { name: 'Ash Timber', nailY: 150 },
    { name: 'Birch Board', nailY: 210 },
    { name: 'Cypress Tie', nailY: 165 },
    { name: 'Old-Growth Spar', nailY: 190 }
  ];

  const canvas = document.getElementById('mill-canvas');
  const ctx = canvas.getContext('2d');
  const bladeSlider = document.getElementById('blade-slider');
  const orderLabel = document.getElementById('order-label');
  const yieldLabel = document.getElementById('yield-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let totalYield = 0;

  function render() {
    const o = ORDERS[idx];
    const cutY = parseFloat(bladeSlider.value);

    orderLabel.textContent = 'Order ' + (idx + 1) + ' / ' + ORDERS.length + ' (' + o.name + ')';
    yieldLabel.textContent = 'Board Yield: ' + totalYield + ' bf';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Timber log
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(140, 100, 480, 160);

    // Embedded iron nail
    ctx.fillStyle = '#f85149';
    ctx.beginPath();
    ctx.arc(380, o.nailY, 8, 0, Math.PI * 2);
    ctx.fill();

    // Bandsaw cut line
    ctx.strokeStyle = '#79c0ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(80, cutY);
    ctx.lineTo(680, cutY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  bladeSlider.addEventListener('input', render);

  document.getElementById('saw-btn').addEventListener('click', function () {
    const o = ORDERS[idx];
    const cutY = parseFloat(bladeSlider.value);
    if (Math.abs(cutY - o.nailY) >= 18) {
      totalYield += 24;
      feedbackMsg.textContent = 'Clean Grade-A cut! +24 bf yield. Advancing to next order.';
      idx = (idx + 1) % ORDERS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Blade struck embedded nail! Move cut line away from red marker.';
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
