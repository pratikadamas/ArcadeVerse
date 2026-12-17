(() => {
  const holesEl = document.getElementById('sr-holes');
  const jetIn = document.getElementById('sr-jet');
  const levelEl = document.getElementById('sr-level');
  const targetEl = document.getElementById('sr-target');
  const regEl = document.getElementById('sr-reg');
  const scoreEl = document.getElementById('sr-score');
  const modal = document.getElementById('sr-modal');

  let level = 1;
  let score = 0;
  let holes = [true, true, true, false, false, false, false];
  let targetClosed = 3;
  let targetKan = false;

  function pickTarget() {
    targetClosed = 1 + Math.floor(Math.random() * 6);
    targetKan = Math.random() > 0.5;
    targetEl.textContent = `${targetKan ? 'Kan' : 'Ryo'}-${targetClosed}`;
  }

  function render() {
    holesEl.innerHTML = '';
    holes.forEach((closed, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sr-hole' + (closed ? ' closed' : '');
      btn.textContent = String(i + 1);
      btn.addEventListener('click', () => {
        holes[i] = !holes[i];
        render();
      });
      holesEl.appendChild(btn);
    });
    const jet = Number(jetIn.value);
    document.getElementById('sr-jet-val').textContent = `${jet}%`;
    regEl.textContent = jet >= 60 ? 'Kan (High)' : 'Ryo (Low)';
    levelEl.textContent = `${level} / 10`;
    scoreEl.textContent = `${score}`;
  }

  function blow() {
    const closedCount = holes.filter(Boolean).length;
    const isKan = Number(jetIn.value) >= 60;
    if (closedCount === targetClosed && isKan === targetKan) {
      score += 100 * level;
      level = level >= 10 ? 1 : level + 1;
      pickTarget();
    }
    render();
  }

  jetIn.addEventListener('input', render);
  document.getElementById('sr-blow-btn').addEventListener('click', blow);
  document.getElementById('sr-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sr-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); blow(); }
    if (e.key === 'Escape') modal.hidden = true;
  });

  pickTarget();
  render();
})();
