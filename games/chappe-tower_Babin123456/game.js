(() => {
  const regIn = document.getElementById('ct-reg');
  const leftIn = document.getElementById('ct-left');
  const rightIn = document.getElementById('ct-right');
  const modal = document.getElementById('ct-modal');

  const dispatches = [
    [45, 90, 0], [90, 45, 135], [0, 135, 45], [135, 0, 90], [45, 45, 90],
    [90, 135, 0], [0, 45, 135], [135, 90, 45], [45, 135, 90], [90, 0, 45]
  ];
  let idx = 0;
  let score = 0;

  function render() {
    const t = dispatches[idx];
    document.getElementById('ct-level').textContent = `${idx + 1} / 10`;
    document.getElementById('ct-target').textContent = `${t[0]} / ${t[1]} / ${t[2]}`;
    document.getElementById('ct-cur').textContent = `${regIn.value} / ${leftIn.value} / ${rightIn.value}`;
    document.getElementById('ct-score').textContent = `${score}`;
  }

  [regIn, leftIn, rightIn].forEach((el) => el.addEventListener('input', render));
  document.getElementById('ct-send-btn').addEventListener('click', () => {
    const t = dispatches[idx];
    if (Number(regIn.value) === t[0] && Number(leftIn.value) === t[1] && Number(rightIn.value) === t[2]) {
      score += 100 * (idx + 1);
      idx = (idx + 1) % dispatches.length;
    }
    render();
  });
  document.getElementById('ct-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ct-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
