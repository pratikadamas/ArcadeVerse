(function () {
  'use strict';

  const FLIGHTS = [
    { name: 'Millbrook Step', levels: [6.0, 2.0, 2.0], rafts: 2, reservoir: 100 },
    { name: 'Timber Gorge', levels: [8.0, 4.0, 1.5], rafts: 2, reservoir: 90 },
    { name: 'Cedar Ridge', levels: [9.0, 5.0, 2.0], rafts: 3, reservoir: 85 },
    { name: 'Pine Valley', levels: [7.5, 3.0, 1.0], rafts: 3, reservoir: 80 },
    { name: 'Granite Cut', levels: [10.0, 6.0, 2.5], rafts: 3, reservoir: 75 },
    { name: 'Alder Falls', levels: [8.5, 4.5, 1.5], rafts: 4, reservoir: 75 },
    { name: 'Barge Summit', levels: [11.0, 6.5, 2.0], rafts: 4, reservoir: 70 },
    { name: 'Ironwood Lock', levels: [9.5, 5.0, 1.5], rafts: 4, reservoir: 70 },
    { name: 'Spruce Terrace', levels: [10.5, 5.5, 2.0], rafts: 5, reservoir: 65 },
    { name: 'Cascade Flight', levels: [12.0, 7.0, 2.5], rafts: 5, reservoir: 65 },
    { name: 'Highland Weir', levels: [11.5, 6.0, 1.5], rafts: 5, reservoir: 60 },
    { name: 'Grand Aqueduct', levels: [12.5, 6.5, 2.0], rafts: 6, reservoir: 60 }
  ];

  const canvas = document.getElementById('sluice-canvas');
  const ctx = canvas.getContext('2d');
  const flightLabel = document.getElementById('flight-label');
  const reservoirLabel = document.getElementById('reservoir-label');
  const raftLabel = document.getElementById('raft-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let flightIdx = 0;
  let levels = [6.0, 2.0, 2.0];
  let reservoir = 100;
  let raftPos = 0; // chamber 0, 1, 2
  let dispatched = 0;

  function loadFlight(idx) {
    flightIdx = (idx + FLIGHTS.length) % FLIGHTS.length;
    const f = FLIGHTS[flightIdx];
    levels = f.levels.slice();
    reservoir = f.reservoir;
    raftPos = 0;
    dispatched = 0;
    render();
  }

  function render() {
    const f = FLIGHTS[flightIdx];
    flightLabel.textContent = 'Flight ' + (flightIdx + 1) + ' / ' + FLIGHTS.length + ' (' + f.name + ')';
    reservoirLabel.textContent = 'Summit Reservoir: ' + reservoir.toFixed(0) + '%';
    raftLabel.textContent = 'Rafts Dispatched: ' + dispatched + ' / ' + f.rafts;

    ctx.fillStyle = '#070e16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const w = 180;
    const gap = 40;
    const startX = 70;
    const baseY = 330;
    const scaleY = 20;

    for (let i = 0; i < 3; i++) {
      const x = startX + i * (w + gap);
      const h = levels[i] * scaleY;

      ctx.strokeStyle = '#304863';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 60, w, baseY - 60);

      ctx.fillStyle = 'rgba(56, 139, 253, 0.55)';
      ctx.fillRect(x + 2, baseY - h, w - 4, h);

      ctx.fillStyle = '#e6edf3';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('Chamber ' + (i + 1) + ': ' + levels[i].toFixed(1) + 'm', x + 16, 48);

      if (raftPos === i) {
        ctx.fillStyle = '#d29922';
        ctx.fillRect(x + 40, baseY - h - 14, 100, 14);
      }
    }
  }

  document.getElementById('valve-1-btn').addEventListener('click', function () {
    const avg = (levels[0] + levels[1]) * 0.5;
    levels[0] = avg;
    levels[1] = avg;
    feedbackMsg.textContent = 'Equalized Chambers 1 & 2 to ' + avg.toFixed(2) + ' m (volume conserved).';
    render();
  });

  document.getElementById('valve-2-btn').addEventListener('click', function () {
    const avg = (levels[1] + levels[2]) * 0.5;
    levels[1] = avg;
    levels[2] = avg;
    feedbackMsg.textContent = 'Equalized Chambers 2 & 3 to ' + avg.toFixed(2) + ' m (volume conserved).';
    render();
  });

  document.getElementById('fill-btn').addEventListener('click', function () {
    if (reservoir >= 10) {
      reservoir -= 10;
      levels[0] = Math.min(12.5, levels[0] + 2.5);
      feedbackMsg.textContent = 'Summit feed added 2.5 m to Chamber 1.';
    } else {
      feedbackMsg.textContent = 'Summit reservoir depleted!';
    }
    render();
  });

  document.getElementById('advance-btn').addEventListener('click', function () {
    const f = FLIGHTS[flightIdx];
    if (raftPos === 0 && Math.abs(levels[0] - levels[1]) <= 0.3) {
      raftPos = 1;
      feedbackMsg.textContent = 'Raft moved to Chamber 2.';
    } else if (raftPos === 1 && Math.abs(levels[1] - levels[2]) <= 0.3) {
      raftPos = 2;
      dispatched += 1;
      feedbackMsg.textContent = 'Raft dispatched! (' + dispatched + '/' + f.rafts + ')';
      if (dispatched >= f.rafts) {
        feedbackMsg.textContent = 'Flight complete! Advancing to next lock flight.';
        loadFlight(flightIdx + 1);
        return;
      }
      raftPos = 0;
    } else {
      feedbackMsg.textContent = 'Equalize adjacent chambers within 0.3 m before moving the raft.';
    }
    render();
  });

  document.getElementById('next-btn').addEventListener('click', function () {
    loadFlight(flightIdx + 1);
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  loadFlight(0);
})();
