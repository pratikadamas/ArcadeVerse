(() => {
  const gripBtn = document.getElementById('cg-grip-btn');
  const modal = document.getElementById('cg-modal');

  let level = 1;
  let speed = 0;
  let dist = 0;
  let gripped = false;

  setInterval(() => {
    speed = gripped ? Math.min(12, speed + 1.5) : Math.max(0, speed - 0.8);
    dist += speed * 2;
    if (dist >= 120) {
      level = level >= 10 ? 1 : level + 1;
      dist = 0;
    }
    document.getElementById('cg-level').textContent = `${level} / 10`;
    document.getElementById('cg-speed').textContent = `${speed.toFixed(1)} mph`;
    document.getElementById('cg-dist').textContent = `${Math.round(dist)} m`;
    document.getElementById('cg-grip').textContent = gripped ? 'Locked' : 'Released';
  }, 250);

  function toggleGrip() {
    gripped = !gripped;
    gripBtn.textContent = gripped ? 'Release Cable (Space)' : 'Grip Cable (Space)';
  }

  gripBtn.addEventListener('click', toggleGrip);
  document.getElementById('cg-brake-btn').addEventListener('click', () => { speed = Math.max(0, speed - 4); });
  document.getElementById('cg-restart-btn').addEventListener('click', () => { level = 1; speed = 0; dist = 0; gripped = false; });
  document.getElementById('cg-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cg-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); toggleGrip(); }
    if (e.key === 'b' || e.key === 'B') speed = Math.max(0, speed - 4);
    if (e.key === 'Escape') modal.hidden = true;
  });
})();
