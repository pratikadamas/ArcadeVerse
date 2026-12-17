(() => {
  const nIn = document.getElementById('vf-n');
  const sIn = document.getElementById('vf-s');
  const eIn = document.getElementById('vf-e');
  const wIn = document.getElementById('vf-w');
  const nextBtn = document.getElementById('vf-next-btn');
  const modal = document.getElementById('vf-modal');

  let level = 1;
  let pumice = 0;

  function render() {
    const n = Number(nIn.value);
    const s = Number(sIn.value);
    const e = Number(eIn.value);
    const w = Number(wIn.value);
    const avg = (n + s + e + w) / 4;
    const skew = Math.abs(n - s) + Math.abs(e - w);
    const flat = Math.max(0, Math.min(100, Math.round((avg / 8) * 100 - skew * 10)));
    const ready = flat >= 85 && pumice >= 100;

    document.getElementById('vf-level').textContent = `${level} / 10`;
    document.getElementById('vf-flat').textContent = `${flat}%`;
    document.getElementById('vf-pumice').textContent = `${pumice}%`;
    document.getElementById('vf-status').textContent = ready ? 'Ready' : skew > 2 ? 'Warped' : 'Slack';
    nextBtn.disabled = !ready;
  }

  [nIn, sIn, eIn, wIn].forEach((el) => el.addEventListener('input', render));
  document.getElementById('vf-burnish-btn').addEventListener('click', () => {
    pumice = Math.min(100, pumice + 25);
    render();
  });
  nextBtn.addEventListener('click', () => {
    level = level >= 10 ? 1 : level + 1;
    pumice = 0;
    render();
  });
  document.getElementById('vf-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('vf-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') modal.hidden = true; });

  render();
})();
