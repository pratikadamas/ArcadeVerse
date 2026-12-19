(() => {
  const mistIn = document.getElementById('vp-mist');
  const humIn = document.getElementById('vp-hum');
  const nextBtn = document.getElementById('vp-next-btn');
  const modal = document.getElementById('vp-modal');

  let level = 1;

  function render() {
    const mist = Number(mistIn.value);
    const hum = Number(humIn.value);
    document.getElementById('vp-mist-val').textContent = mist;
    document.getElementById('vp-hum-val').textContent = hum;
    document.getElementById('vp-level').textContent = `${level} / 10`;

    const even = Math.max(0, Math.min(100, Math.round(100 - Math.abs(mist - 5) * 12 - Math.abs(hum - 70) * 1.2)));
    const ok = even >= 85;
    document.getElementById('vp-even').textContent = `${even}%`;
    document.getElementById('vp-stage').textContent = ok ? 'Brochantite' : 'Cuprite';
    document.getElementById('vp-run').textContent = mist > 7 ? 'Streak Risk' : 'Low';
    nextBtn.disabled = !ok;
  }

  mistIn.addEventListener('input', render);
  humIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('vp-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('vp-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
