(function () {
  'use strict';

  const SHEETS = [
    { name: 'Arch Elevation', targetRatio: 2.0 },
    { name: 'Truss Span', targetRatio: 1.5 },
    { name: 'Rose Window', targetRatio: 2.5 },
    { name: 'Column Capital', targetRatio: 1.75 },
    { name: 'Vault Rib', targetRatio: 2.25 },
    { name: 'Gable Crest', targetRatio: 1.25 },
    { name: 'Buttress Plan', targetRatio: 2.75 },
    { name: 'Lantern Dome', targetRatio: 3.0 },
    { name: 'Cornice Detail', targetRatio: 1.5 },
    { name: 'Arcade Bay', targetRatio: 2.0 },
    { name: 'Spire Finial', targetRatio: 2.5 },
    { name: 'Grand Facade', targetRatio: 2.25 }
  ];

  const canvas = document.getElementById('panto-canvas');
  const ctx = canvas.getContext('2d');
  const ratioSlider = document.getElementById('ratio-slider');
  const sheetLabel = document.getElementById('sheet-label');
  const ratioLabel = document.getElementById('ratio-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let traced = false;

  function loadSheet(newIdx) {
    idx = (newIdx + SHEETS.length) % SHEETS.length;
    traced = false;
    const s = SHEETS[idx];
    sheetLabel.textContent = 'Blueprint ' + (idx + 1) + ' / ' + SHEETS.length + ' (' + s.name + ', Target ' + s.targetRatio.toFixed(2) + 'x)';
    render();
  }

  function render() {
    const s = SHEETS[idx];
    const ratio = parseFloat(ratioSlider.value);
    ratioLabel.textContent = 'Scale Ratio: ' + ratio.toFixed(2) + 'x';

    ctx.fillStyle = '#061221';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Blueprint grid
    ctx.strokeStyle = 'rgba(88, 166, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Source glyph (left)
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 2;
    ctx.strokeRect(120, 155, 50, 50);

    // Target scaled outline (right)
    const tw = 50 * s.targetRatio;
    ctx.strokeStyle = 'rgba(126, 231, 135, 0.45)';
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(480 - tw * 0.5, 195 - tw * 0.5, tw, tw);
    ctx.setLineDash([]);

    // Pantograph pen output
    if (traced) {
      const pw = 50 * ratio;
      ctx.strokeStyle = '#79c0ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(480 - pw * 0.5, 195 - pw * 0.5, pw, pw);
    }
  }

  ratioSlider.addEventListener('input', render);

  document.getElementById('trace-btn').addEventListener('click', function () {
    traced = true;
    render();
    const s = SHEETS[idx];
    const ratio = parseFloat(ratioSlider.value);
    if (Math.abs(ratio - s.targetRatio) < 0.01) {
      feedbackMsg.textContent = 'Exact scale match! Advancing to next blueprint.';
      loadSheet(idx + 1);
    } else {
      feedbackMsg.textContent = 'Scale mismatch: set Arm Ratio to ' + s.targetRatio.toFixed(2) + 'x.';
    }
  });

  document.getElementById('clear-btn').addEventListener('click', function () {
    traced = false;
    render();
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadSheet(0);
})();
