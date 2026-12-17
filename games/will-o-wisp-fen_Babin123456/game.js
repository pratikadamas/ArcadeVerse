(() => {
  const levelEl = document.getElementById('wf-level');
  const oilEl = document.getElementById('wf-oil');
  const posEl = document.getElementById('wf-pos');
  const wispEl = document.getElementById('wf-wisp');
  const flareBtn = document.getElementById('wf-flare-btn');
  const modal = document.getElementById('wf-modal');

  let level = 1;
  let oil = 100;
  let pos = 0;
  let flare = false;
  let wispNear = false;

  function render() {
    levelEl.textContent = `${level} / 10`;
    oilEl.textContent = `${Math.round(oil)}%`;
    posEl.textContent = `${pos} / 8`;
    wispEl.textContent = wispNear ? (flare ? 'Repelled' : 'Lurking!') : 'Safe';
  }

  flareBtn.addEventListener('click', () => {
    flare = !flare;
    flareBtn.textContent = flare ? 'Lantern: Flare' : 'Lantern: Shutter';
    render();
  });

  document.getElementById('wf-step-btn').addEventListener('click', () => {
    if (flare) oil = Math.max(0, oil - 14);
    if (wispNear && !flare) {
      pos = Math.max(0, pos - 1);
    } else {
      pos += 1;
    }
    wispNear = Math.random() < 0.45;
    if (pos >= 8) {
      level = level >= 10 ? 1 : level + 1;
      pos = 0;
      oil = 100;
    }
    render();
  });

  document.getElementById('wf-restart-btn').addEventListener('click', () => { pos = 0; oil = 100; render(); });
  document.getElementById('wf-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('wf-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
