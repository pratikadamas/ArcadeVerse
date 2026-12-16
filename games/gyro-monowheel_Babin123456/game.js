(function () {
  'use strict';

  const canvas = document.getElementById('gm-canvas');
  const ctx = canvas.getContext('2d');
  const courseEl = document.getElementById('gm-course');
  const speedEl = document.getElementById('gm-speed');
  const gerbilEl = document.getElementById('gm-gerbil');
  const modal = document.getElementById('gm-modal');

  let course = 1;
  let dist = 0;
  let speed = 0;
  let wheelAngle = 0;
  let gerbilAngle = 0;
  let gerbilVel = 0;
  let throttle = false;
  let brake = false;

  function tick() {
    if (throttle) {
      speed = Math.min(180, speed + 1.4);
      gerbilVel -= 0.008;
    } else if (brake) {
      speed = Math.max(0, speed - 2.4);
      gerbilVel += 0.025;
    } else {
      speed = Math.max(0, speed - 0.3);
    }

    // Pendulum restoration
    gerbilVel += -Math.sin(gerbilAngle) * 0.04;
    gerbilVel *= 0.94;
    gerbilAngle += gerbilVel;

    dist += speed * 0.05;
    wheelAngle += speed * 0.005;

    if (dist >= 1000) {
      course = (course % 10) + 1;
      dist = 0;
      gerbilAngle = 0;
      gerbilVel = 0;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Track
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 300);
    ctx.lineTo(canvas.width, 300);
    ctx.stroke();

    // Monowheel
    const cx = 140 + (dist / 1000) * 480;
    const cy = 240;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();

    // Inner carriage
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(gerbilAngle);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-14, 18, 28, 16);
    ctx.restore();

    courseEl.textContent = `Course ${course} / 10`;
    speedEl.textContent = `Speed: ${Math.round(speed)} km/h`;
    gerbilEl.textContent = `Gerbil: ${Math.round((gerbilAngle * 180) / Math.PI)} deg`;
    requestAnimationFrame(tick);
  }

  const tBtn = document.getElementById('gm-throttle-btn');
  const bBtn = document.getElementById('gm-brake-btn');
  tBtn.addEventListener('pointerdown', () => { throttle = true; });
  tBtn.addEventListener('pointerup', () => { throttle = false; });
  bBtn.addEventListener('pointerdown', () => { brake = true; });
  bBtn.addEventListener('pointerup', () => { brake = false; });

  document.getElementById('gm-reset-btn').addEventListener('click', () => {
    dist = 0; speed = 0; gerbilAngle = 0; gerbilVel = 0;
  });
  document.getElementById('gm-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('gm-close-modal').addEventListener('click', () => { modal.hidden = true; });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') throttle = true;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') brake = true;
    else if (e.key === 'Escape') modal.hidden = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') throttle = false;
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') brake = false;
  });

  tick();
})();
