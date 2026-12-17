(() => {
  const presIn = document.getElementById('ps-pres');
  const modal = document.getElementById('ps-modal');

  let level = 1;
  let seat = 0;
  let thick = 100;

  function render() {
    document.getElementById('ps-pres-val').textContent = presIn.value;
    document.getElementById('ps-level').textContent = `${level} / 10`;
    document.getElementById('ps-seat').textContent = `${seat}%`;
    document.getElementById('ps-thick').textContent = `${thick}%`;
    document.getElementById('ps-risk').textContent = Number(presIn.value) > 7 ? 'Tear Risk' : 'Low';
  }

  function sweep() {
    const p = Number(presIn.value);
    seat = Math.min(100, seat + p * 4);
    thick = Math.max(40, thick - (p > 7 ? 12 : 4));
    if (seat >= 100) {
      level = level >= 10 ? 1 : level + 1;
      seat = 0;
      thick = 100;
    }
    render();
  }

  presIn.addEventListener('input', render);
  document.getElementById('ps-sweep-btn').addEventListener('click', sweep);
  document.getElementById('ps-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ps-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); sweep(); }
    if (e.key === 'Escape') modal.hidden = true;
  });

  render();
})();
