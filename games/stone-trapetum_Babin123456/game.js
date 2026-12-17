(() => {
  const gapIn = document.getElementById('st-gap');
  const torqIn = document.getElementById('st-torq');
  const pressBtn = document.getElementById('st-press-btn');
  const modal = document.getElementById('st-modal');

  let level = 1;

  function render() {
    const gap = Number(gapIn.value);
    const torq = Number(torqIn.value);
    document.getElementById('st-gap-val').textContent = gap;
    document.getElementById('st-torq-val').textContent = torq;

    const pitSafety = Math.max(0, Math.min(100, Math.round(100 - Math.max(0, 6 - gap) * 22)));
    const yieldPct = Math.max(0, Math.min(100, Math.round((torq / 8) * 100 - Math.abs(gap - 6.5) * 12)));
    const ready = pitSafety >= 85 && yieldPct >= 85;

    document.getElementById('st-level').textContent = `${level} / 10`;
    document.getElementById('st-pit').textContent = `${pitSafety}%`;
    document.getElementById('st-yield').textContent = `${yieldPct}%`;
    document.getElementById('st-grade').textContent = ready ? 'Extra-Virgin' : pitSafety < 70 ? 'Bitter' : 'Standard';
    pressBtn.disabled = !ready;
  }

  gapIn.addEventListener('input', render);
  torqIn.addEventListener('input', render);
  pressBtn.addEventListener('click', () => {
    level = level >= 10 ? 1 : level + 1;
    render();
  });
  document.getElementById('st-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('st-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
