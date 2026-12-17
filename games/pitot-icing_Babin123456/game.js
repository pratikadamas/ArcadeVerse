(() => {
  const levelEl = document.getElementById('pi-level');
  const iasEl = document.getElementById('pi-ias');
  const iceEl = document.getElementById('pi-ice');
  const voltsEl = document.getElementById('pi-volts');
  const tasEl = document.getElementById('pi-tas');
  const oatEl = document.getElementById('pi-oat');
  const progEl = document.getElementById('pi-prog');
  const heatBtn = document.getElementById('pi-heat-btn');
  const modal = document.getElementById('pi-modal');

  let level = 1;
  let tas = 145;
  let ias = 145;
  let ice = 0;
  let volts = 28.0;
  let prog = 0;
  let heatOn = false;

  setInterval(() => {
    if (heatOn) {
      ice = Math.max(0, ice - 12);
      volts = Math.max(22.5, volts - 0.4);
    } else {
      ice = Math.min(100, ice + 4 + level * 0.8);
      volts = Math.min(28.0, volts + 0.5);
    }
    ias = ice > 70 ? ias : tas;
    prog = Math.min(100, prog + 5);
    if (prog >= 100) {
      level = level >= 10 ? 1 : level + 1;
      prog = 0;
    }
    levelEl.textContent = `${level} / 10`;
    iasEl.textContent = `${Math.round(ias)} kt`;
    iceEl.textContent = `${Math.round(ice)}%`;
    voltsEl.textContent = `${volts.toFixed(1)} V`;
    tasEl.textContent = `${Math.round(tas)} kt`;
    oatEl.textContent = `${-6 - level} C`;
    progEl.textContent = `${prog}%`;
  }, 600);

  heatBtn.addEventListener('click', () => {
    heatOn = !heatOn;
    heatBtn.textContent = heatOn ? 'Pitot Heat: On' : 'Pitot Heat: Off';
  });
  document.getElementById('pi-pitch-down').addEventListener('click', () => { tas = Math.min(190, tas + 8); });
  document.getElementById('pi-pitch-up').addEventListener('click', () => { tas = Math.max(95, tas - 8); });
  document.getElementById('pi-restart-btn').addEventListener('click', () => { ice = 0; prog = 0; volts = 28.0; });
  document.getElementById('pi-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('pi-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });
})();
