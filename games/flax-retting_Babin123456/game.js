(() => {
  const daysIn = document.getElementById('fr-days');
  const gapIn = document.getElementById('fr-gap-in');
  const scutchBtn = document.getElementById('fr-scutch-btn');
  const modal = document.getElementById('fr-modal');

  let level = 1;

  function render() {
    const days = Number(daysIn.value);
    const gap = Number(gapIn.value);
    document.getElementById('fr-days-val').textContent = days;
    document.getElementById('fr-gap-val').textContent = gap;
    document.getElementById('fr-gap').textContent = `${gap} mm`;
    document.getElementById('fr-level').textContent = `${level} / 10`;

    const pectin = Math.min(100, Math.round((days / 9) * 100));
    const yld = Math.max(0, Math.min(100, Math.round(100 - Math.abs(days - 8.5) * 10 - Math.abs(gap - 4) * 12)));
    document.getElementById('fr-pectin').textContent = `${pectin}%`;
    document.getElementById('fr-yield').textContent = `${yld}%`;
    scutchBtn.disabled = yld < 85;
  }

  daysIn.addEventListener('input', render);
  gapIn.addEventListener('input', render);
  scutchBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('fr-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('fr-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
