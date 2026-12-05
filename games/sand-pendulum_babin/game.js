'use strict';

(() => {
  const canvas = document.getElementById('sp-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudMatch = document.getElementById('hud-match');
  const banner = document.getElementById('sp-banner');
  const modal = document.getElementById('sp-modal');

  const inFx = document.getElementById('in-fx');
  const inFy = document.getElementById('in-fy');
  const inPh = document.getElementById('in-ph');

  const TARGETS = [
    [3, 2, 90], [3, 4, 90], [5, 4, 90], [2, 1, 45],
    [4, 3, 60], [5, 2, 90], [3, 5, 45], [4, 5, 90],
    [2, 3, 60], [6, 5, 90], [5, 3, 45], [4, 1, 90]
  ];

  let lvlIdx = 0;

  function loadLevel(idx) {
    lvlIdx = (idx + TARGETS.length) % TARGETS.length;
    banner.classList.add('hidden');
    draw();
  }

  function draw() {
    const fx = parseInt(inFx.value, 10);
    const fy = parseInt(inFy.value, 10);
    const ph = parseInt(inPh.value, 10);
    document.getElementById('val-fx').textContent = fx;
    document.getElementById('val-fy').textContent = fy;
    document.getElementById('val-ph').textContent = `${ph} deg`;

    const [tfx, tfy, tph] = TARGETS[lvlIdx];
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const drawCurve = (f1, f2, phaseDeg, color, dashed) => {
      const pRad = (phaseDeg * Math.PI) / 180;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = dashed ? 2 : 2.5;
      if (dashed) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const t = (i / 400) * Math.PI * 2;
        const damp = 1 - (i / 400) * 0.18;
        const x = 420 + Math.sin(f1 * t + pRad) * 190 * damp;
        const y = 220 + Math.sin(f2 * t) * 170 * damp;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawCurve(tfx, tfy, tph, 'rgba(56, 189, 248, 0.5)', true);
    drawCurve(fx, fy, ph, '#f472b6', false);

    const match = (fx === tfx && fy === tfy && ph === tph) ? 100 : Math.max(0, 100 - Math.abs(fx - tfx) * 20 - Math.abs(fy - tfy) * 20);
    hudLvl.textContent = `${lvlIdx + 1} / 12`;
    hudMatch.textContent = `${match}%`;

    if (match === 100) {
      banner.innerHTML = `<div>Lissajous Motif Complete!</div><div style="font-size:0.95rem;color:#f8fafc">Click Next Commission</div>`;
      banner.classList.remove('hidden');
    }
  }

  [inFx, inFy, inPh].forEach(el => el.addEventListener('input', draw));
  document.getElementById('btn-release').addEventListener('click', draw);
  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
})();
