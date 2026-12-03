'use strict';

(() => {
  const canvas = document.getElementById('cc-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudSpd = document.getElementById('hud-spd');
  const hudSway = document.getElementById('hud-sway');
  const banner = document.getElementById('cc-banner');
  const modal = document.getElementById('cc-modal');

  const keys = {};
  let lvlIdx = 0;
  let t = 0.05;
  let vt = 0;
  let sway = 0;
  let swayV = 0;
  let elapsed = 0;
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    t = 0.05;
    vt = 0;
    sway = 0;
    swayV = 0;
    elapsed = 0;
    finished = false;
    banner.classList.add('hidden');
  }

  function cableY(u) {
    // Catenary sag
    return 120 + Math.sin(u * Math.PI) * (70 + lvlIdx * 4);
  }

  function update(dt) {
    if (finished) return;
    elapsed += dt;

    let accel = 0;
    if (keys['KeyD'] || keys['ArrowRight']) accel += 0.14;
    if (keys['KeyA'] || keys['ArrowLeft']) accel -= 0.14;
    if (keys['Space']) vt *= Math.exp(-4.5 * dt);

    vt = (vt + accel * dt) * Math.exp(-0.7 * dt);
    t = Math.max(0.02, Math.min(0.98, t + vt * dt));

    const wind = Math.sin(elapsed * (1.2 + lvlIdx * 0.15)) * (0.4 + lvlIdx * 0.05);
    swayV += (-6.5 * sway + wind - accel * 2.5) * dt;
    if (keys['Space']) swayV *= Math.exp(-4 * dt);
    sway += swayV * dt;

    const swayDeg = Math.abs((sway * 180) / Math.PI);
    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudSpd.textContent = `${Math.abs(vt * 40).toFixed(1)} m/s`;
    hudSway.textContent = `${Math.round(swayDeg)} deg`;

    if (swayDeg > 35) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Excessive Cabin Sway!</div><div style="font-size:0.95rem;color:#f8fafc">Click Reset</div>`;
      banner.classList.remove('hidden');
    } else if (t >= 0.96) {
      finished = true;
      banner.innerHTML = `<div>Route ${lvlIdx + 1} Docked!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Route</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Cable
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let u = 0; u <= 1.001; u += 0.02) {
      const x = 60 + u * 780;
      const y = cableY(u);
      if (u === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Cabin
    const cx = 60 + t * 780;
    const cy = cableY(t);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sway);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 26); ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-20, 26, 40, 26);
    ctx.restore();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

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
