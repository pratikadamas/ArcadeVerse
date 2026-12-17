(() => {
  const topIn = document.getElementById('qp-top');
  const botIn = document.getElementById('qp-bot');
  const leftIn = document.getElementById('qp-left');
  const rightIn = document.getElementById('qp-right');
  const formEl = document.getElementById('qp-form');
  const levelEl = document.getElementById('qp-level');
  const shearEl = document.getElementById('qp-shear');
  const skewEl = document.getElementById('qp-skew');
  const statusEl = document.getElementById('qp-status');
  const nextBtn = document.getElementById('qp-next-btn');
  const modal = document.getElementById('qp-modal');

  let level = 1;
  const targets = [7, 8, 6, 9, 7, 8, 9, 7, 8, 9];

  function update() {
    const t = Number(topIn.value);
    const b = Number(botIn.value);
    const l = Number(leftIn.value);
    const r = Number(rightIn.value);
    document.getElementById('qp-t-val').textContent = t;
    document.getElementById('qp-b-val').textContent = b;
    document.getElementById('qp-l-val').textContent = l;
    document.getElementById('qp-r-val').textContent = r;

    const target = targets[level - 1];
    const avg = (t + b + l + r) / 4;
    const shear = Math.max(0, Math.min(100, Math.round((avg / target) * 100)));
    const skew = Math.abs(t - b) * 0.6 + Math.abs(l - r) * 0.6;
    const locked = shear >= 85 && skew <= 1.0;

    levelEl.textContent = `${level} / 10`;
    shearEl.textContent = `${shear}%`;
    skewEl.textContent = `${skew.toFixed(1)} deg`;
    statusEl.textContent = locked ? 'Locked' : skew > 1.0 ? 'Skewed' : 'Loose';
    formEl.style.transform = `rotate(${((t - b) - (l - r)) * 0.6}deg)`;
    nextBtn.disabled = !locked;
  }

  [topIn, botIn, leftIn, rightIn].forEach((el) => el.addEventListener('input', update));
  nextBtn.addEventListener('click', () => {
    level = level >= 10 ? 1 : level + 1;
    topIn.value = 2; botIn.value = 2; leftIn.value = 2; rightIn.value = 2;
    update();
  });
  document.getElementById('qp-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('qp-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  update();
})();
