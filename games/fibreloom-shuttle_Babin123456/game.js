(() => {
  const shaftsEl = document.getElementById('fl-shafts');
  const levelEl = document.getElementById('fl-level');
  const wovenEl = document.getElementById('fl-woven');
  const stressEl = document.getElementById('fl-stress');
  const snapsEl = document.getElementById('fl-snaps');
  const modal = document.getElementById('fl-modal');

  let level = 1;
  let woven = 0;
  let snaps = 0;
  let shafts = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, lifted: i % 2 === 0, stress: 10 }));

  function render() {
    shaftsEl.innerHTML = '';
    let peak = 0;
    shafts.forEach((s) => {
      if (s.stress > peak) peak = s.stress;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fl-shaft' + (s.lifted ? ' lifted' : '');
      btn.innerHTML = `<strong>Shaft ${s.id}</strong><div>${s.lifted ? 'UP' : 'DOWN'} | ${s.stress}%</div>`;
      btn.addEventListener('click', () => {
        s.lifted = !s.lifted;
        render();
      });
      shaftsEl.appendChild(btn);
    });
    levelEl.textContent = `${level} / 10`;
    wovenEl.textContent = `${woven} / 12`;
    stressEl.textContent = `${peak}%`;
    snapsEl.textContent = `${snaps}`;
  }

  document.getElementById('fl-pick-btn').addEventListener('click', () => {
    shafts.forEach((s) => {
      if (s.lifted) s.stress = Math.min(100, s.stress + 14 + level);
      else s.stress = Math.max(0, s.stress - 10);
      if (s.stress >= 100) {
        snaps += 1;
        s.stress = 20;
      }
    });
    woven += 1;
    if (woven >= 12) {
      level = level >= 10 ? 1 : level + 1;
      woven = 0;
    }
    render();
  });

  document.getElementById('fl-relax-btn').addEventListener('click', () => {
    shafts.forEach((s) => { s.stress = Math.max(0, s.stress - 18); });
    render();
  });

  document.getElementById('fl-restart-btn').addEventListener('click', () => {
    woven = 0; snaps = 0;
    shafts.forEach((s, i) => { s.lifted = i % 2 === 0; s.stress = 10; });
    render();
  });

  document.getElementById('fl-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('fl-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
