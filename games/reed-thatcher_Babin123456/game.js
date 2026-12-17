(() => {
  const canvas = document.getElementById('rt-canvas');
  const ctx = canvas.getContext('2d');
  const pitchIn = document.getElementById('rt-pitch');
  const ovIn = document.getElementById('rt-ov');
  const rodIn = document.getElementById('rt-rod');
  const modal = document.getElementById('rt-modal');

  let level = 1;
  let leaks = 0;

  function render() {
    const pitch = Number(pitchIn.value);
    const ov = Number(ovIn.value);
    const rod = Number(rodIn.value);
    document.getElementById('rt-pitch-val').textContent = `${pitch} deg`;
    document.getElementById('rt-ov-val').textContent = ov;
    document.getElementById('rt-rod-val').textContent = rod;
    document.getElementById('rt-level').textContent = `${level} / 10`;

    const shed = Math.max(0, Math.min(100, Math.round((pitch / 50) * 40 + (ov / 22) * 35 + (rod / 8) * 25)));
    document.getElementById('rt-shed').textContent = `${shed}%`;
    document.getElementById('rt-leaks').textContent = `${leaks}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ridgeY = 260 - Math.tan((pitch * Math.PI) / 180) * 160;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(180, 260);
    ctx.lineTo(380, Math.max(40, ridgeY));
    ctx.lineTo(580, 260);
    ctx.stroke();
  }

  [pitchIn, ovIn, rodIn].forEach((el) => el.addEventListener('input', render));
  document.getElementById('rt-storm-btn').addEventListener('click', () => {
    const pitch = Number(pitchIn.value);
    const ov = Number(ovIn.value);
    const rod = Number(rodIn.value);
    if (pitch >= 45 && ov >= 18 && rod >= 6) {
      level = level >= 10 ? 1 : level + 1;
    } else {
      leaks += 1;
    }
    render();
  });
  document.getElementById('rt-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('rt-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();
