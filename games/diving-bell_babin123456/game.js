(function () {
  'use strict';

  const DIVES = [
    { name: 'Harbor Brig', targetDepth: 15 },
    { name: 'Shoal Schooner', targetDepth: 20 },
    { name: 'Kelp Cutter', targetDepth: 25 },
    { name: 'Coral Galleon', targetDepth: 30 },
    { name: 'Sunken Frigate', targetDepth: 35 },
    { name: 'Basalt Trench', targetDepth: 38 },
    { name: 'Ironclad Hull', targetDepth: 42 },
    { name: 'Abyssal Mailship', targetDepth: 45 },
    { name: 'Treasure Vault', targetDepth: 48 },
    { name: 'Deepest Wreck', targetDepth: 50 }
  ];

  const canvas = document.getElementById('bell-canvas');
  const ctx = canvas.getContext('2d');
  const depthSlider = document.getElementById('depth-slider');
  const compSlider = document.getElementById('comp-slider');
  const diveLabel = document.getElementById('dive-label');
  const depthLabel = document.getElementById('depth-label');
  const airLabel = document.getElementById('air-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let diveIdx = 0;
  let t = 0;

  function computeAirPocket(depth, compAtm) {
    const ambientAtm = 1 + depth / 10;
    const ratio = Math.min(1.0, compAtm / ambientAtm);
    return Math.round(ratio * 100);
  }

  function loadDive(idx) {
    diveIdx = (idx + DIVES.length) % DIVES.length;
    const d = DIVES[diveIdx];
    diveLabel.textContent = 'Dive ' + (diveIdx + 1) + ' / ' + DIVES.length + ' (' + d.name + ')';
    feedbackMsg.textContent = 'Descend to ' + d.targetDepth + ' m and equalize compressor pressure.';
  }

  function draw() {
    t += 0.03;
    const d = DIVES[diveIdx];
    const depth = parseFloat(depthSlider.value);
    const comp = parseFloat(compSlider.value);
    const airPct = computeAirPocket(depth, comp);

    depthLabel.textContent = 'Depth: ' + depth.toFixed(0) + ' m (Target: ' + d.targetDepth + ' m)';
    airLabel.textContent = 'Air Pocket: ' + airPct + '%';

    ctx.fillStyle = '#050f1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const bellX = canvas.width * 0.5 + Math.sin(t * 1.4) * 28;
    const bellY = 50 + depth * 5.2;

    // Tether cable
    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(canvas.width * 0.5, 0);
    ctx.lineTo(bellX, bellY - 24);
    ctx.stroke();

    // Brass diving bell
    ctx.fillStyle = '#b5892b';
    ctx.beginPath();
    ctx.arc(bellX, bellY, 26, Math.PI, 0);
    ctx.lineTo(bellX + 26, bellY + 22);
    ctx.lineTo(bellX - 26, bellY + 22);
    ctx.closePath();
    ctx.fill();

    // Target wreck crate
    const wreckY = 50 + d.targetDepth * 5.2 + 30;
    ctx.fillStyle = '#d29922';
    ctx.fillRect(canvas.width * 0.5 - 20, wreckY, 40, 22);

    requestAnimationFrame(draw);
  }

  document.getElementById('grapple-btn').addEventListener('click', function () {
    const d = DIVES[diveIdx];
    const depth = parseFloat(depthSlider.value);
    const comp = parseFloat(compSlider.value);
    const airPct = computeAirPocket(depth, comp);
    if (Math.abs(depth - d.targetDepth) <= 3 && airPct >= 75) {
      feedbackMsg.textContent = 'Salvage secured! Advancing to next dive.';
      loadDive(diveIdx + 1);
    } else {
      feedbackMsg.textContent = 'Adjust depth near ' + d.targetDepth + ' m and keep Air Pocket >= 75%.';
    }
  });

  document.getElementById('next-btn').addEventListener('click', function () {
    loadDive(diveIdx + 1);
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadDive(0);
  draw();
})();
