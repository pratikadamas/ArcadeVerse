'use strict';

(() => {
  const canvas = document.getElementById('mg-canvas');
  const ctx = canvas.getContext('2d');

  const hudScen = document.getElementById('hud-scen');
  const hudFreq = document.getElementById('hud-freq');
  const hudMw = document.getElementById('hud-mw');
  const hudBat = document.getElementById('hud-bat');
  const hudTime = document.getElementById('hud-time');
  const banner = document.getElementById('mg-banner');
  const modal = document.getElementById('mg-modal');

  const SCENARIOS = [
    { name: 'Morning Ramp', baseLoad: 110, amp: 20 },
    { name: 'Cloud Cover', baseLoad: 125, amp: 30 },
    { name: 'Heatwave Spike', baseLoad: 145, amp: 35 },
    { name: 'Evening Peak', baseLoad: 150, amp: 40 },
    { name: 'Wind Gusts', baseLoad: 130, amp: 45 },
    { name: 'Storm Outage', baseLoad: 160, amp: 38 },
    { name: 'Industrial Surge', baseLoad: 165, amp: 42 },
    { name: 'Grid Emergency', baseLoad: 175, amp: 48 }
  ];

  let scenIdx = 0;
  let freq = 60.0;
  let batterySoc = 80;
  let timeLeft = 40;
  let elapsed = 0;
  let peakerOn = false;
  let hydroOn = false;
  let batteryMode = 0; // 0: idle, 1: discharge (+30), -1: charge (-20)
  let history = [];
  let finished = false;

  function loadScenario(idx) {
    scenIdx = (idx + SCENARIOS.length) % SCENARIOS.length;
    freq = 60.0;
    batterySoc = 80;
    timeLeft = 40;
    elapsed = 0;
    peakerOn = false;
    hydroOn = false;
    batteryMode = 0;
    history = [];
    finished = false;
    banner.classList.add('hidden');
    updateButtons();
  }

  function updateButtons() {
    document.getElementById('btn-peaker').classList.toggle('active', peakerOn);
    document.getElementById('btn-hydro').classList.toggle('active', hydroOn);
    const bBtn = document.getElementById('btn-battery');
    bBtn.classList.toggle('active', batteryMode !== 0);
    bBtn.textContent = batteryMode === 1 ? 'Bat: +30 (2)' : batteryMode === -1 ? 'Bat: -20 (2)' : 'Battery (2)';
  }

  let histTimer = 0;
  function update(dt) {
    if (finished) return;
    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);

    const sc = SCENARIOS[scenIdx];
    const solar = Math.max(5, 45 + Math.sin(elapsed * 0.5) * 25);
    const wind = Math.max(5, 35 + Math.cos(elapsed * 0.85) * 20);
    const load = sc.baseLoad + Math.sin(elapsed * 0.65) * sc.amp;

    let batOutput = 0;
    if (batteryMode === 1 && batterySoc > 0) {
      batOutput = 30;
      batterySoc = Math.max(0, batterySoc - 4 * dt);
    } else if (batteryMode === -1 && batterySoc < 100) {
      batOutput = -20;
      batterySoc = Math.min(100, batterySoc + 3.5 * dt);
    }

    const supply = solar + wind + (peakerOn ? 40 : 0) + (hydroOn ? 35 : 0) + batOutput;
    const imbalance = supply - load;

    // Swing equation inertia: df/dt proportional to imbalance
    freq += (imbalance * 0.0085) * dt;

    histTimer += dt;
    if (histTimer >= 0.15) {
      histTimer = 0;
      history.push({ supply, load, freq });
      if (history.length > 140) history.shift();
    }

    if (freq < 59.5 || freq > 60.5) {
      finished = true;
      banner.innerHTML = `<div style="color:#f43f5e">Grid Blackout! (${freq.toFixed(2)} Hz)</div><div style="font-size:0.95rem;color:#e2e8f0">Press R or Reset to retry</div>`;
      banner.classList.remove('hidden');
    } else if (timeLeft <= 0) {
      finished = true;
      banner.innerHTML = `<div>${sc.name} Stabilized!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Scenario</div>`;
      banner.classList.remove('hidden');
    }

    hudScen.textContent = `${scenIdx + 1} / ${SCENARIOS.length}`;
    hudFreq.textContent = `${freq.toFixed(2)} Hz`;
    hudFreq.style.color = Math.abs(freq - 60) > 0.3 ? '#f43f5e' : '#22c55e';
    hudMw.textContent = `${Math.round(supply)} / ${Math.round(load)} MW`;
    hudBat.textContent = `${Math.round(batterySoc)}%`;
    hudTime.textContent = `${Math.ceil(timeLeft)}s`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Supply vs Load Chart
    const gx = 40, gy = 40, gw = 860, gh = 260;
    ctx.strokeStyle = '#1e334a';
    ctx.strokeRect(gx, gy, gw, gh);

    if (history.length > 1) {
      const drawLine = (fn, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        history.forEach((h, i) => {
          const x = gx + (i / 140) * gw;
          const y = gy + gh - Math.min(1, Math.max(0, fn(h) / 240)) * gh;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      drawLine(h => h.load, '#f43f5e');
      drawLine(h => h.supply, '#22c55e');
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText('GREEN: SUPPLY (MW)   |   RED: DEMAND LOAD (MW)', gx, gy - 12);

    // Frequency Gauge (59.5 - 60.5 Hz)
    const fx = 140, fy = 380, fw = 660, fh = 34;
    ctx.fillStyle = '#0e1824';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = '#1e334a';
    ctx.strokeRect(fx, fy, fw, fh);

    // Safe center band
    ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
    ctx.fillRect(fx + fw * 0.25, fy, fw * 0.5, fh);

    const normF = Math.max(0, Math.min(1, (freq - 59.5) / 1.0));
    ctx.fillStyle = Math.abs(freq - 60) > 0.3 ? '#f43f5e' : '#eab308';
    ctx.fillRect(fx + normF * fw - 4, fy - 6, 8, fh + 12);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('59.50 Hz', fx - 10, fy + 54);
    ctx.fillText('60.00 Hz', fx + fw / 2 - 28, fy + 54);
    ctx.fillText('60.50 Hz', fx + fw - 48, fy + 54);
  }

  function togglePeaker() { peakerOn = !peakerOn; updateButtons(); }
  function toggleHydro() { hydroOn = !hydroOn; updateButtons(); }
  function cycleBattery() {
    batteryMode = batteryMode === 0 ? 1 : batteryMode === 1 ? -1 : 0;
    updateButtons();
  }

  document.getElementById('btn-prev').addEventListener('click', () => loadScenario(scenIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadScenario(scenIdx + 1));
  document.getElementById('btn-peaker').addEventListener('click', togglePeaker);
  document.getElementById('btn-battery').addEventListener('click', cycleBattery);
  document.getElementById('btn-hydro').addEventListener('click', toggleHydro);
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  window.addEventListener('keydown', e => {
    if (e.key === '1') togglePeaker();
    if (e.key === '2') cycleBattery();
    if (e.key === '3') toggleHydro();
    if (e.code === 'KeyR') loadScenario(scenIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadScenario(0);
  requestAnimationFrame(loop);
})();
