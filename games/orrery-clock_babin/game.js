'use strict';

(() => {
  const canvas = document.getElementById('oc-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudSync = document.getElementById('hud-sync');
  const banner = document.getElementById('oc-banner');
  const modal = document.getElementById('oc-modal');

  const inN1 = document.getElementById('in-n1');
  const inN2 = document.getElementById('in-n2');
  const inCrank = document.getElementById('in-crank');

  let lvlIdx = 0;
  let targetAng = 0;
  let solved = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    targetAng = ((lvlIdx * 45) % 360) * (Math.PI / 180);
    solved = false;
    banner.classList.add('hidden');
    draw();
  }

  function draw() {
    const n1 = parseFloat(inN1.value);
    const n2 = parseFloat(inN2.value);
    const crankDeg = parseFloat(inCrank.value);
    document.getElementById('val-n1').textContent = n1;
    document.getElementById('val-n2').textContent = n2;
    document.getElementById('val-crank').textContent = `${crankDeg} deg`;

    const cRad = (crankDeg * Math.PI) / 180;
    const a1 = cRad * (24 / n1);
    const a2 = cRad * (24 / n2);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = 420, cy = 220;

    // Orbits
    ctx.strokeStyle = '#3d3321';
    ctx.beginPath(); ctx.arc(cx, cy, 90, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 160, 0, Math.PI * 2); ctx.stroke();

    // Target syzygy line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(targetAng) * 190, cy + Math.sin(targetAng) * 190);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sun
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();

    // Planets
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a1) * 90, cy + Math.sin(a1) * 90, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a2) * 160, cy + Math.sin(a2) * 160, 12, 0, Math.PI * 2); ctx.fill();

    const diff = Math.abs((a1 - a2) % (Math.PI * 2));
    const sync = Math.max(0, Math.round((1 - Math.min(diff, Math.PI * 2 - diff) / Math.PI) * 100));
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudSync.textContent = `${sync}%`;

    if (!solved && crankDeg > 30 && sync >= 97) {
      solved = true;
      banner.innerHTML = `<div>Syzygy Alignment Achieved!</div><div style="font-size:0.95rem;color:#fefce8">Click Next Calendar</div>`;
      banner.classList.remove('hidden');
    }
  }

  [inN1, inN2, inCrank].forEach(el => el.addEventListener('input', draw));
  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
})();
