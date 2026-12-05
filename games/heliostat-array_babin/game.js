'use strict';

(() => {
  const canvas = document.getElementById('ha-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudTemp = document.getElementById('hud-temp');
  const hudTime = document.getElementById('hud-time');
  const banner = document.getElementById('ha-banner');
  const modal = document.getElementById('ha-modal');
  const inTrim = document.getElementById('in-trim');

  let lvlIdx = 0;
  let temp = 560;
  let timeLeft = 35;
  let elapsed = 0;
  let finished = false;
  const mirrors = [140, 230, 320, 520, 610, 700];

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    temp = 560;
    timeLeft = 35;
    elapsed = 0;
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;
    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);

    const sunAngle = Math.sin(elapsed * (0.4 + lvlIdx * 0.05)) * 30;
    const trim = parseFloat(inTrim.value);
    document.getElementById('val-trim').textContent = `${Math.round(trim)} deg`;

    const err = Math.abs(trim - sunAngle);
    const eff = Math.max(0, 1 - err / 25);
    const cloud = Math.sin(elapsed * 1.1) > 0.5 ? 0.55 : 1.0;

    const heatIn = eff * cloud * 48;
    const heatLoss = 24;
    temp += (heatIn - heatLoss) * dt;

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudTemp.textContent = `${Math.round(temp)} C`;
    hudTime.textContent = `${Math.ceil(timeLeft)}s`;

    if (temp > 700 || temp < 420) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">${temp > 700 ? 'Slag Meltdown!' : 'Salt Frozen!'}</div><div style="font-size:0.95rem;color:#fefce8">Click Reset</div>`;
      banner.classList.remove('hidden');
    } else if (timeLeft <= 0) {
      finished = true;
      banner.innerHTML = `<div>Grid Shift ${lvlIdx + 1} Complete!</div><div style="font-size:0.95rem;color:#fefce8">Click Next Shift</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Receiver Tower
    ctx.fillStyle = '#475569';
    ctx.fillRect(405, 160, 30, 240);
    ctx.fillStyle = temp > 650 ? '#ef4444' : '#eab308';
    ctx.beginPath();
    ctx.arc(420, 150, 22, 0, Math.PI * 2);
    ctx.fill();

    // Mirrors & rays
    const trimRad = (parseFloat(inTrim.value) * Math.PI) / 180;
    mirrors.forEach(mx => {
      ctx.save();
      ctx.translate(mx, 390);
      ctx.rotate(trimRad * 0.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-20, -4, 40, 8);
      ctx.restore();

      ctx.strokeStyle = 'rgba(234, 179, 8, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx, 390);
      ctx.lineTo(420 + Math.sin(trimRad) * 90, 150);
      ctx.stroke();
    });
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') inTrim.value = Math.max(-45, parseFloat(inTrim.value) - 4);
    if (e.code === 'KeyD' || e.code === 'ArrowRight') inTrim.value = Math.min(45, parseFloat(inTrim.value) + 4);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
