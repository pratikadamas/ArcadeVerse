(() => {
  const dampIn = document.getElementById('tg-damp');
  const stokeIn = document.getElementById('tg-stoke');
  const fireBtn = document.getElementById('tg-fire-btn');
  const modal = document.getElementById('tg-modal');

  let level = 1;

  function render() {
    const damp = Number(dampIn.value);
    const stoke = Number(stokeIn.value);
    document.getElementById('tg-damp-val').textContent = damp;
    document.getElementById('tg-stoke-val').textContent = stoke;

    const temp = 850 + stoke * 55 - damp * 8;
    const red = Math.min(100, damp * 10);
    const ready = temp >= 1240 && temp <= 1310 && red >= 70;

    document.getElementById('tg-level').textContent = `${level} / 10`;
    document.getElementById('tg-temp').textContent = `${temp} C`;
    document.getElementById('tg-red').textContent = `${red}%`;
    document.getElementById('tg-tone').textContent = ready ? 'Oxblood' : temp > 1310 ? 'Overfired' : 'Raw';
    fireBtn.disabled = !ready;
  }

  dampIn.addEventListener('input', render);
  stokeIn.addEventListener('input', render);
  fireBtn.addEventListener('click', () => {
    level = level >= 10 ? 1 : level + 1;
    render();
  });
  document.getElementById('tg-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('tg-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
