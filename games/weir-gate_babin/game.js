'use strict';

(() => {
  const canvas = document.getElementById('wg-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudU = document.getElementById('hud-u');
  const hudL = document.getElementById('hud-l');
  const hudTime = document.getElementById('hud-time');
  const banner = document.getElementById('wg-banner');
  const modal = document.getElementById('wg-modal');

  const inG1 = document.getElementById('in-g1');
  const inG2 = document.getElementById('in-g2');

  let lvlIdx = 0;
  let upper = 50;
  let lower = 45;
  let timeLeft = 35;
  let elapsed = 0;
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    upper = 50;
    lower = 45;
    timeLeft = 35;
    elapsed = 0;
    finished = false;
    banner.classList.add('hidden');
  }

  function update(dt) {
    if (finished) return;
    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);

    const g1 = parseFloat(inG1.value) / 100;
    const g2 = parseFloat(inG2.value) / 100;
    document.getElementById('val-g1').textContent = `${Math.round(g1 * 100)}%`;
    document.getElementById('val-g2').textContent = `${Math.round(g2 * 100)}%`;

    const inflow = 8 + (lvlIdx * 0.8) + Math.sin(elapsed * 0.7) * 5;
    const flow1 = g1 * Math.sqrt(Math.max(0, upper)) * 2.4;
    const flow2 = g2 * Math.sqrt(Math.max(0, lower)) * 2.4;

    upper = Math.max(0, Math.min(100, upper + (inflow - flow1) * dt));
    lower = Math.max(0, Math.min(100, lower + (flow1 - flow2) * dt));

    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudU.textContent = `${Math.round(upper)}%`;
    hudL.textContent = `${Math.round(lower)}%`;
    hudTime.textContent = `${Math.ceil(timeLeft)}s`;

    if (upper > 95 || lower > 95 || upper < 10 || lower < 10) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Levee Breach / Dryout!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Reset to retry</div>`;
      banner.classList.remove('hidden');
    } else if (timeLeft <= 0) {
      finished = true;
      banner.innerHTML = `<div>Storm Hydrograph Managed!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Stage</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Upper basin
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(80, 70, 260, 220);
    const uh = (upper / 100) * 220;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fillRect(80, 290 - uh, 260, uh);

    // Lower basin
    ctx.strokeRect(480, 140, 260, 220);
    const lh = (lower / 100) * 220;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.45)';
    ctx.fillRect(480, 360 - lh, 260, lh);

    // Connecting spillway
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(340, 260);
    ctx.lineTo(480, 260);
    ctx.stroke();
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
