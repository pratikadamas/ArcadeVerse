'use strict';

(() => {
  const canvas = document.getElementById('lg-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudWc = document.getElementById('hud-wc');
  const hudTarget = document.getElementById('hud-target');
  const banner = document.getElementById('lg-banner');
  const modal = document.getElementById('lg-modal');

  const inWs = document.getElementById('in-ws');
  const inWr = document.getElementById('in-wr');
  const inNs = document.getElementById('in-ns');
  const inNr = document.getElementById('in-nr');

  const TARGETS = [10, 15, -10, 20, 25, -20, 30, 12, -15, 18, 24, -30];
  let lvlIdx = 0;
  let angS = 0, angR = 0, angC = 0;
  let unlocked = false;

  function loadLevel(idx) {
    lvlIdx = (idx + TARGETS.length) % TARGETS.length;
    unlocked = false;
    banner.classList.add('hidden');
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudTarget.textContent = TARGETS[lvlIdx].toFixed(1);
  }

  function drawGear(cx, cy, r, teeth, angle, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 5), Math.sin(a) * (r - 5));
      ctx.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7));
      ctx.stroke();
    }
    ctx.restore();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const ws = parseFloat(inWs.value);
    const wr = parseFloat(inWr.value);
    const ns = parseFloat(inNs.value);
    const nr = parseFloat(inNr.value);
    document.getElementById('val-ws').textContent = ws;
    document.getElementById('val-wr').textContent = wr;
    document.getElementById('val-ns').textContent = ns;
    document.getElementById('val-nr').textContent = nr;

    const wc = (ns * ws + nr * wr) / (ns + nr);
    hudWc.textContent = wc.toFixed(1);

    if (!unlocked && Math.abs(wc - TARGETS[lvlIdx]) < 0.5) {
      unlocked = true;
      banner.innerHTML = `<div>Vault ${lvlIdx + 1} Unlocked!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Vault</div>`;
      banner.classList.remove('hidden');
    }

    const scale = 0.04;
    angS += ws * scale * dt;
    angR += wr * scale * dt;
    angC += wc * scale * dt;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = 420, cy = 220;
    drawGear(cx, cy, 160, Math.round(nr / 2), angR, '#64748b');
    drawGear(cx, cy, 55, Math.round(ns / 2), angS, '#f59e0b');

    for (let i = 0; i < 3; i++) {
      const a = angC + (i * Math.PI * 2) / 3;
      const px = cx + Math.cos(a) * 107;
      const py = cy + Math.sin(a) * 107;
      drawGear(px, py, 44, 12, angS * -1.5, '#38bdf8');
    }

    requestAnimationFrame(loop);
  }

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
  requestAnimationFrame(loop);
})();
