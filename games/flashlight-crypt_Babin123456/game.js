(function () {
  'use strict';

  const canvas = document.getElementById('fc-canvas');
  const ctx = canvas.getContext('2d');
  const floorEl = document.getElementById('fc-floor');
  const batteryEl = document.getElementById('fc-battery');
  const widthInput = document.getElementById('fc-width');
  const modal = document.getElementById('fc-modal');

  let floor = 1;
  let battery = 100;
  let aimAngle = 0;
  let fxEnabled = true;
  let player = { x: 60, y: 190, r: 10 };
  let stalker = { x: 420, y: 190, r: 12 };
  let cell = { x: 300, y: 100, taken: false };

  function resetFloor() {
    battery = 100;
    player = { x: 60, y: 190, r: 10 };
    stalker = { x: 420 + (floor * 15) % 120, y: 120 + (floor * 37) % 160, r: 12 };
    cell = { x: 280, y: 90 + (floor * 41) % 180, taken: false };
  }

  function tick() {
    const beamDeg = parseInt(widthInput.value, 10);
    const beamRad = (beamDeg * Math.PI) / 180;
    battery = Math.max(0, battery - (0.04 + (75 - beamDeg) * 0.001));

    const dx = stalker.x - player.x;
    const dy = stalker.y - player.y;
    const ang = Math.atan2(dy, dx);
    let diff = ang - aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const inCone = battery > 0 && Math.abs(diff) < beamRad * 0.5 && Math.hypot(dx, dy) < 280;
    if (!inCone) {
      const dist = Math.max(1, Math.hypot(dx, dy));
      stalker.x -= (dx / dist) * 0.85;
      stalker.y -= (dy / dist) * 0.85;
    }

    if (Math.hypot(player.x - stalker.x, player.y - stalker.y) < player.r + stalker.r) {
      resetFloor();
    }
    if (!cell.taken && Math.hypot(player.x - cell.x, player.y - cell.y) < 20) {
      cell.taken = true;
      battery = Math.min(100, battery + 35);
    }
    if (player.x > canvas.width - 36) {
      floor = (floor % 10) + 1;
      resetFloor();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Light cone
    if (fxEnabled && battery > 0) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.arc(player.x, player.y, 280, aimAngle - beamRad * 0.5, aimAngle + beamRad * 0.5);
      ctx.closePath();
      ctx.fill();
    }

    // Exit
    ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
    ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

    // Battery cell
    if (!cell.taken) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cell.x - 6, cell.y - 6, 12, 12);
    }

    // Stalker
    ctx.fillStyle = inCone ? '#94a3b8' : '#f43f5e';
    ctx.beginPath();
    ctx.arc(stalker.x, stalker.y, stalker.r, 0, Math.PI * 2);
    ctx.fill();

    // Player
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    floorEl.textContent = `Floor ${floor} / 10`;
    batteryEl.textContent = `Battery: ${Math.round(battery)}%`;
    requestAnimationFrame(tick);
  }

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    aimAngle = Math.atan2(my - player.y, mx - player.x);
  });

  document.getElementById('fc-fx-btn').addEventListener('click', (e) => {
    fxEnabled = !fxEnabled;
    e.target.textContent = `FX: ${fxEnabled ? 'On' : 'Off'}`;
  });
  document.getElementById('fc-reset-btn').addEventListener('click', resetFloor);
  document.getElementById('fc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('fc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    const step = 16;
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') player.y = Math.max(16, player.y - step);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') player.y = Math.min(canvas.height - 16, player.y + step);
    else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') player.x = Math.max(16, player.x - step);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') player.x = Math.min(canvas.width - 16, player.x + step);
    else if (e.key === 'Escape') modal.hidden = true;
  });

  resetFloor();
  tick();
})();
