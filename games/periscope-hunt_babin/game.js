'use strict';

(() => {
  const canvas = document.getElementById('ph-canvas');
  const ctx = canvas.getContext('2d');

  const hudPatrol = document.getElementById('hud-patrol');
  const hudBearing = document.getElementById('hud-bearing');
  const hudDepth = document.getElementById('hud-depth');
  const hudTorp = document.getElementById('hud-torp');
  const hudScore = document.getElementById('hud-score');
  const banner = document.getElementById('ph-banner');
  const modal = document.getElementById('ph-modal');

  const keys = {};
  let patrolIdx = 0;
  let bearing = -Math.PI / 2;
  let depth = 15;
  let torpedoes = 6;
  let score = 0;
  let pingTimer = 0;
  let targets = [];
  let activeTorps = [];
  let waterfall = []; // bearing-time history
  let scenarioDone = false;

  const SUB_X = 280;
  const SUB_Y = 270;

  function loadPatrol(idx) {
    patrolIdx = (idx + 8) % 8;
    bearing = -Math.PI / 2;
    depth = 15;
    torpedoes = 6;
    pingTimer = 0;
    activeTorps = [];
    waterfall = [];
    scenarioDone = false;
    banner.classList.add('hidden');

    const count = 2 + Math.floor(patrolIdx / 3);
    targets = [];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + 0.4;
      const dist = 130 + (i % 2) * 55;
      targets.push({
        x: SUB_X + Math.cos(ang) * dist,
        y: SUB_Y + Math.sin(ang) * dist,
        vx: Math.cos(ang + Math.PI / 2) * (18 + patrolIdx * 2),
        vy: Math.sin(ang + Math.PI / 2) * (18 + patrolIdx * 2),
        sunk: false,
        escort: i === count - 1 && patrolIdx >= 3
      });
    }
    updateHUD();
  }

  function updateHUD() {
    const deg = Math.round((((bearing * 180) / Math.PI) + 360) % 360);
    hudPatrol.textContent = `${patrolIdx + 1} / 8`;
    hudBearing.textContent = `${String(deg).padStart(3, '0')} deg`;
    hudDepth.textContent = `${Math.round(depth)} m`;
    hudTorp.textContent = String(torpedoes);
    hudScore.textContent = String(score);
  }

  function fireTorpedo() {
    if (scenarioDone || torpedoes <= 0) return;
    torpedoes--;
    activeTorps.push({
      x: SUB_X,
      y: SUB_Y,
      vx: Math.cos(bearing) * 145,
      vy: Math.sin(bearing) * 145,
      life: 3.5
    });
    updateHUD();
  }

  function triggerPing() {
    pingTimer = 2.5;
  }

  let wfTimer = 0;
  function update(dt) {
    if (scenarioDone) return;

    if (keys['KeyA'] || keys['ArrowLeft']) bearing -= 1.4 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) bearing += 1.4 * dt;
    if (keys['KeyW'] || keys['ArrowUp']) depth = Math.max(10, depth - 20 * dt);
    if (keys['KeyS'] || keys['ArrowDown']) depth = Math.min(120, depth + 20 * dt);

    if (pingTimer > 0) pingTimer = Math.max(0, pingTimer - dt);

    // Move targets
    for (const t of targets) {
      if (t.sunk) continue;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.x < 40 || t.x > 520) t.vx *= -1;
      if (t.y < 40 || t.y > 500) t.vy *= -1;
    }

    // Move torpedoes
    for (let i = activeTorps.length - 1; i >= 0; i--) {
      const tp = activeTorps[i];
      tp.x += tp.vx * dt;
      tp.y += tp.vy * dt;
      tp.life -= dt;
      if (tp.life <= 0) {
        activeTorps.splice(i, 1);
        continue;
      }
      for (const t of targets) {
        if (!t.sunk && Math.hypot(tp.x - t.x, tp.y - t.y) < 16) {
          t.sunk = true;
          score += t.escort ? 250 : 150;
          activeTorps.splice(i, 1);
          break;
        }
      }
    }

    // Waterfall bearing-time plot update
    wfTimer += dt;
    if (wfTimer >= 0.12) {
      wfTimer = 0;
      const row = targets
        .filter(t => !t.sunk)
        .map(t => {
          const ang = Math.atan2(t.y - SUB_Y, t.x - SUB_X);
          return (((ang * 180) / Math.PI) + 360) % 360;
        });
      waterfall.unshift(row);
      if (waterfall.length > 90) waterfall.pop();
    }

    if (targets.every(t => t.sunk)) {
      scenarioDone = true;
      banner.innerHTML = `<div>Patrol ${patrolIdx + 1} Cleared!</div><div style="font-size:0.95rem;color:#d1fae5">Score: ${score} — Click Next Patrol</div>`;
      banner.classList.remove('hidden');
    }

    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Left: Tactical Sonar Scope
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
    for (const r of [70, 140, 210]) {
      ctx.beginPath();
      ctx.arc(SUB_X, SUB_Y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Bearing line
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SUB_X, SUB_Y);
    ctx.lineTo(SUB_X + Math.cos(bearing) * 230, SUB_Y + Math.sin(bearing) * 230);
    ctx.stroke();

    // Sub icon
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(SUB_X, SUB_Y, 6, 0, Math.PI * 2);
    ctx.fill();

    // Targets (visible when pinged or within close range)
    for (const t of targets) {
      if (t.sunk) continue;
      const dist = Math.hypot(t.x - SUB_X, t.y - SUB_Y);
      if (pingTimer > 0 || dist < 135) {
        ctx.fillStyle = t.escort ? '#f43f5e' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Torpedoes
    ctx.fillStyle = '#38bdf8';
    for (const tp of activeTorps) {
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Right: Passive Hydrophone Waterfall Plot (0-360 deg)
    const wfX = 570, wfY = 40, wfW = 360, wfH = 450;
    ctx.strokeStyle = '#133d2e';
    ctx.strokeRect(wfX, wfY, wfW, wfH);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '11px monospace';
    ctx.fillText('PASSIVE HYDROPHONE BEARING-TIME PLOT (0 - 360 DEG)', wfX, wfY - 10);

    // Current bearing cursor on waterfall
    const curDeg = (((bearing * 180) / Math.PI) + 360) % 360;
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)';
    ctx.beginPath();
    ctx.moveTo(wfX + curDeg, wfY);
    ctx.lineTo(wfX + curDeg, wfY + wfH);
    ctx.stroke();

    waterfall.forEach((row, rIdx) => {
      const py = wfY + rIdx * 5;
      ctx.fillStyle = '#34d399';
      for (const deg of row) {
        ctx.fillRect(wfX + deg - 2, py, 4, 3);
      }
    });
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') { fireTorpedo(); e.preventDefault(); }
    if (e.code === 'KeyP') triggerPing();
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadPatrol(patrolIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadPatrol(patrolIdx + 1));
  document.getElementById('btn-ping').addEventListener('click', triggerPing);
  document.getElementById('btn-fire').addEventListener('click', fireTorpedo);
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

  loadPatrol(0);
  requestAnimationFrame(loop);
})();
