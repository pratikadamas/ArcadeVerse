(() => {
  const posIn = document.getElementById('kb-pos');
  const modal = document.getElementById('kb-modal');
  const targets = [440, 290, 330, 520, 390, 490, 260, 580, 350, 620];
  let idx = 0;
  let score = 0;

  function render() {
    document.getElementById('kb-pos-val').textContent = posIn.value;
    document.getElementById('kb-level').textContent = `${idx + 1} / 10`;
    document.getElementById('kb-target').textContent = `${targets[idx]} Hz`;
    document.getElementById('kb-cur').textContent = `${posIn.value} Hz`;
    document.getElementById('kb-score').textContent = `${score}`;
  }

  function pluck() {
    if (Math.abs(Number(posIn.value) - targets[idx]) <= 10) {
      score += 100 * (idx + 1);
      idx = (idx + 1) % targets.length;
    }
    render();
  }

  posIn.addEventListener('input', render);
  document.getElementById('kb-pluck-btn').addEventListener('click', pluck);
  document.getElementById('kb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('kb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); pluck(); }
    if (e.key === 'Escape') modal.hidden = true;
  });

  render();
})();
