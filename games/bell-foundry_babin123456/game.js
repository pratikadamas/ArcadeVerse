(function () {
  'use strict';

  const COMMISSIONS = [
    { name: 'St. Jude Chapel', baseNominal: 465, targetNominal: 440.0 },
    { name: 'Oakridge Abbey', baseNominal: 420, targetNominal: 392.0 },
    { name: 'Westminster Small', baseNominal: 555, targetNominal: 523.25 },
    { name: 'Canterbury Tenor', baseNominal: 365, targetNominal: 329.63 },
    { name: 'York Minster', baseNominal: 318, targetNominal: 293.66 },
    { name: 'Chartres Bourdon', baseNominal: 285, targetNominal: 261.63 },
    { name: 'Salisbury Chime', baseNominal: 515, targetNominal: 493.88 },
    { name: 'Durham Spire', baseNominal: 372, targetNominal: 349.23 },
    { name: 'Notre-Dame Gabriel', baseNominal: 245, targetNominal: 220.0 },
    { name: 'Grand Cathedral', baseNominal: 215, targetNominal: 196.0 }
  ];

  const canvas = document.getElementById('foundry-canvas');
  const ctx = canvas.getContext('2d');
  const pourSlider = document.getElementById('pour-slider');
  const shaveSlider = document.getElementById('shave-slider');
  const commissionLabel = document.getElementById('commission-label');
  const targetFreqEl = document.getElementById('target-freq');
  const currentFreqEl = document.getElementById('current-freq');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  function getNominalFreq() {
    const c = COMMISSIONS[idx];
    const shave = parseFloat(shaveSlider.value);
    return Math.max(80, c.baseNominal - shave * 2.5);
  }

  function strikeBellAudio(nominal) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    // Hum (0.25x), Prime (0.5x), Tierce (0.6x), Quint (0.75x), Nominal (1.0x)
    const ratios = [0.25, 0.5, 0.6, 0.75, 1.0];
    const gains = [0.18, 0.22, 0.14, 0.12, 0.25];
    const now = audioCtx.currentTime;

    ratios.forEach(function (r, i) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(nominal * r, now);
      gain.gain.setValueAtTime(gains[i], now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.8);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1.85);
    });
  }

  function render() {
    const c = COMMISSIONS[idx];
    const nominal = getNominalFreq();
    const shave = parseFloat(shaveSlider.value);
    const pour = parseFloat(pourSlider.value);

    commissionLabel.textContent = 'Commission ' + (idx + 1) + ' / ' + COMMISSIONS.length + ' (' + c.name + ')';
    targetFreqEl.textContent = 'Target Nominal: ' + c.targetNominal.toFixed(1) + ' Hz';
    currentFreqEl.textContent = 'Current: ' + nominal.toFixed(1) + ' Hz';

    ctx.fillStyle = '#100b08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw bell cross-section profile
    const cx = canvas.width * 0.5;
    const baseY = 320;
    const thickness = Math.max(8, 28 - shave);

    ctx.fillStyle = '#cd7f32';
    ctx.beginPath();
    ctx.moveTo(cx - 110, baseY);
    ctx.quadraticCurveTo(cx - 80, 140, cx - 45, 90);
    ctx.lineTo(cx + 45, 90);
    ctx.quadraticCurveTo(cx + 80, 140, cx + 110, baseY);
    ctx.lineTo(cx + 110 - thickness, baseY);
    ctx.quadraticCurveTo(cx + 80 - thickness, 145, cx + 45 - thickness * 0.6, 105);
    ctx.lineTo(cx - 45 + thickness * 0.6, 105);
    ctx.quadraticCurveTo(cx - 80 + thickness, 145, cx - 110 + thickness, baseY);
    ctx.closePath();
    ctx.fill();

    // Draw pour stress bar
    ctx.fillStyle = '#2b2017';
    ctx.fillRect(40, 355, 200, 14);
    ctx.fillStyle = pour > 80 ? '#f7768e' : '#e09f3e';
    ctx.fillRect(40, 355, pour * 2, 14);
  }

  shaveSlider.addEventListener('input', render);
  pourSlider.addEventListener('input', render);

  document.getElementById('strike-btn').addEventListener('click', function () {
    strikeBellAudio(getNominalFreq());
  });

  document.getElementById('deliver-btn').addEventListener('click', function () {
    const c = COMMISSIONS[idx];
    const err = Math.abs(getNominalFreq() - c.targetNominal);
    if (err <= 4.0) {
      feedbackMsg.textContent = 'Commission delivered! Nominal error: ' + err.toFixed(1) + ' Hz.';
      idx = (idx + 1) % COMMISSIONS.length;
      shaveSlider.value = '0';
      render();
    } else {
      feedbackMsg.textContent = 'Out of tune by ' + err.toFixed(1) + ' Hz. Keep shaving the sound-bow.';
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
