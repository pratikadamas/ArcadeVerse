(function () {
  'use strict';

  const TUNES = [
    'Carousel Waltz', 'Harbor Hornpipe', 'Steam Polka', 'Fairground March', 'Riverboat Reel',
    'Brass Fanfare', 'Clockwork Minuet', 'Pier Promenade', 'Calliope Jig', 'Grand Finale'
  ];

  const canvas = document.getElementById('organ-canvas');
  const ctx = canvas.getContext('2d');
  const tuneLabel = document.getElementById('tune-label');
  const chestLabel = document.getElementById('chest-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let pressure = 80;
  let noteStep = 0;

  function render() {
    tuneLabel.textContent = 'Tune ' + (idx + 1) + ' / ' + TUNES.length + ' (' + TUNES[idx] + ')';
    chestLabel.textContent = 'Windchest: ' + pressure + '%';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 8; i++) {
      const h = 160 - i * 12;
      ctx.fillStyle = i === noteStep ? '#f0883e' : '#d4af37';
      ctx.fillRect(140 + i * 64, 240 - h, 36, h);
    }
  }

  document.getElementById('pump-btn').addEventListener('click', function () {
    pressure = Math.min(100, pressure + 25);
    render();
  });

  document.getElementById('play-btn').addEventListener('click', function () {
    if (pressure < 20) {
      feedbackMsg.textContent = 'Windchest empty! Pump bellows first.';
      return;
    }
    pressure = Math.max(0, pressure - 15);
    noteStep = (noteStep + 1) % 8;
    if (noteStep === 0) {
      feedbackMsg.textContent = 'Tune complete! Advancing to next calliope tune.';
      idx = (idx + 1) % TUNES.length;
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
