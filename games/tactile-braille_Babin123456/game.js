(() => {
  const cellEl = document.getElementById('tb-cell');
  const modal = document.getElementById('tb-modal');
  const alphabet = [
    { ch: 'A', dots: [1, 0, 0, 0, 0, 0] },
    { ch: 'B', dots: [1, 1, 0, 0, 0, 0] },
    { ch: 'C', dots: [1, 0, 0, 1, 0, 0] },
    { ch: 'D', dots: [1, 0, 0, 1, 1, 0] },
    { ch: 'E', dots: [1, 0, 0, 0, 1, 0] },
    { ch: 'F', dots: [1, 1, 0, 1, 0, 0] },
    { ch: 'G', dots: [1, 1, 0, 1, 1, 0] },
    { ch: 'H', dots: [1, 1, 0, 0, 1, 0] },
    { ch: 'I', dots: [0, 1, 0, 1, 0, 0] },
    { ch: 'J', dots: [0, 1, 0, 1, 1, 0] }
  ];

  let idx = 0;
  let score = 0;
  let state = [0, 0, 0, 0, 0, 0];

  function render() {
    cellEl.innerHTML = '';
    [0, 3, 1, 4, 2, 5].forEach((dotIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tb-dot' + (state[dotIdx] ? ' active' : '');
      btn.textContent = String(dotIdx + 1);
      btn.addEventListener('click', () => {
        state[dotIdx] = state[dotIdx] ? 0 : 1;
        render();
      });
      cellEl.appendChild(btn);
    });
    document.getElementById('tb-level').textContent = `${idx + 1} / 10`;
    document.getElementById('tb-target').textContent = alphabet[idx].ch;
    document.getElementById('tb-dots-count').textContent = String(state.filter(Boolean).length);
    document.getElementById('tb-score').textContent = String(score);
  }

  document.getElementById('tb-check-btn').addEventListener('click', () => {
    const target = alphabet[idx].dots;
    if (target.every((v, i) => v === state[i])) {
      score += 100 * (idx + 1);
      idx = (idx + 1) % alphabet.length;
      state = [0, 0, 0, 0, 0, 0];
    }
    render();
  });
  document.getElementById('tb-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('tb-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
