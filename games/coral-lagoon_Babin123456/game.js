(() => {
  const gridEl = document.getElementById('cl-grid');
  const seasonEl = document.getElementById('cl-season');
  const tempEl = document.getElementById('cl-temp');
  const healthEl = document.getElementById('cl-health');
  const apEl = document.getElementById('cl-ap');
  const logEl = document.getElementById('cl-log');
  const modal = document.getElementById('cl-modal');

  let season = 1;
  let baseTemp = 27.2;
  let ap = 3;
  let activeTool = 'channel';
  let sectors = [];

  function initLagoon() {
    season = 1;
    baseTemp = 27.2;
    ap = 3;
    sectors = Array.from({ length: 16 }, (_, i) => ({
      id: i,
      health: 85 + Math.floor(Math.random() * 15),
      algae: 10 + Math.floor(Math.random() * 15),
      tempOffset: (Math.random() - 0.5) * 0.8
    }));
    logEl.textContent = 'Select an intervention and click any reef sector.';
    render();
  }

  function applyTool(idx) {
    if (ap <= 0) {
      logEl.textContent = 'No Action Points left. Advance Season to continue.';
      return;
    }
    const s = sectors[idx];
    if (activeTool === 'channel') {
      s.tempOffset -= 1.2;
      logEl.textContent = `Sector ${idx + 1}: Cooling channel cut (-1.2 C).`;
    } else if (activeTool === 'grazer') {
      s.algae = Math.max(0, s.algae - 25);
      logEl.textContent = `Sector ${idx + 1}: Parrotfish cleared macro-algae.`;
    } else if (activeTool === 'nursery') {
      s.health = Math.min(100, s.health + 20);
      logEl.textContent = `Sector ${idx + 1}: Heat-tolerant coral planted.`;
    }
    ap -= 1;
    render();
  }

  function advanceSeason() {
    if (season >= 10) {
      logEl.textContent = 'All 10 seasons complete! Reset Lagoon to play again.';
      return;
    }
    season += 1;
    baseTemp += 0.45;
    ap = 3;
    sectors.forEach((s) => {
      const t = baseTemp + s.tempOffset;
      if (t > 29.0) s.health = Math.max(0, s.health - Math.round((t - 28.8) * 14));
      if (s.algae > 35) s.health = Math.max(0, s.health - 8);
      s.algae = Math.min(80, s.algae + 8);
    });
    logEl.textContent = `Season ${season}: Summer heatwave raised ambient water to ${baseTemp.toFixed(1)} C.`;
    render();
  }

  function render() {
    gridEl.innerHTML = '';
    let totalHealth = 0;
    sectors.forEach((s, i) => {
      totalHealth += s.health;
      const t = baseTemp + s.tempOffset;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cl-cell';
      btn.style.borderColor = s.health < 40 ? '#f87171' : s.health > 75 ? '#2dd4bf' : '#fbbf24';
      btn.innerHTML = `<strong>Sector ${i + 1}</strong><span>Health: ${s.health}%</span><span>Temp: ${t.toFixed(1)} C</span><span>Algae: ${s.algae}%</span>`;
      btn.addEventListener('click', () => applyTool(i));
      gridEl.appendChild(btn);
    });
    seasonEl.textContent = `${season} / 10`;
    tempEl.textContent = `${baseTemp.toFixed(1)} C`;
    healthEl.textContent = `${Math.round(totalHealth / sectors.length)}%`;
    apEl.textContent = `${ap}`;
  }

  document.querySelectorAll('.cl-tool').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cl-tool').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.tool;
    });
  });

  document.getElementById('cl-next-season').addEventListener('click', advanceSeason);
  document.getElementById('cl-restart-btn').addEventListener('click', initLagoon);
  document.getElementById('cl-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cl-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  initLagoon();
})();
