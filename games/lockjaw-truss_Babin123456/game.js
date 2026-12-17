(() => {
  const torqIn = document.getElementById('lt-torq');
  const clearBtn = document.getElementById('lt-clear-btn');
  const modal = document.getElementById('lt-modal');

  let level = 1;
  let angle = 0;

  function render() {
    const torq = Number(torqIn.value);
    const req = 55 + level * 2;
    const load = Math.min(100, torq * 9 + level * 2);
    document.getElementById('lt-torq-val').textContent = torq;
    document.getElementById('lt-level').textContent = `${level} / 10`;
    document.getElementById('lt-angle').textContent = `${angle} deg`;
    document.getElementById('lt-mast').textContent = `${req} deg`;
    document.getElementById('lt-load').textContent = `${load}%`;
    clearBtn.disabled = angle < req || load > 90;
  }

  torqIn.addEventListener('input', render);
  document.getElementById('lt-raise-btn').addEventListener('click', () => {
    angle = Math.min(85, angle + Number(torqIn.value) * 3);
    render();
  });
  document.getElementById('lt-lower-btn').addEventListener('click', () => {
    angle = Math.max(0, angle - 15);
    render();
  });
  clearBtn.addEventListener('click', () => {
    level = level >= 10 ? 1 : level + 1;
    angle = 0;
    render();
  });
  document.getElementById('lt-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('lt-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
