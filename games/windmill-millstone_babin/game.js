'use strict';

(() => {
  const canvas = document.getElementById('wm-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudRpm = document.getElementById('hud-rpm');
  const hudFlour = document.getElementById('hud-flour');
  const banner = document.getElementById('wm-banner');
  const modal = document.getElementById('wm-modal');

  const inSail = document.getElementById('in-sail');
  const inPress = document.getElementById('in-press');

  let lvlIdx = 0;
  let rpm = 22;
  let angle = 0;
  let flour = 0;
  let elapsed = 0;
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    rpm = 22;
    flour = 0;
    elapsed = 0;
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;
    elapsed += dt;
    const sail = parseFloat(inSail.value) / 100;
    const press = parseFloat(inPress.value) / 100;
    document.getElementById('val-sail').textContent = `${Math.round(sail * 100)}%`;
    document.getElementById('val-press').textContent = `${Math.round(press * 100)}%`;

    const wind = 32 + Math.sin(elapsed * 0.8 + lvlIdx) * 16;
    const torque = sail * wind;
    const drag = press * 28 + rpm * 0.35;
    rpm = Math.max(0, rpm + (torque - drag) * dt);
    angle += rpm * 0.08 * dt;

    if (rpm >= 12 && rpm <= 48) {
      flour = Math.min(100, flour + rpm * press * 0.45 * dt);
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudRpm.textContent = `${Math.round(rpm)}`;
    hudFlour.textContent = `${Math.round(flour)} / 100 kg`;

    if (rpm > 55) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Overspeed Splinter!</div><div style="font-size:0.95rem;color:#f7fee7">Click Reset</div>`;
      banner.classList.remove('hidden');
    } else if (flour >= 100) {
      finished = true;
      banner.innerHTML = `<div>Contract ${lvlIdx + 1} Ground!</div><div style="font-size:0.95rem;color:#f7fee7">Click Next Contract</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = 420, cy = 220;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(247, 254, 231, 0.2)';
      ctx.fillRect(30, 0, 110, 28 * (parseFloat(inSail.value) / 100));
    }
    ctx.restore();
  }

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
