(function () {
  'use strict';

  const MISSIONS = [
    { name: 'LEO to MEO', targetR: 115 }, { name: 'GEO Transfer', targetR: 130 },
    { name: 'Lunar Spiral', targetR: 145 }, { name: 'L1 Halo', targetR: 100 },
    { name: 'Mars Escape', targetR: 135 }, { name: 'Vesta Rendezvous', targetR: 120 },
    { name: 'Ceres Orbit', targetR: 140 }, { name: 'Trojan Drift', targetR: 110 },
    { name: 'Jupiter Capture', targetR: 150 }, { name: 'Deep Space Gate', targetR: 145 }
  ];

  const canvas = document.getElementById('ion-canvas');
  const ctx = canvas.getContext('2d');
  const missionLabel = document.getElementById('mission-label');
  const orbitLabel = document.getElementById('orbit-label');
  const xenonLabel = document.getElementById('xenon-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let r = 65;
  let xenon = 100;
  let angle = 0;

  function step() {
    angle += 0.03;
    const m = MISSIONS[idx];
    missionLabel.textContent = 'Transfer ' + (idx + 1) + ' / ' + MISSIONS.length + ' (' + m.name + ')';
    orbitLabel.textContent = 'Orbit: ' + Math.round(r) + ' / ' + m.targetR + ' km';
    xenonLabel.textContent = 'Xenon: ' + xenon + '%';

    ctx.fillStyle = '#04070e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width * 0.5, cy = canvas.height * 0.5;
    ctx.fillStyle = '#58a6ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#7ee787';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, m.targetR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#79c0ff';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, 5, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(step);
  }

  document.getElementById('burn-btn').addEventListener('click', function () {
    const m = MISSIONS[idx];
    if (xenon < 10) {
      feedbackMsg.textContent = 'Out of xenon!';
      return;
    }
    xenon -= 10;
    r += 15;
    if (Math.abs(r - m.targetR) <= 10) {
      feedbackMsg.textContent = 'Orbit reached! Advancing to next transfer.';
      idx = (idx + 1) % MISSIONS.length;
      r = 65;
      xenon = 100;
    }
  });

  document.getElementById('coast-btn').addEventListener('click', function () {
    feedbackMsg.textContent = 'Coasting along spiral trajectory.';
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  step();
})();
