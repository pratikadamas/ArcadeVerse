(() => {
  const levelEl = document.getElementById('sb-level');
  const depthEl = document.getElementById('sb-depth');
  const airEl = document.getElementById('sb-air');
  const winchEl = document.getElementById('sb-winch');
  const modal = document.getElementById('sb-modal');

  let level = 1;
  let depth = 12;
  let air = 80;
  let winch = 0;

  function render() {
    levelEl.textContent = `${level} / 10`;
    depthEl.textContent = `${depth} m`;
    airEl.textContent = `${Math.round(air)}%`;
    winchEl.textContent = `${winch}%`;
  }

  document.getElementById('sb-pump-btn').addEventListener('click', () => {
    air = Math.min(100, air + 18);
    render();
  });
  document.getElementById('sb-lower-btn').addEventListener('click', () => {
    depth = Math.min(40, depth + 6);
    air = Math.max(15, air - 12);
    render();
  });
  document.getElementById('sb-bleed-btn').addEventListener('click', () => {
    air = Math.max(20, air - 8);
    render();
  });
  document.getElementById('sb-hoist-btn').addEventListener('click', () => {
    if (air >= 40) {
      winch += 25;
      if (winch >= 100) {
        level = level >= 10 ? 1 : level + 1;
        winch = 0;
        depth = 12;
      }
    }
    render();
  });

  document.getElementById('sb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
