(function () {
  'use strict';

  const PASSAGES = [
    { name: 'Sandy Bar', safeY: 160 },
    { name: 'Shoal Spit', safeY: 230 },
    { name: 'Coral Gap', safeY: 120 },
    { name: 'Tide Race', safeY: 270 },
    { name: 'Kelp Channel', safeY: 185 },
    { name: 'Outer Bank', safeY: 100 },
    { name: 'Sunken Spit', safeY: 250 },
    { name: 'Reef Narrows', safeY: 145 },
    { name: 'Breaker Pass', safeY: 215 },
    { name: 'Harbor Bar', safeY: 195 }
  ];

  const canvas = document.getElementById('reef-canvas');
  const ctx = canvas.getContext('2d');
  const courseSlider = document.getElementById('course-slider');
  const passageLabel = document.getElementById('passage-label');
  const tideLabel = document.getElementById('tide-label');
  const keelLabel = document.getElementById('keel-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let t = 0;
  let revealed = false;

  function loadPassage(newIdx) {
    idx = (newIdx + PASSAGES.length) % PASSAGES.length;
    revealed = false;
    const p = PASSAGES[idx];
    passageLabel.textContent = 'Passage ' + (idx + 1) + ' / ' + PASSAGES.length + ' (' + p.name + ')';
  }

  function step() {
    t += 0.025;
    const tide = Math.sin(t) * 1.2;
    const p = PASSAGES[idx];
    const courseY = parseFloat(courseSlider.value);
    const distFromChannel = Math.abs(courseY - p.safeY);
    const clearance = Math.max(-1.0, 3.2 + tide - distFromChannel * 0.03);

    tideLabel.textContent = 'Tide: ' + (tide >= 0 ? '+' : '') + tide.toFixed(1) + ' m';
    keelLabel.textContent = 'Keel Clearance: ' + clearance.toFixed(1) + ' m';

    ctx.fillStyle = '#05131f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (revealed) {
      ctx.fillStyle = 'rgba(210, 153, 34, 0.28)';
      ctx.fillRect(220, 0, 320, p.safeY - 35);
      ctx.fillRect(220, p.safeY + 35, 320, canvas.height - (p.safeY + 35));
    }

    // Schooner
    ctx.fillStyle = '#e6edf3';
    ctx.beginPath();
    ctx.moveTo(140, courseY);
    ctx.lineTo(110, courseY - 12);
    ctx.lineTo(110, courseY + 12);
    ctx.closePath();
    ctx.fill();

    requestAnimationFrame(step);
  }

  document.getElementById('lead-btn').addEventListener('click', function () {
    revealed = true;
    feedbackMsg.textContent = 'Sounding lead cast! Deep channel revealed.';
  });

  document.getElementById('sail-btn').addEventListener('click', function () {
    const p = PASSAGES[idx];
    const courseY = parseFloat(courseSlider.value);
    if (Math.abs(courseY - p.safeY) <= 35) {
      feedbackMsg.textContent = 'Passage cleared! Advancing to next coastal passage.';
      loadPassage(idx + 1);
    } else {
      feedbackMsg.textContent = 'Keel grounded on sandbar! Cast lead line and steer into the deep channel.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadPassage(0);
  step();
})();
