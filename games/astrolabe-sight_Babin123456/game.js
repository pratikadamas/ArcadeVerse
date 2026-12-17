(() => {
  const altIn = document.getElementById('as-alt');
  const reteIn = document.getElementById('as-rete');
  const nextBtn = document.getElementById('as-next-btn');
  const modal = document.getElementById('as-modal');

  const charts = [
    { alt: 42, rete: 120 }, { alt: 58, rete: 210 }, { alt: 35, rete: 60 }, { alt: 64, rete: 300 },
    { alt: 28, rete: 150 }, { alt: 50, rete: 270 }, { alt: 72, rete: 90 }, { alt: 39, rete: 180 },
    { alt: 61, rete: 330 }, { alt: 46, rete: 40 }
  ];
  let idx = 0;

  function render() {
    const c = charts[idx];
    const alt = Number(altIn.value);
    const rete = Number(reteIn.value);
    document.getElementById('as-alt-val').textContent = alt;
    document.getElementById('as-rete-val').textContent = rete;
    document.getElementById('as-level').textContent = `${idx + 1} / 10`;
    document.getElementById('as-talt').textContent = `${c.alt} deg`;
    document.getElementById('as-trete').textContent = `${c.rete} deg`;

    const err = Math.abs(alt - c.alt) * 2 + Math.abs(rete - c.rete) * 0.5;
    const match = Math.max(0, Math.min(100, Math.round(100 - err)));
    document.getElementById('as-match').textContent = `${match}%`;
    nextBtn.disabled = match < 95;
  }

  altIn.addEventListener('input', render);
  reteIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { idx = (idx + 1) % charts.length; render(); });
  document.getElementById('as-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('as-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
