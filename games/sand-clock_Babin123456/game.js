(() => {
  const orifIn = document.getElementById('sc-orif');
  const gritIn = document.getElementById('sc-grit');
  const nextBtn = document.getElementById('sc-next-btn');
  const modal = document.getElementById('sc-modal');

  const targets = [60, 45, 75, 50, 80, 55, 70, 40, 65, 90];
  let idx = 0;

  function render() {
    const orif = Number(orifIn.value);
    const grit = Number(gritIn.value);
    document.getElementById('sc-orif-val').textContent = orif;
    document.getElementById('sc-grit-val').textContent = grit;

    const jammed = orif < grit * 3;
    const flow = jammed ? 999 : Math.round(240 / Math.max(1, orif - grit));
    const target = targets[idx];
    const ok = !jammed && Math.abs(flow - target) <= 3;

    document.getElementById('sc-level').textContent = `${idx + 1} / 10`;
    document.getElementById('sc-target').textContent = `${target} s`;
    document.getElementById('sc-flow').textContent = jammed ? 'Jammed' : `${flow} s`;
    document.getElementById('sc-arch').textContent = jammed ? 'Arch Jam!' : 'Clear';
    nextBtn.disabled = !ok;
  }

  orifIn.addEventListener('input', render);
  gritIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { idx = (idx + 1) % targets.length; render(); });
  document.getElementById('sc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('sc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
