(() => {
  const gridEl = document.getElementById('sh-grid');
  const modal = document.getElementById('sh-modal');

  let level = 1;
  let count = 0;
  let grade = 100;
  let blooms = [];

  function initPlot() {
    count = 0;
    blooms = Array.from({ length: 12 }, (_, i) => ({ id: i, plucked: false }));
    render();
  }

  function render() {
    gridEl.innerHTML = '';
    blooms.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sh-bloom' + (b.plucked ? ' plucked' : '');
      btn.textContent = b.plucked ? 'Plucked' : 'Crocus';
      btn.addEventListener('click', () => {
        if (b.plucked) return;
        b.plucked = true;
        count += 1;
        if (count >= 12) {
          level = level >= 10 ? 1 : level + 1;
          initPlot();
          return;
        }
        render();
      });
      gridEl.appendChild(btn);
    });
    document.getElementById('sh-level').textContent = `${level} / 10`;
    document.getElementById('sh-count').textContent = `${count} / 12`;
    document.getElementById('sh-grade').textContent = `${grade}%`;
  }

  document.getElementById('sh-restart-btn').addEventListener('click', initPlot);
  document.getElementById('sh-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sh-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  initPlot();
})();
