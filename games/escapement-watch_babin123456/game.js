(function () {
  'use strict';

  const CHALLENGES = [
    { name: 'Geneva Bench', tempOffset: 4.5 },
    { name: 'Cold Vault', tempOffset: -8.0 },
    { name: 'Alpine Climb', tempOffset: -12.5 },
    { name: 'Desert Noon', tempOffset: 11.0 },
    { name: 'Marine Deck', tempOffset: 6.5 },
    { name: 'Polar Station', tempOffset: -15.0 },
    { name: 'Tropical Hold', tempOffset: 14.0 },
    { name: 'Highland Mist', tempOffset: -6.0 },
    { name: 'Observatory', tempOffset: 3.0 },
    { name: 'Furnace Room', tempOffset: 17.5 },
    { name: 'Glacier Camp', tempOffset: -18.0 },
    { name: 'Grand COSC Trial', tempOffset: 9.5 }
  ];

  const canvas = document.getElementById('watch-canvas');
  const ctx = canvas.getContext('2d');
  const regSlider = document.getElementById('reg-slider');
  const challengeLabel = document.getElementById('challenge-label');
  const driftLabel = document.getElementById('drift-label');
  const torqueLabel = document.getElementById('torque-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let torque = 85;
  let t = 0;

  function computeDailyDrift() {
    const c = CHALLENGES[idx];
    const reg = parseFloat(regSlider.value);
    return c.tempOffset + reg;
  }

  function loadChallenge(newIdx) {
    idx = (newIdx + CHALLENGES.length) % CHALLENGES.length;
    const c = CHALLENGES[idx];
    challengeLabel.textContent = 'Chronometer ' + (idx + 1) + ' / ' + CHALLENGES.length + ' (' + c.name + ')';
    feedbackMsg.textContent = 'Regulate balance wheel to counter ' + c.tempOffset.toFixed(1) + ' s/d thermal drift.';
  }

  function draw() {
    t += 0.05;
    torque = Math.max(20, torque - 0.02);
    const drift = computeDailyDrift();

    driftLabel.textContent = 'Daily Drift: ' + (drift >= 0 ? '+' : '') + drift.toFixed(1) + ' s/d';
    torqueLabel.textContent = 'Mainspring: ' + torque.toFixed(0) + '%';

    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;

    // Balance wheel oscillating
    const osc = Math.sin(t * (1 + drift * 0.02)) * 0.8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(osc);
    ctx.strokeStyle = '#e09f3e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 95, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-95, 0);
    ctx.lineTo(95, 0);
    ctx.moveTo(0, -95);
    ctx.lineTo(0, 95);
    ctx.stroke();
    ctx.restore();

    requestAnimationFrame(draw);
  }

  document.getElementById('wind-btn').addEventListener('click', function () {
    torque = Math.min(100, torque + 25);
  });

  document.getElementById('certify-btn').addEventListener('click', function () {
    const drift = computeDailyDrift();
    if (Math.abs(drift) <= 2.0 && torque >= 50) {
      feedbackMsg.textContent = 'COSC Certified! Drift ' + drift.toFixed(1) + ' s/d. Advancing.';
      loadChallenge(idx + 1);
    } else {
      feedbackMsg.textContent = 'Keep daily drift within +/- 2.0 s/d and mainspring >= 50%.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadChallenge(0);
  draw();
})();
