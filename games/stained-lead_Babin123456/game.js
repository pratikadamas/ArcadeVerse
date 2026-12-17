(() => {
  const radIn = document.getElementById('sl-rad-in');
  const barIn = document.getElementById('sl-bar-in');
  const nextBtn = document.getElementById('sl-next-btn');
  const modal = document.getElementById('sl-modal');

  let level = 1;

  function render() {
    const rad = Number(radIn.value);
    const bar = Number(barIn.value);
    document.getElementById('sl-rad-val').textContent = rad;
    document.getElementById('sl-bar-val').textContent = bar;
    document.getElementById('sl-rad').textContent = `${rad} mm`;
    document.getElementById('sl-level').textContent = `${level} / 10`;

    const wind = Math.min(100, bar * 12 + 25);
    const ok = rad >= 35 && bar >= 6;
    document.getElementById('sl-wind').textContent = `${wind}%`;
    document.getElementById('sl-status').textContent = rad < 35 ? 'Crack Risk' : ok ? 'Sound' : 'Weak';
    nextBtn.disabled = !ok;
  }

  radIn.addEventListener('input', render);
  barIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('sl-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sl-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
