(() => {
  const pileIn = document.getElementById('cd-pile');
  const pumpIn = document.getElementById('cd-pump');
  const nextBtn = document.getElementById('cd-next-btn');
  const modal = document.getElementById('cd-modal');

  let level = 1;

  function render() {
    const pile = Number(pileIn.value);
    const pump = Number(pumpIn.value);
    document.getElementById('cd-pile-val').textContent = pile;
    document.getElementById('cd-pump-val').textContent = pump;

    const grad = Math.max(0.1, (4.2 + level * 0.4) / pile);
    const water = Math.max(0, Math.min(100, Math.round(50 + level * 4 - pump * 7 - pile * 1.2)));
    const safe = grad <= 0.35 && water <= 15;

    document.getElementById('cd-level').textContent = `${level} / 10`;
    document.getElementById('cd-grad').textContent = grad.toFixed(2);
    document.getElementById('cd-water').textContent = `${water}%`;
    document.getElementById('cd-safe').textContent = grad > 0.6 ? 'Piping!' : safe ? 'Dry & Safe' : 'Seeping';
    nextBtn.disabled = !safe;
  }

  pileIn.addEventListener('input', render);
  pumpIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('cd-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cd-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
