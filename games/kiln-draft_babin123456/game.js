(function () {
  'use strict';

  const SCHEDULES = [
    { name: 'Bisque', targetTemp: 980, mode: 'Oxidation' },
    { name: 'Celadon', targetTemp: 1260, mode: 'Reduction' },
    { name: 'Tenmoku', targetTemp: 1280, mode: 'Reduction' },
    { name: 'Shino', targetTemp: 1240, mode: 'Reduction' },
    { name: 'Salt Glaze', targetTemp: 1220, mode: 'Oxidation' },
    { name: 'Raku', targetTemp: 1000, mode: 'Reduction' },
    { name: 'Ash Natural', targetTemp: 1300, mode: 'Oxidation' },
    { name: 'Copper Red', targetTemp: 1280, mode: 'Reduction' },
    { name: 'Porcelain', targetTemp: 1320, mode: 'Oxidation' },
    { name: 'Anagama Grand', targetTemp: 1340, mode: 'Reduction' }
  ];

  const canvas = document.getElementById('kiln-canvas');
  const ctx = canvas.getContext('2d');
  const damperSlider = document.getElementById('damper-slider');
  const schedLabel = document.getElementById('sched-label');
  const tempLabel = document.getElementById('temp-label');
  const atmLabel = document.getElementById('atm-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let temp = 920;

  function render() {
    const s = SCHEDULES[idx];
    const damper = parseInt(damperSlider.value, 10);
    const atm = damper < 45 ? 'Reduction' : 'Oxidation';

    schedLabel.textContent = 'Firing ' + (idx + 1) + ' / ' + SCHEDULES.length + ' (' + s.name + ': ' + s.targetTemp + ' C ' + s.mode + ')';
    tempLabel.textContent = 'Kiln: ' + temp + ' C';
    atmLabel.textContent = 'Atmosphere: ' + atm;

    ctx.fillStyle = '#0f0806';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Anagama chamber glow
    const glow = Math.min(1, (temp - 800) / 600);
    ctx.fillStyle = 'rgba(240, 136, 62, ' + (0.2 + glow * 0.7) + ')';
    ctx.beginPath();
    ctx.arc(380, 220, 110, Math.PI, 0);
    ctx.fill();
  }

  damperSlider.addEventListener('input', render);

  document.getElementById('stoke-btn').addEventListener('click', function () {
    temp = Math.min(1400, temp + 40);
    render();
  });

  document.getElementById('fire-btn').addEventListener('click', function () {
    const s = SCHEDULES[idx];
    const damper = parseInt(damperSlider.value, 10);
    const atm = damper < 45 ? 'Reduction' : 'Oxidation';
    if (Math.abs(temp - s.targetTemp) <= 50 && atm === s.mode) {
      feedbackMsg.textContent = 'Glaze matured! Advancing to next firing schedule.';
      idx = (idx + 1) % SCHEDULES.length;
      temp = 920;
      render();
    } else {
      feedbackMsg.textContent = 'Need ' + s.targetTemp + ' C (+/-50) in ' + s.mode + ' atmosphere.';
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
