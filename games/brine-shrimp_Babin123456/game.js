(() => {
  const inflowIn = document.getElementById('bs-inflow');
  const mixIn = document.getElementById('bs-mix');
  const nextBtn = document.getElementById('bs-next-btn');
  const modal = document.getElementById('bs-modal');

  let level = 1;

  function render() {
    const inflow = Number(inflowIn.value);
    const mix = Number(mixIn.value);
    document.getElementById('bs-inflow-val').textContent = inflow;
    document.getElementById('bs-mix-val').textContent = mix;

    const ppt = Math.max(30, Math.min(180, 120 + level * 4 - inflow * 8));
    const o2 = Math.max(20, Math.min(100, 40 + mix * 8 - level * 2));
    const ok = ppt >= 70 && ppt <= 110 && o2 >= 65;
    const hatch = ok ? 92 : 40;

    document.getElementById('bs-level').textContent = `${level} / 10`;
    document.getElementById('bs-ppt').textContent = `${ppt} ppt`;
    document.getElementById('bs-o2').textContent = `${o2}%`;
    document.getElementById('bs-hatch').textContent = `${hatch}%`;
    nextBtn.disabled = !ok;
  }

  inflowIn.addEventListener('input', render);
  mixIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('bs-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bs-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
