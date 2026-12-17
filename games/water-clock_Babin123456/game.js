(() => {
  const canvas = document.getElementById('wc-canvas');
  const ctx = canvas.getContext('2d');
  const inflowIn = document.getElementById('wc-inflow');
  const levelEl = document.getElementById('wc-level');
  const headEl = document.getElementById('wc-head');
  const floatEl = document.getElementById('wc-float');
  const driftEl = document.getElementById('wc-drift');
  const modal = document.getElementById('wc-modal');

  let level = 1;
  let head = 95;
  let floatPct = 0;
  let silt = 0;
  let drift = 0;

  setInterval(() => {
    const inflow = Number(inflowIn.value);
    document.getElementById('wc-inflow-val').textContent = inflow;
    silt = Math.min(80, silt + 1.2 + level * 0.25);
    const outflow = (head / 100) * (1 - silt / 120) * 5;
    head = Math.max(20, Math.min(100, head + (inflow - outflow) * 1.4));
    floatPct = Math.min(100, floatPct + outflow * 1.2);
    drift += Math.abs(head - 95) * 0.02;

    if (floatPct >= 100) {
      level = level >= 10 ? 1 : level + 1;
      floatPct = 0;
      drift = 0;
    }

    levelEl.textContent = `${level} / 10`;
    headEl.textContent = `${Math.round(head)}%`;
    floatEl.textContent = `${Math.round(floatPct)}%`;
    driftEl.textContent = `${drift.toFixed(1)} s`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0ea5e9';
    const h = (head / 100) * 200;
    ctx.fillRect(140, 260 - h, 180, h);
    ctx.fillStyle = '#38bdf8';
    const fh = (floatPct / 100) * 200;
    ctx.fillRect(440, 260 - fh, 180, fh);
  }, 250);

  document.getElementById('wc-clear-btn').addEventListener('click', () => { silt = 0; });
  document.getElementById('wc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('wc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });
})();
