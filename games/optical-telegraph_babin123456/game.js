(function () {
  'use strict';

  const RELAYS = [
    { name: 'Montmartre', l: 45, r: -45 }, { name: 'Lille', l: -45, r: 45 },
    { name: 'Strasbourg', l: 90, r: 0 }, { name: 'Lyon', l: 0, r: 90 },
    { name: 'Toulon', l: -90, r: 45 }, { name: 'Brest', l: 45, r: 90 },
    { name: 'Bordeaux', l: -45, r: -90 }, { name: 'Calais', l: 90, r: -90 },
    { name: 'Dijon', l: 0, r: -45 }, { name: 'Paris Grand', l: 45, r: 45 }
  ];

  const canvas = document.getElementById('tele-canvas');
  const ctx = canvas.getContext('2d');
  const leftSlider = document.getElementById('left-slider');
  const rightSlider = document.getElementById('right-slider');
  const relayLabel = document.getElementById('relay-label');
  const codeLabel = document.getElementById('code-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const rel = RELAYS[idx];
    const l = parseInt(leftSlider.value, 10);
    const r = parseInt(rightSlider.value, 10);
    relayLabel.textContent = 'Relay ' + (idx + 1) + ' / ' + RELAYS.length + ' (' + rel.name + ')';
    codeLabel.textContent = 'Target: ' + rel.l + ' / ' + rel.r + ' deg';

    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Chappe tower mast & regulator crossbar
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(380, 280);
    ctx.lineTo(380, 120);
    ctx.moveTo(300, 120);
    ctx.lineTo(460, 120);
    ctx.stroke();

    // Left & right indicator arms
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(300, 120);
    ctx.lineTo(300 - Math.cos((l * Math.PI) / 180) * 55, 120 - Math.sin((l * Math.PI) / 180) * 55);
    ctx.moveTo(460, 120);
    ctx.lineTo(460 + Math.cos((r * Math.PI) / 180) * 55, 120 - Math.sin((r * Math.PI) / 180) * 55);
    ctx.stroke();
  }

  leftSlider.addEventListener('input', render);
  rightSlider.addEventListener('input', render);

  document.getElementById('send-btn').addEventListener('click', function () {
    const rel = RELAYS[idx];
    const l = parseInt(leftSlider.value, 10);
    const r = parseInt(rightSlider.value, 10);
    if (l === rel.l && r === rel.r) {
      feedbackMsg.textContent = 'Dispatch relayed! Advancing to next station.';
      idx = (idx + 1) % RELAYS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Signal mismatch! Set Left=' + rel.l + ' deg, Right=' + rel.r + ' deg.';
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
