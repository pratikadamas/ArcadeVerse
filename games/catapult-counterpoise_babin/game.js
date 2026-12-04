'use strict';

(() => {
  const canvas = document.getElementById('cc-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudShots = document.getElementById('hud-shots');
  const banner = document.getElementById('cc-banner');
  const modal = document.getElementById('cc-modal');

  const inTen = document.getElementById('in-ten');
  const inAng = document.getElementById('in-ang');

  let lvlIdx = 0;
  let shots = 0;
  let proj = null;
  let target = { x: 640, y: 310, r: 22 };
  let breached = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    shots = 0;
    proj = null;
    breached = false;
    target = { x: 540 + ((lvlIdx * 43) % 220), y: 260 + ((lvlIdx * 29) % 100), r: 22 };
    banner.classList.add('hidden');
  }

  function fire() {
    if (breached || proj) return;
    const ten = parseFloat(inTen.value);
    const ang = (parseFloat(inAng.value) * Math.PI) / 180;
    const speed = ten * 6.8;
    proj = { x: 100, y: 370, vx: Math.cos(ang) * speed, vy: -Math.sin(ang) * speed };
    shots++;
  }

  function update(dt) {
    document.getElementById('val-ten').textContent = `${inTen.value}%`;
    document.getElementById('val-ang').textContent = `${inAng.value} deg`;
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudShots.textContent = String(shots);

    if (proj) {
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.vy += 320 * dt;

      if (Math.hypot(proj.x - target.x, proj.y - target.y) < target.r + 10) {
        breached = true;
        proj = null;
        banner.innerHTML = `<div>Fortress ${lvlIdx + 1} Breached!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Fortress</div>`;
        banner.classList.remove('hidden');
      } else if (proj.y > 440 || proj.x > 860) {
        proj = null;
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ground
    ctx.fillStyle = '#292018';
    ctx.fillRect(0, 400, 840, 40);

    // Catapult
    ctx.fillStyle = '#f97316';
    ctx.fillRect(70, 380, 60, 20);

    // Target wall
    ctx.fillStyle = '#475569';
    ctx.fillRect(target.x - 16, target.y - 40, 32, 140);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2); ctx.fill();

    // Projectile
    if (proj) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(proj.x, proj.y, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { fire(); e.preventDefault(); }
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-fire').addEventListener('click', fire);
  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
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
