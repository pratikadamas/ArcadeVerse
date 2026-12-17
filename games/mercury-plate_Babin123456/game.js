(() => {
  const levelEl = document.getElementById('mp-level');
  const stageEl = document.getElementById('mp-stage');
  const toneEl = document.getElementById('mp-tone');
  const contrastEl = document.getElementById('mp-contrast');
  const plateEl = document.getElementById('mp-plate');
  const modal = document.getElementById('mp-modal');

  const tones = [
    { name: 'Silver', color: '#cbd5e1', score: 20 },
    { name: 'Golden', color: '#fcd34d', score: 65 },
    { name: 'Rose-Gold', color: '#f59e0b', score: 98 },
    { name: 'Violet', color: '#a855f7', score: 50 }
  ];

  let level = 1;
  let toneIdx = 0;

  setInterval(() => {
    toneIdx = (toneIdx + 1) % tones.length;
    const t = tones[toneIdx];
    plateEl.style.background = t.color;
    toneEl.textContent = t.name;
    levelEl.textContent = `${level} / 10`;
  }, 900);

  document.getElementById('mp-step-btn').addEventListener('click', () => {
    const t = tones[toneIdx];
    contrastEl.textContent = `${t.score}%`;
    stageEl.textContent = t.score >= 90 ? 'Developed' : 'Solarized';
    level = level >= 10 ? 1 : level + 1;
    levelEl.textContent = `${level} / 10`;
  });

  document.getElementById('mp-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('mp-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });
})();
