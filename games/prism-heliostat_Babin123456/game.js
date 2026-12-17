(() => {
  const mirIn = document.getElementById('ph-mir');
  const nextBtn = document.getElementById('ph-next-btn');
  const modal = document.getElementById('ph-modal');

  const sunAngles = [60, 84, 48, 110, 72, 130, 96, 54, 140, 104];
  let idx = 0;

  function render() {
    const sun = sunAngles[idx];
    const target = sun / 2;
    const mir = Number(mirIn.value);
    const flux = Math.max(0, Math.min(100, Math.round(100 - Math.abs(mir - target) * 3)));

    document.getElementById('ph-mir-val').textContent = mir;
    document.getElementById('ph-level').textContent = `${idx + 1} / 10`;
    document.getElementById('ph-sun').textContent = `${sun} deg`;
    document.getElementById('ph-norm').textContent = `${target} deg`;
    document.getElementById('ph-flux').textContent = `${flux}%`;
    nextBtn.disabled = flux < 90;
  }

  mirIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { idx = (idx + 1) % sunAngles.length; render(); });
  document.getElementById('ph-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ph-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
