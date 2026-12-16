'use strict';

(() => {
  const canvas = document.getElementById('cs-canvas');
  const ctx = canvas.getContext('2d');

  const hudFreq = document.getElementById('hud-freq');
  const hudSnr = document.getElementById('hud-snr');
  const hudPkts = document.getElementById('hud-pkts');
  const hudHp = document.getElementById('hud-hp');
  const banner = document.getElementById('cs-banner');
  const modal = document.getElementById('cs-modal');

  const keys = {};
  let carrierX = 450;
  let packets = 0;
  let burstProg = 0;
  let integrity = 100;
  let jammers = [];
  let waterfall = [];
  let gameOver = false;
  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  function playMorseBeep(freq = 780) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      g.gain.setValueAtTime(0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.06);
    } catch (_) {}
  }

  function reset() {
    carrierX = 450;
    packets = 0;
    burstProg = 0;
    integrity = 100;
    waterfall = [];
    gameOver = false;
    jammers = [
      { x: 180, w: 90, vx: 130 },
      { x: 640, w: 110, vx: -155 }
    ];
    banner.classList.add('hidden');
  }

  let wfTimer = 0;
  let beepTimer = 0;
  function update(dt) {
    if (gameOver) return;

    if (keys['KeyA'] || keys['ArrowLeft']) carrierX -= 320 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) carrierX += 320 * dt;
    carrierX = Math.max(20, Math.min(canvas.width - 20, carrierX));

    // Escalate jammer count
    if (packets >= 5 && jammers.length < 3) {
      jammers.push({ x: 420, w: 85, vx: 190 });
    }

    let jammed = false;
    for (const j of jammers) {
      j.x += j.vx * dt;
      if (j.x < 10 || j.x + j.w > canvas.width - 10) j.vx *= -1;
      if (carrierX >= j.x && carrierX <= j.x + j.w) jammed = true;
    }

    const transmitting = Boolean(keys['Space']);
    if (transmitting) {
      if (jammed) {
        integrity = Math.max(0, integrity - 38 * dt);
        burstProg = Math.max(0, burstProg - 0.5 * dt);
      } else {
        burstProg += dt * 1.15;
        beepTimer += dt;
        if (beepTimer >= 0.11) {
          beepTimer = 0;
          playMorseBeep(680 + (carrierX / canvas.width) * 300);
        }
        if (burstProg >= 1.0) {
          burstProg = 0;
          packets++;
        }
      }
    } else if (jammed) {
      integrity = Math.max(0, integrity - 8 * dt);
    }

    if (integrity <= 0) {
      gameOver = true;
      banner.innerHTML = `<div style="color:#f43f5e">Carrier Jammed!</div><div style="font-size:0.95rem;color:#e2e8f0">Packets Transmitted: ${packets} — Press R to Retry</div>`;
      banner.classList.remove('hidden');
    }

    wfTimer += dt;
    if (wfTimer >= 0.05) {
      wfTimer = 0;
      waterfall.unshift({
        cx: carrierX,
        tx: transmitting,
        jams: jammers.map(j => ({ x: j.x, w: j.w }))
      });
      if (waterfall.length > 85) waterfall.pop();
    }

    const freqMHz = 140 + (carrierX / canvas.width) * 10;
    hudFreq.textContent = `${freqMHz.toFixed(2)} MHz`;
    hudSnr.textContent = jammed ? '-12 dB' : '+18 dB';
    hudSnr.style.color = jammed ? '#f43f5e' : '#22c55e';
    hudPkts.textContent = String(packets);
    hudHp.textContent = `${Math.round(integrity)}%`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Waterfall history
    waterfall.forEach((row, idx) => {
      const y = 70 + idx * 5;
      for (const j of row.jams) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.fillRect(j.x, y, j.w, 4);
      }
      ctx.fillStyle = row.tx ? '#06b6d4' : 'rgba(6, 182, 212, 0.25)';
      ctx.fillRect(row.cx - 3, y, 6, 4);
    });

    // Active Jammer Bands at top
    for (const j of jammers) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.5)';
      ctx.fillRect(j.x, 20, j.w, 42);
      ctx.strokeStyle = '#f43f5e';
      ctx.strokeRect(j.x, 20, j.w, 42);
    }

    // Carrier cursor & burst bar
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(carrierX, 14);
    ctx.lineTo(carrierX, 66);
    ctx.stroke();

    ctx.fillStyle = '#0a141f';
    ctx.fillRect(carrierX - 24, 6, 48, 8);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(carrierX - 24, 6, 48 * burstProg, 8);
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyR') reset();
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-reset').addEventListener('click', reset);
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

  reset();
  requestAnimationFrame(loop);
})();
