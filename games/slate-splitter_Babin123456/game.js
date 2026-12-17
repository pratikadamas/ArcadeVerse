(() => {
  const angIn = document.getElementById('ss-ang');
  const impIn = document.getElementById('ss-imp');
  const splitBtn = document.getElementById('ss-split-btn');
  const modal = document.getElementById('ss-modal');

  const dips = [15, -10, 22, -18, 8, -25, 12, -14, 20, -6];
  let idx = 0;

  function render() {
    const dip = dips[idx];
    const ang = Number(angIn.value);
    const imp = Number(impIn.value);
    document.getElementById('ss-ang-val').textContent = ang;
    document.getElementById('ss-imp-val').textContent = imp;
    document.getElementById('ss-level').textContent = `${idx + 1} / 10`;
    document.getElementById('ss-dip').textContent = `${dip} deg`;

    const yld = Math.max(0, Math.min(100, Math.round(100 - Math.abs(ang - dip) * 4 - Math.abs(imp - 6) * 8)));
    const ok = yld >= 85;
    document.getElementById('ss-yield').textContent = `${yld}%`;
    document.getElementById('ss-status').textContent = ok ? 'True Cleave' : 'Misaligned';
    splitBtn.disabled = !ok;
  }

  angIn.addEventListener('input', render);
  impIn.addEventListener('input', render);
  splitBtn.addEventListener('click', () => { idx = (idx + 1) % dips.length; render(); });
  document.getElementById('ss-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ss-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
