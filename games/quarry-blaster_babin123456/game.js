(function () {
  'use strict';

  const BENCHES = [
    { name: 'Granite Ledge', minGap: 20 },
    { name: 'Basalt Wall', minGap: 25 },
    { name: 'Limestone Cut', minGap: 30 },
    { name: 'Slate Terrace', minGap: 35 },
    { name: 'Quartz Seam', minGap: 40 },
    { name: 'Diorite Face', minGap: 45 },
    { name: 'Gneiss Shelf', minGap: 50 },
    { name: 'Shale Slope', minGap: 30 },
    { name: 'Marble Bench', minGap: 40 },
    { name: 'Ironstone Pit', minGap: 50 },
    { name: 'Porphyry Cut', minGap: 60 },
    { name: 'Deep Quarry', minGap: 70 }
  ];

  const canvas = document.getElementById('quarry-canvas');
  const ctx = canvas.getContext('2d');
  const delayA = document.getElementById('delay-a');
  const delayB = document.getElementById('delay-b');
  const benchLabel = document.getElementById('bench-label');
  const safetyLabel = document.getElementById('safety-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const b = BENCHES[idx];
    benchLabel.textContent = 'Bench ' + (idx + 1) + ' / ' + BENCHES.length + ' (' + b.name + ', min gap ' + b.minGap + 'ms)';

    ctx.fillStyle = '#0d0a08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Protected shed (left)
    ctx.fillStyle = '#3fb950';
    ctx.fillRect(60, 260, 70, 60);

    // Rock bench (center)
    ctx.fillStyle = '#8b949e';
    ctx.fillRect(260, 140, 200, 180);

    // Boreholes
    ctx.fillStyle = '#f0883e';
    ctx.beginPath();
    ctx.arc(310, 180, 8, 0, Math.PI * 2);
    ctx.arc(410, 180, 8, 0, Math.PI * 2);
    ctx.fill();

    // Haulage pit (right)
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(540, 260, 140, 60);
  }

  document.getElementById('detonate-btn').addEventListener('click', function () {
    const b = BENCHES[idx];
    const gap = parseInt(delayB.value, 10) - parseInt(delayA.value, 10);
    if (gap >= b.minGap) {
      safetyLabel.textContent = 'Protected Zone: Safe';
      feedbackMsg.textContent = 'Clean directional rockfall! Advancing to next bench.';
      idx = (idx + 1) % BENCHES.length;
      render();
    } else {
      safetyLabel.textContent = 'Protected Zone: Damaged!';
      feedbackMsg.textContent = 'Delay gap (' + gap + ' ms) too small! Need Cap B - Cap A >= ' + b.minGap + ' ms.';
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
