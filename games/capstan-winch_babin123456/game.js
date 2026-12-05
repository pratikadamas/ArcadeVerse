(function () {
  'use strict';

  const PORTS = [
    'Portsmouth', 'Falmouth', 'Bristol', 'Plymouth', 'Lisbon',
    'Cadiz', 'Naples', 'Gibraltar', 'Cork', 'Southampton'
  ];

  const canvas = document.getElementById('capstan-canvas');
  const ctx = canvas.getContext('2d');
  const portLabel = document.getElementById('port-label');
  const chainLabel = document.getElementById('chain-label');
  const brakeLabel = document.getElementById('brake-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let chainOut = 60;
  let heat = 10;
  let angle = 0;

  function render() {
    portLabel.textContent = 'Anchorage ' + (idx + 1) + ' / ' + PORTS.length + ' (' + PORTS[idx] + ')';
    chainLabel.textContent = 'Chain Out: ' + chainOut + ' m';
    brakeLabel.textContent = 'Brake Heat: ' + heat + '%';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
    ctx.rotate(angle);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 75, 0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(105, 0);
    }
    ctx.stroke();
    ctx.restore();
  }

  document.getElementById('heave-btn').addEventListener('click', function () {
    angle += 0.4;
    chainOut = Math.max(0, chainOut - 10);
    heat = Math.min(100, heat + 12);
    if (chainOut === 0) {
      feedbackMsg.textContent = 'Anchor aweigh! Advancing to next anchorage.';
      idx = (idx + 1) % PORTS.length;
      chainOut = 60 + idx * 5;
      heat = 10;
    }
    render();
  });

  document.getElementById('pawl-btn').addEventListener('click', function () {
    heat = Math.max(0, heat - 25);
    feedbackMsg.textContent = 'Pawl engaged; brake cooled.';
    render();
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();
