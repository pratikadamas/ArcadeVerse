(function () {
  'use strict';

  const TOWERS = [
    { name: 'Bell Tower', minOverlap: 8 }, { name: 'Keep Stair', minOverlap: 10 },
    { name: 'Lighthouse', minOverlap: 12 }, { name: 'Library', minOverlap: 9 },
    { name: 'Observatory', minOverlap: 13 }, { name: 'Chapel Spire', minOverlap: 11 },
    { name: 'Gatehouse', minOverlap: 14 }, { name: 'Bastion', minOverlap: 15 },
    { name: 'Cathedral', minOverlap: 16 }, { name: 'Grand Belfry', minOverlap: 18 }
  ];

  const canvas = document.getElementById('helix-canvas');
  const ctx = canvas.getContext('2d');
  const overlapSlider = document.getElementById('overlap-slider');
  const towerLabel = document.getElementById('tower-label');
  const stressLabel = document.getElementById('stress-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const t = TOWERS[idx];
    const ov = parseInt(overlapSlider.value, 10);
    towerLabel.textContent = 'Tower ' + (idx + 1) + ' / ' + TOWERS.length + ' (' + t.name + ', Min ' + t.minOverlap + ' cm)';
    stressLabel.textContent = ov >= t.minOverlap ? 'Cantilever Stress: Safe' : 'Cantilever Stress: Overload!';

    ctx.fillStyle = '#0d0b09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = ov >= t.minOverlap ? '#d4af37' : '#f85149';
      ctx.fillRect(240 + i * (36 - ov * 0.5), 250 - i * 24, 90, 18);
    }
  }

  overlapSlider.addEventListener('input', render);

  document.getElementById('build-btn').addEventListener('click', function () {
    const t = TOWERS[idx];
    const ov = parseInt(overlapSlider.value, 10);
    if (ov >= t.minOverlap) {
      feedbackMsg.textContent = 'Masonry stair locked! Advancing to next tower.';
      idx = (idx + 1) % TOWERS.length;
      render();
    } else {
      feedbackMsg.textContent = 'Increase Step Overlap >= ' + t.minOverlap + ' cm.';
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
