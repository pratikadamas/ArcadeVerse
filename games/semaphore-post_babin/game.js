'use strict';

(() => {
  const canvas = document.getElementById('sp-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudWord = document.getElementById('hud-word');
  const hudStreak = document.getElementById('hud-streak');
  const banner = document.getElementById('sp-banner');
  const modal = document.getElementById('sp-modal');

  // 8-sector angles (0=down, 1=down-left, 2=left, 3=up-left, 4=up, 5=up-right, 6=right, 7=down-right)
  const SEMAPHORE = {
    A: [1, 0], B: [2, 0], C: [3, 0], D: [4, 0], E: [0, 5], F: [0, 6], G: [0, 7],
    H: [2, 1], I: [3, 1], J: [4, 6], K: [1, 4], L: [1, 5], M: [1, 6], N: [1, 7],
    O: [3, 2], P: [2, 4], Q: [2, 5], R: [2, 6], S: [2, 7], T: [3, 4], U: [3, 5],
    V: [4, 7], W: [6, 5], X: [7, 5], Y: [3, 6], Z: [7, 6]
  };
  const MISSIONS = ['SOS', 'PORT', 'REEF', 'GALE', 'BEAM', 'SHIP', 'TIDE', 'BUOY', 'DOCK', 'SAFE'];

  let lvlIdx = 0;
  let charIdx = 0;
  let leftSec = 0;
  let rightSec = 0;
  let streak = 0;
  let done = false;

  function loadMission(idx) {
    lvlIdx = (idx + MISSIONS.length) % MISSIONS.length;
    charIdx = 0;
    leftSec = 0;
    rightSec = 0;
    done = false;
    banner.classList.add('hidden');
    draw();
  }

  function sectorToRad(sec) {
    return Math.PI / 2 + (sec * Math.PI) / 4;
  }

  function drawSignalman(cx, cy, lSec, rSec, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy - 36, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy + 30); ctx.stroke();

    const drawArm = (sec, color) => {
      const a = sectorToRad(sec);
      const ex = cx + Math.cos(a) * 70;
      const ey = cy - 10 + Math.sin(a) * 70;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(ex - 10, ey - 10, 20, 20);
    };
    drawArm(lSec, '#ef4444');
    drawArm(rSec, '#fbbf24');
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const word = MISSIONS[lvlIdx];
    const ch = word[charIdx] || word[0];
    const target = SEMAPHORE[ch];

    // Ghost guide
    drawSignalman(240, 250, target[0], target[1], 0.35);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`GUIDE: ${ch}`, 205, 360);

    // Player signalman
    drawSignalman(580, 250, leftSec, rightSec, 1);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('YOUR POST', 540, 360);

    hudLvl.textContent = `${lvlIdx + 1} / ${MISSIONS.length}`;
    hudWord.textContent = `${word} (${charIdx + 1}/${word.length})`;
    hudStreak.textContent = String(streak);
  }

  function sendLetter() {
    if (done) return;
    const word = MISSIONS[lvlIdx];
    const target = SEMAPHORE[word[charIdx]];
    if (leftSec === target[0] && rightSec === target[1]) {
      streak++;
      charIdx++;
      if (charIdx >= word.length) {
        done = true;
        banner.innerHTML = `<div>Dispatch "${word}" Relayed!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Mission</div>`;
        banner.classList.remove('hidden');
      }
    } else {
      streak = 0;
    }
    draw();
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'KeyA') leftSec = (leftSec + 7) % 8;
    if (e.code === 'KeyD') leftSec = (leftSec + 1) % 8;
    if (e.code === 'ArrowLeft') rightSec = (rightSec + 7) % 8;
    if (e.code === 'ArrowRight') rightSec = (rightSec + 1) % 8;
    if (e.code === 'Space') { sendLetter(); e.preventDefault(); }
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
    draw();
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadMission(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadMission(lvlIdx + 1));
  document.getElementById('btn-send').addEventListener('click', sendLetter);
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadMission(0);
})();
