(() => {
  const gridEl = document.getElementById('am-grid');
  const levelEl = document.getElementById('am-level');
  const clearedEl = document.getElementById('am-cleared');
  const stressEl = document.getElementById('am-stress');
  const heatEl = document.getElementById('am-heat');
  const uvBtn = document.getElementById('am-uv-btn');
  const nextBtn = document.getElementById('am-next-btn');
  const modal = document.getElementById('am-modal');

  let level = 1;
  let uvOn = false;
  let highHeat = false;
  let stress = 0;
  let cells = [];

  function initNodule(lvl) {
    level = lvl;
    stress = 0;
    nextBtn.disabled = true;
    cells = Array.from({ length: 24 }, (_, i) => {
      const isInclusion = i === 9 || i === 10 || i === 14 || i === 15;
      const isCrack = !isInclusion && Math.random() < Math.min(0.35, 0.12 + lvl * 0.02);
      return { id: i, isInclusion, isCrack, cleared: false };
    });
    render();
  }

  function carveCell(idx) {
    const c = cells[idx];
    if (c.cleared || stress >= 100) return;
    if (c.isCrack) {
      stress = Math.min(100, stress + (highHeat ? 45 : 25));
      c.cleared = true;
    } else {
      c.cleared = true;
      if (highHeat) stress = Math.min(100, stress + 5);
    }
    render();
  }

  function render() {
    gridEl.innerHTML = '';
    const safeTotal = cells.filter((c) => !c.isCrack).length;
    const safeCleared = cells.filter((c) => !c.isCrack && c.cleared).length;
    const pct = Math.round((safeCleared / safeTotal) * 100);

    cells.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'am-cell';
      if (c.cleared) {
        btn.classList.add('cleared');
        if (c.isInclusion) {
          btn.classList.add('inclusion');
          btn.textContent = 'IN';
        }
      }
      if (uvOn && c.isCrack) btn.classList.add('uv-crack');
      btn.addEventListener('click', () => carveCell(i));
      gridEl.appendChild(btn);
    });

    levelEl.textContent = `${level} / 10`;
    clearedEl.textContent = `${pct}%`;
    stressEl.textContent = `${stress}%`;
    heatEl.textContent = highHeat ? 'Med' : 'Low';
    nextBtn.disabled = pct < 100 || stress >= 100;
  }

  uvBtn.addEventListener('click', () => {
    uvOn = !uvOn;
    uvBtn.textContent = uvOn ? 'UV Lamp: On' : 'UV Lamp: Off';
    render();
  });
  document.getElementById('am-heat-btn').addEventListener('click', () => {
    highHeat = !highHeat;
    render();
  });
  document.getElementById('am-restart-btn').addEventListener('click', () => initNodule(level));
  nextBtn.addEventListener('click', () => initNodule(level >= 10 ? 1 : level + 1));
  document.getElementById('am-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('am-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  initNodule(1);
})();
