(() => {
  const dropIn = document.getElementById('tp-drop');
  const modal = document.getElementById('tp-modal');

  let level = 1;
  let bearing = 0;
  let dmg = 0;

  function render() {
    document.getElementById('tp-drop-val').textContent = dropIn.value;
    document.getElementById('tp-level').textContent = `${level} / 10`;
    document.getElementById('tp-bear').textContent = `${bearing}%`;
    document.getElementById('tp-dmg').textContent = `${dmg}%`;
    document.getElementById('tp-def').textContent = bearing >= 100 ? 'Safe' : 'Unsafe';
  }

  function strike() {
    const h = Number(dropIn.value);
    bearing = Math.min(100, bearing + h * 4);
    if (h > 6) dmg = Math.min(100, dmg + 12);
    if (bearing >= 100) {
      level = level >= 10 ? 1 : level + 1;
      bearing = 0;
      dmg = 0;
    }
    render();
  }

  dropIn.addEventListener('input', render);
  document.getElementById('tp-drop-btn').addEventListener('click', strike);
  document.getElementById('tp-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('tp-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); strike(); }
    if (e.key === 'Escape') modal.hidden = true;
  });

  render();
})();
