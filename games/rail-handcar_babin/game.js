'use strict';

(() => {
  const canvas = document.getElementById('rh-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudSpd = document.getElementById('hud-spd');
  const hudDist = document.getElementById('hud-dist');
  const banner = document.getElementById('rh-banner');
  const modal = document.getElementById('rh-modal');

  let lvlIdx = 0;
  let dist = 0;
  let vx = 0;
  let y = 320;
  let vy = 0;
  let lastStroke = '';
  let leverTilt = -0.4;
  let gaps = [];
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    dist = 0;
    vx = 40;
    y = 320;
    vy = 0;
    lastStroke = '';
    gaps = [
      { start: 320, end: 390 },
      { start: 660, end: 740 + lvlIdx * 6 }
    ];
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;
    vx = Math.max(0, vx - 35 * dt);
    dist += vx * dt;

    const overGap = gaps.some(g => dist >= g.start && dist <= g.end);
    if (y < 320 || overGap) {
      vy += 420 * dt;
      y += vy * dt;
      if (!overGap && y >= 320) {
        y = 320;
        vy = 0;
      }
      if (y > 460) {
        finished = true;
        banner.innerHTML = `<div style="color:#f43f5e">Derailed into Chasm!</div><div style="font-size:0.95rem;color:#f8fafc">Press R or Reset</div>`;
        banner.classList.remove('hidden');
      }
    }

    if (dist >= 1000) {
      finished = true;
      banner.innerHTML = `<div>Shaft ${lvlIdx + 1} Cleared!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Shaft</div>`;
      banner.classList.remove('hidden');
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudSpd.textContent = `${Math.round(vx * 0.2)} mph`;
    hudDist.textContent = `${Math.min(1000, Math.round(dist))} / 1000 m`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Track with gaps
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    const camX = dist - 180;
    for (let x = 0; x < canvas.width; x += 10) {
      const worldX = camX + x;
      const inGap = gaps.some(g => worldX >= g.start && worldX <= g.end);
      if (!inGap && worldX <= 1000) {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x, 332, 10, 6);
      }
    }

    // Handcar
    const carX = 180;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(carX - 24, y - 10, 48, 16);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(carX - 15, y + 8, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(carX + 15, y + 8, 6, 0, Math.PI * 2); ctx.fill();

    // Pump lever
    ctx.save();
    ctx.translate(carX, y - 10);
    ctx.rotate(leverTilt);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, -18); ctx.lineTo(22, 18); ctx.stroke();
    ctx.restore();
  }

  window.addEventListener('keydown', e => {
    if ((e.code === 'KeyA' || e.code === 'ArrowLeft') && lastStroke !== 'L') {
      lastStroke = 'L';
      leverTilt = -0.45;
      vx = Math.min(280, vx + 42);
    }
    if ((e.code === 'KeyD' || e.code === 'ArrowRight') && lastStroke !== 'R') {
      lastStroke = 'R';
      leverTilt = 0.45;
      vx = Math.min(280, vx + 42);
    }
    if (e.code === 'Space' && y >= 319) {
      vy = -210;
      e.preventDefault();
    }
    if (e.code === 'KeyR') loadLevel(lvlIdx);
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
