'use strict';

(() => {
  const canvas = document.getElementById('pt-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudErr = document.getElementById('hud-err');
  const banner = document.getElementById('pt-banner');
  const modal = document.getElementById('pt-modal');

  const inA = document.getElementById('in-a');
  const inB = document.getElementById('in-b');

  const stA = { x: 220, y: 390 };
  const stB = { x: 620, y: 390 };
  let lvlIdx = 0;
  let target = { x: 420, y: 140 };

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    target = { x: 280 + ((lvlIdx * 53) % 280), y: 90 + ((lvlIdx * 37) % 160) };
    banner.classList.add('hidden');
    draw();
  }

  function intersectRays(aDeg, bDeg) {
    const aRad = (-90 + aDeg) * (Math.PI / 180);
    const bRad = (-90 + bDeg) * (Math.PI / 180);
    const dax = Math.cos(aRad), day = Math.sin(aRad);
    const dbx = Math.cos(bRad), dby = Math.sin(bRad);
    const denom = dax * dby - day * dbx;
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((stB.x - stA.x) * dby - (stB.y - stA.y) * dbx) / denom;
    return { x: stA.x + t * dax, y: stA.y + t * day };
  }

  function draw() {
    const aDeg = parseFloat(inA.value);
    const bDeg = parseFloat(inB.value);
    document.getElementById('val-a').textContent = `${aDeg} deg`;
    document.getElementById('val-b').textContent = `${bDeg} deg`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Baseline
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(stA.x, stA.y); ctx.lineTo(stB.x, stB.y); ctx.stroke();

    // Rays
    const drawRay = (st, deg, color) => {
      const r = (-90 + deg) * (Math.PI / 180);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(st.x, st.y); ctx.lineTo(st.x + Math.cos(r) * 600, st.y + Math.sin(r) * 600); ctx.stroke();
    };
    drawRay(stA, aDeg, '#22d3ee');
    drawRay(stB, bDeg, '#fbbf24');

    // Target pier
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.arc(target.x, target.y, 10, 0, Math.PI * 2); ctx.fill();

    const hit = intersectRays(aDeg, bDeg);
    let err = 999;
    if (hit) {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(hit.x, hit.y, 5, 0, Math.PI * 2); ctx.fill();
      err = Math.hypot(hit.x - target.x, hit.y - target.y);
    }

    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudErr.textContent = `${err.toFixed(1)} m`;
  }

  document.getElementById('btn-lock').addEventListener('click', () => {
    const hit = intersectRays(parseFloat(inA.value), parseFloat(inB.value));
    const err = hit ? Math.hypot(hit.x - target.x, hit.y - target.y) : 999;
    if (err < 16) {
      banner.innerHTML = `<div>Pier Triangulated!</div><div style="font-size:0.95rem;color:#ecfeff">Error: ${err.toFixed(1)} m — Click Next</div>`;
      banner.classList.remove('hidden');
    }
  });

  [inA, inB].forEach(el => el.addEventListener('input', draw));
  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
})();
