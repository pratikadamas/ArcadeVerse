(function () {
  'use strict';

  const BOUTS = [
    { name: 'Squire', targetAngle: 45 }, { name: 'Knight', targetAngle: 35 },
    { name: 'Baron', targetAngle: 55 }, { name: 'Earl', targetAngle: 30 },
    { name: 'Duke', targetAngle: 60 }, { name: 'Paladin', targetAngle: 40 },
    { name: 'Champion', targetAngle: 50 }, { name: 'Marshal', targetAngle: 25 },
    { name: 'Black Knight', targetAngle: 65 }, { name: 'Grand Sovereign', targetAngle: 70 }
  ];

  const canvas = document.getElementById('joust-canvas');
  const ctx = canvas.getContext('2d');
  const shieldSlider = document.getElementById('shield-slider');
  const boutLabel = document.getElementById('bout-label');
  const scoreLabel = document.getElementById('score-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let wins = 0;

  function render() {
    const b = BOUTS[idx];
    const ang = parseInt(shieldSlider.value, 10);
    boutLabel.textContent = 'Bout ' + (idx + 1) + ' / ' + BOUTS.length + ' (' + b.name + ', Deflect ' + b.targetAngle + ' deg)';
    scoreLabel.textContent = 'Wins: ' + wins;

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#3d3022';
    ctx.fillRect(40, 240, 680, 12);

    ctx.fillStyle = '#58a6ff';
    ctx.fillRect(140, 180, 50, 60);
    ctx.fillStyle = '#f85149';
    ctx.fillRect(570, 180, 50, 60);

    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(190, 200);
    ctx.lineTo(190 + Math.cos((ang * Math.PI) / 180) * 90, 200 - Math.sin((ang * Math.PI) / 180) * 40);
    ctx.stroke();
  }

  shieldSlider.addEventListener('input', render);

  document.getElementById('charge-btn').addEventListener('click', function () {
    const b = BOUTS[idx];
    const ang = parseInt(shieldSlider.value, 10);
    if (Math.abs(ang - b.targetAngle) <= 8) {
      wins += 1;
      feedbackMsg.textContent = 'Clean deflection and unseating! Advancing to next bout.';
      idx = (idx + 1) % BOUTS.length;
    } else {
      feedbackMsg.textContent = 'Glancing blow! Set Shield Angle near ' + b.targetAngle + ' deg.';
    }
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
