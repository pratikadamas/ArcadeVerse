(() => {
  const crownIn = document.getElementById('cc-crown');
  const apronIn = document.getElementById('cc-apron');
  const nextBtn = document.getElementById('cc-next-btn');
  const modal = document.getElementById('cc-modal');

  let level = 1;

  function render() {
    const c = Number(crownIn.value);
    const a = Number(apronIn.value);
    document.getElementById('cc-crown-val').textContent = c;
    document.getElementById('cc-apron-val').textContent = a;

    const temp = 300 + c * 22 + a * 18;
    const ok = temp >= 400 && temp <= 480 && c <= 4 && a >= 5;
    const yld = ok ? 92 : Math.max(20, 100 - Math.abs(temp - 440));

    document.getElementById('cc-level').textContent = `${level} / 10`;
    document.getElementById('cc-temp').textContent = `${temp} C`;
    document.getElementById('cc-yield').textContent = `${yld}%`;
    document.getElementById('cc-smoke').textContent = temp > 480 ? 'Ash Runaway' : ok ? 'Blue-Grey' : 'White Steam';
    nextBtn.disabled = !ok;
  }

  crownIn.addEventListener('input', render);
  apronIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('cc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
