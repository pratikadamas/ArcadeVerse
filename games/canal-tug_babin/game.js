'use strict';

(() => {
  const canvas = document.getElementById('ct-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudHull = document.getElementById('hud-hull');
  const hudGate = document.getElementById('hud-gate');
  const banner = document.getElementById('ct-banner');
  const modal = document.getElementById('ct-modal');

  const keys = {};
  let lvlIdx = 0;
  let barge = { x: 100, y: 240, vx: 0, vy: 0, ang: 0, angV: 0, hull: 100 };
  let gateOpen = false;
  let finished = false;
  const dock = { x: 780, y: 190, w: 90, h: 100 };

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    barge = { x: 100, y: 240, vx: 0, vy: 0, ang: 0, angV: 0, hull: 100 };
    gateOpen = false;
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;

    const hx = Math.cos(barge.ang);
    const hy = Math.sin(barge.ang);

    if (keys['KeyW'] || keys['ArrowUp']) { barge.vx += hx * 110 * dt; barge.vy += hy * 110 * dt; }
    if (keys['KeyS'] || keys['ArrowDown']) { barge.vx -= hx * 70 * dt; barge.vy -= hy * 70 * dt; }
    if (keys['KeyA'] || keys['ArrowLeft']) barge.angV -= 1.8 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) barge.angV += 1.8 * dt;

    // Anisotropic hull drag
    const fwd = barge.vx * hx + barge.vy * hy;
    const lat = -barge.vx * hy + barge.vy * hx;
    const nFwd = fwd * Math.exp(-0.9 * dt);
    const nLat = lat * Math.exp(-4.2 * dt);

    barge.vx = hx * nFwd - hy * nLat;
    barge.vy = hy * nFwd + hx * nLat;
    barge.ang += barge.angV * dt;
    barge.angV *= Math.exp(-3.5 * dt);

    barge.x += barge.vx * dt;
    barge.y += barge.vy * dt;

    // Canal walls
    const chTop = 140 + (lvlIdx % 3) * 10;
    const chBot = 340 - (lvlIdx % 3) * 10;
    if (barge.y < chTop + 14) { barge.y = chTop + 14; barge.vy *= -0.3; barge.hull = Math.max(0, barge.hull - 15); }
    if (barge.y > chBot - 14) { barge.y = chBot - 14; barge.vy *= -0.3; barge.hull = Math.max(0, barge.hull - 15); }

    // Lock gate at x=450
    if (!gateOpen && Math.abs(barge.x - 450) < 26) {
      barge.x = barge.x < 450 ? 424 : 476;
      barge.vx *= -0.3;
      barge.hull = Math.max(0, barge.hull - 12);
    }

    if (barge.hull <= 0) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Barge Damaged!</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset</div>`;
      banner.classList.remove('hidden');
    } else if (barge.x > dock.x && barge.x < dock.x + dock.w && barge.y > dock.y && barge.y < dock.y + dock.h) {
      finished = true;
      banner.innerHTML = `<div>Lock ${lvlIdx + 1} Docked!</div><div style="font-size:0.95rem;color:#e2e8f0">Hull: ${Math.round(barge.hull)}% — Click Next</div>`;
      banner.classList.remove('hidden');
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudHull.textContent = `${Math.round(barge.hull)}%`;
    hudGate.textContent = gateOpen ? 'OPEN' : 'CLOSED';
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const chTop = 140 + (lvlIdx % 3) * 10;
    const chBot = 340 - (lvlIdx % 3) * 10;

    // Canal walls
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, chTop);
    ctx.fillRect(0, chBot, canvas.width, canvas.height - chBot);

    // Lock gate
    ctx.strokeStyle = gateOpen ? 'rgba(34,197,94,0.3)' : '#f59e0b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(450, chTop);
    ctx.lineTo(450, chBot);
    ctx.stroke();

    // Dock
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fillRect(dock.x, dock.y, dock.w, dock.h);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.strokeRect(dock.x, dock.y, dock.w, dock.h);

    // Barge
    ctx.save();
    ctx.translate(barge.x, barge.y);
    ctx.rotate(barge.ang);
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(-26, -12, 52, 24);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -12, 52, 24);
    ctx.restore();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyG') gateOpen = !gateOpen;
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-gate').addEventListener('click', () => { gateOpen = !gateOpen; });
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
