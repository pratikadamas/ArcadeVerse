(function () {
  'use strict';

  const canvas = document.getElementById('bi-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('bi-level');
  const tempEl = document.getElementById('bi-temp');
  const bloomEl = document.getElementById('bi-bloom');
  const modal = document.getElementById('bi-modal');

  let smelt = 1;
  let temp = 950;
  let slag = 20;
  let bloom = 0;

  function tick() {
    temp = Math.max(700, temp - 1.2);
    slag = Math.min(100, slag + 0.15);
    if (temp >= 1150 && temp <= 1320 && slag < 75) {
      bloom = Math.min(100, bloom + 0.25);
    }
    if (bloom >= 100) {
      smelt = (smelt % 10) + 1;
      bloom = 0;
      slag = 20;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Clay bloomery shaft
    ctx.fillStyle = '#44403c';
    ctx.fillRect(280, 40, 200, 300);

    // Reduction zone glow
    const glow = Math.max(0, Math.min(1, (temp - 800) / 550));
    ctx.fillStyle = `rgba(249, 115, 22, ${glow.toFixed(2)})`;
    ctx.fillRect(300, 180, 160, 140);

    // Slag layer
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(300, 320 - slag * 0.6, 160, slag * 0.6);

    levelEl.textContent = `Smelt ${smelt} / 10`;
    tempEl.textContent = `Temp: ${Math.round(temp)} C`;
    bloomEl.textContent = `Bloom: ${Math.round(bloom)}%`;
    requestAnimationFrame(tick);
  }

  function pump() { temp = Math.min(1400, temp + 45); }
  function tapSlag() { slag = Math.max(0, slag - 35); }

  document.getElementById('bi-bellows-btn').addEventListener('click', pump);
  document.getElementById('bi-tap-btn').addEventListener('click', tapSlag);
  document.getElementById('bi-reset-btn').addEventListener('click', () => { temp = 950; slag = 20; bloom = 0; });
  document.getElementById('bi-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bi-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pump(); }
    else if (e.key.toLowerCase() === 't') { tapSlag(); }
    else if (e.key === 'Escape') { modal.hidden = true; }
  });

  tick();
})();
