(() => {
  const ventIn = document.getElementById('gc-vent');
  const rechIn = document.getElementById('gc-rech');
  const levelEl = document.getElementById('gc-level');
  const pressEl = document.getElementById('gc-press');
  const waterEl = document.getElementById('gc-water');
  const scoreEl = document.getElementById('gc-score');
  const modal = document.getElementById('gc-modal');

  let level = 1;
  let pressure = 45;
  let water = 70;
  let score = 0;

  setInterval(() => {
    const v = Number(ventIn.value);
    const r = Number(rechIn.value);
    document.getElementById('gc-vent-val').textContent = v;
    document.getElementById('gc-rech-val').textContent = r;
    water = Math.max(10, Math.min(100, water + (r - 4) * 1.5));
    pressure = Math.max(10, Math.min(100, pressure + v * 1.4 - 3));
    levelEl.textContent = `${level} / 10`;
    pressEl.textContent = `${Math.round(pressure)}%`;
    waterEl.textContent = `${Math.round(water)}%`;
    scoreEl.textContent = `${score}`;
  }, 400);

  document.getElementById('gc-erupt-btn').addEventListener('click', () => {
    if (pressure >= 80 && water >= 50) {
      score += 100 * level;
      level = level >= 10 ? 1 : level + 1;
    }
    pressure = 25;
  });
  document.getElementById('gc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('gc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });
})();
