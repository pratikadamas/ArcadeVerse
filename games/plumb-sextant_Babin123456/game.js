(() => {
  const drumIn = document.getElementById('ps-drum');
  const dipIn = document.getElementById('ps-dip');
  const fixBtn = document.getElementById('ps-fix-btn');
  const modal = document.getElementById('ps-modal');

  const targets = [42.5, 58.0, 31.5, 64.0, 27.5, 51.0, 68.5, 39.0, 47.5, 55.0];
  let idx = 0;

  function render() {
    const drum = Number(drumIn.value);
    const dip = Number(dipIn.value);
    const cho = drum + dip;
    const tho = targets[idx];
    const acc = Math.max(0, Math.min(100, Math.round(100 - Math.abs(cho - tho) * 6)));

    document.getElementById('ps-drum-val').textContent = drum.toFixed(1);
    document.getElementById('ps-dip-val').textContent = dip.toFixed(1);
    document.getElementById('ps-level').textContent = `${idx + 1} / 10`;
    document.getElementById('ps-tho').textContent = `${tho.toFixed(1)} deg`;
    document.getElementById('ps-cho').textContent = `${cho.toFixed(1)} deg`;
    document.getElementById('ps-acc').textContent = `${acc}%`;
    fixBtn.disabled = acc < 95;
  }

  drumIn.addEventListener('input', render);
  dipIn.addEventListener('input', render);
  fixBtn.addEventListener('click', () => { idx = (idx + 1) % targets.length; render(); });
  document.getElementById('ps-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ps-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
