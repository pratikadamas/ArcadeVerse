(function () {
  'use strict';

  const MISSIONS = [
    { name: 'Bering Lead', ridges: [2, 3, 2] },
    { name: 'Chukchi Pack', ridges: [3, 4, 3] },
    { name: 'Beaufort Ridge', ridges: [4, 5, 3] },
    { name: 'Baffin Strait', ridges: [4, 6, 4] },
    { name: 'Kara Sea', ridges: [5, 6, 5] },
    { name: 'Laptev Shelf', ridges: [5, 7, 5] },
    { name: 'Fram Passage', ridges: [6, 7, 6] },
    { name: 'Svalbard Ice', ridges: [6, 8, 6] },
    { name: 'North Cape', ridges: [7, 8, 7] },
    { name: 'Polar Crown', ridges: [8, 9, 8] }
  ];

  const canvas = document.getElementById('ice-canvas');
  const ctx = canvas.getContext('2d');
  const missionLabel = document.getElementById('mission-label');
  const fuelLabel = document.getElementById('fuel-label');
  const speedLabel = document.getElementById('speed-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let missionIdx = 0;
  let shipX = 120;
  let vx = 0;
  let thrust = 0;
  let fuel = 100;
  let ridges = [];

  function loadMission(idx) {
    missionIdx = (idx + MISSIONS.length) % MISSIONS.length;
    const m = MISSIONS[missionIdx];
    shipX = 120;
    vx = 0;
    thrust = 0;
    fuel = 100;
    ridges = m.ridges.map(function (hp, i) {
      return { x: 320 + i * 130, hp: hp, maxHp: hp };
    });
    missionLabel.textContent = 'Mission ' + (missionIdx + 1) + ' / ' + MISSIONS.length + ' (' + m.name + ')';
  }

  function step() {
    if (fuel > 0 && thrust !== 0) {
      vx += thrust * 0.14;
      fuel = Math.max(0, fuel - Math.abs(thrust) * 0.08);
    }
    vx *= 0.97;
    shipX = Math.max(60, Math.min(canvas.width - 60, shipX + vx));

    for (let i = 0; i < ridges.length; i++) {
      const r = ridges[i];
      if (r.hp > 0 && Math.abs(shipX + 34 - r.x) < 16 && vx > 0) {
        const dmg = Math.max(1, Math.floor(vx * 1.4));
        r.hp = Math.max(0, r.hp - dmg);
        vx = -vx * 0.35;
        thrust = 0;
        feedbackMsg.textContent = r.hp === 0 ? 'Ridge fractured!' : 'Ridge cracked! Remaining thickness: ' + r.hp;
      }
    }

    if (ridges.every(function (r) { return r.hp === 0; }) && shipX > 630) {
      feedbackMsg.textContent = 'Lead channel cleared! Advancing to next mission.';
      loadMission(missionIdx + 1);
    }

    fuelLabel.textContent = 'Fuel: ' + fuel.toFixed(0) + '%';
    speedLabel.textContent = 'Momentum: ' + Math.abs(vx).toFixed(1) + ' kn';

    ctx.fillStyle = '#071422';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ridges
    for (let i = 0; i < ridges.length; i++) {
      const r = ridges[i];
      if (r.hp <= 0) continue;
      ctx.fillStyle = '#a5d6ff';
      ctx.fillRect(r.x - 12, 110, 24, 170);
      ctx.fillStyle = '#071422';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(String(r.hp), r.x - 4, 200);
    }

    // Icebreaker hull
    ctx.fillStyle = '#f85149';
    ctx.fillRect(shipX - 34, 178, 68, 34);

    requestAnimationFrame(step);
  }

  document.getElementById('back-btn').addEventListener('click', function () {
    thrust = -1;
  });
  document.getElementById('ram-btn').addEventListener('click', function () {
    thrust = 1.5;
  });
  document.getElementById('reset-btn').addEventListener('click', function () {
    loadMission(missionIdx);
  });
  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadMission(0);
  step();
})();
