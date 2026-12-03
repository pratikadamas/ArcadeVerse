'use strict';

(() => {
  const canvas = document.getElementById('dk-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudAng = document.getElementById('hud-ang');
  const hudClr = document.getElementById('hud-clr');
  const banner = document.getElementById('dk-banner');
  const modal = document.getElementById('dk-modal');

  let lvlIdx = 0;
  let targetOpen = false;
  let leafAngle = 0; // 0 = closed, 75 deg = open
  let trams = [];
  let ships = [];
  let cleared = 0;
  let totalTraffic = 4;
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    targetOpen = false;
    leafAngle = 0;
    cleared = 0;
    totalTraffic = 4;
    finished = false;
    banner.classList.add('hidden');
    trams = [
      { x: 40, speed: 95 + lvlIdx * 6, done: false },
      { x: -240, speed: 95 + lvlIdx * 6, done: false }
    ];
    ships = [
      { y: 460, speed: 55 + lvlIdx * 5, done: false },
      { y: 680, speed: 55 + lvlIdx * 5, done: false }
    ];
  }

  function update(dt) {
    if (finished) return;
    const goal = targetOpen ? 75 : 0;
    if (leafAngle < goal) leafAngle = Math.min(goal, leafAngle + 65 * dt);
    if (leafAngle > goal) leafAngle = Math.max(goal, leafAngle - 65 * dt);

    const isClosed = leafAngle < 3;
    const isOpen = leafAngle > 68;

    for (const tr of trams) {
      if (tr.done) continue;
      if (!isClosed && tr.x > 260 && tr.x < 330) continue; // Wait at gate
      tr.x += tr.speed * dt;
      if (tr.x > 920) { tr.done = true; cleared++; }
    }

    for (const sh of ships) {
      if (sh.done) continue;
      if (!isOpen && sh.y > 260 && sh.y < 320) continue; // Wait in channel
      sh.y -= sh.speed * dt;
      if (sh.y < -40) { sh.done = true; cleared++; }
    }

    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudAng.textContent = `${Math.round(leafAngle)} deg`;
    hudClr.textContent = `${cleared} / ${totalTraffic}`;

    if (cleared >= totalTraffic) {
      finished = true;
      banner.innerHTML = `<div>Shift ${lvlIdx + 1} Cleared!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Shift</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // River channel
    ctx.fillStyle = '#0c2d48';
    ctx.fillRect(350, 0, 200, 480);

    // Roadway
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 210, 350, 60);
    ctx.fillRect(550, 210, 350, 60);

    // Bascule leaves
    const rad = (leafAngle * Math.PI) / 180;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(350, 240);
    ctx.lineTo(350 + Math.cos(rad) * 100, 240 - Math.sin(rad) * 100);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(550, 240);
    ctx.lineTo(550 - Math.cos(rad) * 100, 240 - Math.sin(rad) * 100);
    ctx.stroke();

    // Ships
    ctx.fillStyle = '#38bdf8';
    for (const sh of ships) {
      if (!sh.done) ctx.fillRect(435, sh.y - 25, 30, 50);
    }

    // Trams
    ctx.fillStyle = '#f43f5e';
    for (const tr of trams) {
      if (!tr.done) ctx.fillRect(tr.x - 24, 226, 48, 28);
    }
  }

  function toggleBridge() {
    targetOpen = !targetOpen;
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { toggleBridge(); e.preventDefault(); }
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-toggle').addEventListener('click', toggleBridge);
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
