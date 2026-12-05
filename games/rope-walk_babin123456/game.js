(function () {
  'use strict';

  const ORDERS = [
    { name: 'Spunyarn', targetTpm: 4.0 },
    { name: 'Ratline', targetTpm: 5.0 },
    { name: 'Halyard', targetTpm: 6.0 },
    { name: 'Shroud', targetTpm: 3.5 },
    { name: 'Stay', targetTpm: 7.0 },
    { name: 'Buntline', targetTpm: 4.5 },
    { name: 'Sheet', targetTpm: 5.5 },
    { name: 'Cable', targetTpm: 8.0 },
    { name: 'Anchor Hawser', targetTpm: 6.5 },
    { name: 'Grand Mooring', targetTpm: 9.0 }
  ];

  const canvas = document.getElementById('rope-canvas');
  const ctx = canvas.getContext('2d');
  const rpmSlider = document.getElementById('rpm-slider');
  const cartSlider = document.getElementById('cart-slider');
  const orderLabel = document.getElementById('order-label');
  const twistLabel = document.getElementById('twist-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let phase = 0;

  function step() {
    phase += 0.08;
    const o = ORDERS[idx];
    const rpm = parseFloat(rpmSlider.value);
    const cart = parseFloat(cartSlider.value);
    const tpm = rpm / cart;

    orderLabel.textContent = 'Order ' + (idx + 1) + ' / ' + ORDERS.length + ' (' + o.name + ', Target ' + o.targetTpm.toFixed(1) + ' tpm)';
    twistLabel.textContent = 'Twist: ' + tpm.toFixed(2) + ' tpm';

    ctx.fillStyle = '#0e0b07';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw 3 twisted hemp strands
    const colors = ['#d4af37', '#b5892b', '#e09f3e'];
    for (let s = 0; s < 3; s++) {
      ctx.strokeStyle = colors[s];
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 60; x <= 700; x += 6) {
        const y = 180 + Math.sin(x * 0.03 * tpm + phase + (s * 2 * Math.PI) / 3) * 18;
        if (x === 60) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    requestAnimationFrame(step);
  }

  document.getElementById('lay-btn').addEventListener('click', function () {
    const o = ORDERS[idx];
    const tpm = parseFloat(rpmSlider.value) / parseFloat(cartSlider.value);
    if (Math.abs(tpm - o.targetTpm) <= 0.4) {
      feedbackMsg.textContent = 'Uniform hawser laid! Advancing to next order.';
      idx = (idx + 1) % ORDERS.length;
    } else {
      feedbackMsg.textContent = 'Twist ' + tpm.toFixed(2) + ' tpm off target (' + o.targetTpm.toFixed(1) + ' tpm).';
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
