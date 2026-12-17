(() => {
  const levelEl = document.getElementById('ge-level');
  const pressEl = document.getElementById('ge-press');
  const flowEl = document.getElementById('ge-flow');
  const damEl = document.getElementById('ge-dam');
  const modal = document.getElementById('ge-modal');

  let level = 1;
  let pressure = 35;
  let flow = 20;
  let dam = 100;

  function render() {
    levelEl.textContent = `${level} / 10`;
    pressEl.textContent = `${Math.round(pressure)}%`;
    flowEl.textContent = `${flow} m3/s`;
    damEl.textContent = `${dam}%`;
  }

  document.getElementById('ge-spill-btn').addEventListener('click', () => {
    flow = Math.min(120, flow + 15);
    pressure = Math.max(10, pressure - 14);
    render();
  });
  document.getElementById('ge-vent-btn').addEventListener('click', () => {
    pressure = Math.max(10, pressure - 18);
    render();
  });
  document.getElementById('ge-brace-btn').addEventListener('click', () => {
    dam = Math.min(100, dam + 15);
    render();
  });
  document.getElementById('ge-next-btn').addEventListener('click', () => {
    pressure = Math.min(100, pressure + 16 + level * 2);
    if (pressure > 85) dam = Math.max(0, dam - 20);
    level = level >= 10 ? 1 : level + 1;
    render();
  });

  document.getElementById('ge-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ge-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
