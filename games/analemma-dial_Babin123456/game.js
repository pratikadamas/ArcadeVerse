(() => {
  const latIn = document.getElementById('ad-lat');
  const offIn = document.getElementById('ad-off');
  const nextBtn = document.getElementById('ad-next-btn');
  const modal = document.getElementById('ad-modal');

  const puzzles = [
    { lat: 48, eot: 6 }, { lat: 51, eot: -12 }, { lat: 35, eot: 14 }, { lat: 60, eot: -4 },
    { lat: 23, eot: 9 }, { lat: 42, eot: -15 }, { lat: 55, eot: 3 }, { lat: 15, eot: -8 },
    { lat: 66, eot: 11 }, { lat: 30, eot: -2 }
  ];
  let idx = 0;

  function update() {
    const p = puzzles[idx];
    const lat = Number(latIn.value);
    const off = Number(offIn.value);
    document.getElementById('ad-lat-val').textContent = lat;
    document.getElementById('ad-off-val').textContent = off;
    document.getElementById('ad-level').textContent = `${idx + 1} / 10`;
    document.getElementById('ad-tlat').textContent = `${p.lat} deg`;
    document.getElementById('ad-eot').textContent = `${p.eot >= 0 ? '+' : ''}${p.eot} min`;

    const err = Math.abs(lat - p.lat) * 2 + Math.abs(off - p.eot) * 3;
    const align = Math.max(0, Math.min(100, Math.round(100 - err)));
    document.getElementById('ad-align').textContent = `${align}%`;
    nextBtn.disabled = align < 95;
  }

  latIn.addEventListener('input', update);
  offIn.addEventListener('input', update);
  nextBtn.addEventListener('click', () => {
    idx = (idx + 1) % puzzles.length;
    update();
  });
  document.getElementById('ad-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ad-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  update();
})();
