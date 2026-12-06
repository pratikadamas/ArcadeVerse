(function () {
  'use strict';

  const VESSELS = [
    { name: 'Iron Brig', B: 10, D: 4 },
    { name: 'Steel Corvette', B: -12, D: 6 },
    { name: 'Steam Cutter', B: 8, D: -5 },
    { name: 'Collier', B: -15, D: 8 },
    { name: 'Frigate', B: 14, D: -7 },
    { name: 'Packet Ship', B: -9, D: -4 },
    { name: 'Ore Carrier', B: 18, D: 10 },
    { name: 'Gunboat', B: -16, D: 9 },
    { name: 'Mail Steamer', B: 11, D: -8 },
    { name: 'Cruiser', B: -14, D: -10 },
    { name: 'Dreadnought', B: 19, D: 12 },
    { name: 'Grand Liner', B: -18, D: 11 }
  ];

  const canvas = document.getElementById('compass-canvas');
  const ctx = canvas.getContext('2d');
  const bSlider = document.getElementById('b-slider');
  const dSlider = document.getElementById('d-slider');
  const shipLabel = document.getElementById('ship-label');
  const errLabel = document.getElementById('err-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function maxDev() {
    const v = VESSELS[idx];
    const bNet = v.B + parseFloat(bSlider.value);
    const dNet = v.D + parseFloat(dSlider.value);
    let m = 0;
    for (let h = 0; h < 360; h += 15) {
      const rad = (h * Math.PI) / 180;
      const dev = Math.abs(bNet * Math.sin(rad) + dNet * Math.sin(2 * rad));
      if (dev > m) m = dev;
    }
    return m;
  }

  function render() {
    const v = VESSELS[idx];
    const m = maxDev();
    shipLabel.textContent = 'Vessel ' + (idx + 1) + ' / ' + VESSELS.length + ' (' + v.name + ')';
    errLabel.textContent = 'Max Deviation: ' + m.toFixed(1) + ' deg';

    ctx.fillStyle = '#06111c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#303b4e';
    ctx.beginPath();
    ctx.moveTo(40, 160);
    ctx.lineTo(720, 160);
    ctx.stroke();

    const bNet = v.B + parseFloat(bSlider.value);
    const dNet = v.D + parseFloat(dSlider.value);
    ctx.strokeStyle = m <= 2.0 ? '#7ee787' : '#d4af37';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let h = 0; h <= 360; h += 5) {
      const rad = (h * Math.PI) / 180;
      const dev = bNet * Math.sin(rad) + dNet * Math.sin(2 * rad);
      const x = 40 + (h / 360) * 680;
      const y = 160 - dev * 4;
      if (h === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  bSlider.addEventListener('input', render);
  dSlider.addEventListener('input', render);

  document.getElementById('swing-btn').addEventListener('click', function () {
    if (maxDev() <= 2.0) {
      feedbackMsg.textContent = 'Binnacle calibrated! Advancing to next vessel.';
      idx = (idx + 1) % VESSELS.length;
      bSlider.value = '0';
      dSlider.value = '0';
      render();
    } else {
      feedbackMsg.textContent = 'Deviation still too high. Flatten the curve <= 2.0 deg.';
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
