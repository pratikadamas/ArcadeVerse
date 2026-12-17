(() => {
  const lIn = document.getElementById('kd-l');
  const rIn = document.getElementById('kd-r');
  const sparkBtn = document.getElementById('kd-spark-btn');
  const modal = document.getElementById('kd-modal');

  let level = 1;
  let kv = 0;
  let arcs = 0;

  setInterval(() => {
    const l = Number(lIn.value);
    const r = Number(rIn.value);
    document.getElementById('kd-l-val').textContent = l;
    document.getElementById('kd-r-val').textContent = r;
    const balance = 1 - Math.abs(l - r) / 10;
    kv = Math.min(20, kv + ((l + r) * 0.12 * balance));
    const target = 10 + level * 0.8;

    document.getElementById('kd-level').textContent = `${level} / 10`;
    document.getElementById('kd-kv').textContent = `${kv.toFixed(1)} kV`;
    document.getElementById('kd-gap').textContent = `${target.toFixed(1)} kV`;
    document.getElementById('kd-arcs').textContent = `${arcs}`;
    sparkBtn.disabled = kv < target;
  }, 300);

  sparkBtn.addEventListener('click', () => {
    arcs += 1;
    kv = 0;
    level = level >= 10 ? 1 : level + 1;
  });
  document.getElementById('kd-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('kd-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });
})();
