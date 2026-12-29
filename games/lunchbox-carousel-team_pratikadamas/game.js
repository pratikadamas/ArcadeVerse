(function () {
  'use strict';

  var canvas = document.getElementById('lct-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('lct-score');
  var roundEl = document.getElementById('lct-round');
  var p1El = document.getElementById('lct-p1');
  var p2El = document.getElementById('lct-p2');
  var pauseBtn = document.getElementById('lct-pause-btn');
  var restartBtn = document.getElementById('lct-restart-btn');
  var helpBtn = document.getElementById('lct-help-btn');
  var closeHelpBtn = document.getElementById('lct-close-help');
  var modalEl = document.getElementById('lct-modal');

  var MAINS = ['BENTO', 'WRAP', 'SALAD', 'NOODLE'];
  var SIDES = ['FRUIT', 'MISO', 'YOGURT', 'TEA'];
  var COLORS = {
    BENTO: '#f59e0b',
    WRAP: '#38bdf8',
    SALAD: '#22c55e',
    NOODLE: '#a855f7',
    FRUIT: '#ef4444',
    MISO: '#eab308',
    YOGURT: '#f472b6',
    TEA: '#14b8a6'
  };

  var state = {
    score: 0,
    round: 1,
    p1Index: 0,
    p2Index: 0,
    targetMain: 'BENTO',
    targetSide: 'FRUIT',
    p1Confirmed: false,
    p2Confirmed: false,
    paused: false
  };

  function setupRound(round) {
    state.targetMain = MAINS[(round * 3) % MAINS.length];
    state.targetSide = SIDES[(round * 5) % SIDES.length];
    state.p1Confirmed = false;
    state.p2Confirmed = false;
  }

  function resetGame() {
    state.score = 0;
    state.round = 1;
    state.p1Index = 0;
    state.p2Index = 0;
    state.paused = false;
    setupRound(1);
    pauseBtn.textContent = 'Pause';
    updateHud();
    draw();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    roundEl.textContent = String(state.round);
    p1El.textContent = state.p1Confirmed ? 'YES' : 'NO';
    p2El.textContent = state.p2Confirmed ? 'YES' : 'NO';
  }

  function tryAdvanceRound() {
    if (!state.p1Confirmed || !state.p2Confirmed) return;
    var p1Item = MAINS[state.p1Index];
    var p2Item = SIDES[state.p2Index];
    if (p1Item === state.targetMain && p2Item === state.targetSide) {
      state.score += 50 * state.round;
      state.round += 1;
      setupRound(state.round);
    } else {
      state.p1Confirmed = false;
      state.p2Confirmed = false;
    }
    updateHud();
  }

  function drawCarousel(cx, cy, items, activeIdx, confirmed, title) {
    ctx.beginPath();
    ctx.arc(cx, cy, 105, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = confirmed ? '#22c55e' : '#475569';
    ctx.stroke();

    for (var i = 0; i < items.length; i++) {
      var a = ((i - activeIdx) * Math.PI) / 2;
      var ix = cx + Math.cos(a) * 62;
      var iy = cy + Math.sin(a) * 62;
      var isSel = i === activeIdx;

      ctx.beginPath();
      ctx.arc(ix, iy, 28, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? COLORS[items[i]] : '#0f172a';
      ctx.fill();
      ctx.lineWidth = isSel ? 3 : 1.5;
      ctx.strokeStyle = isSel ? '#f8fafc' : COLORS[items[i]];
      ctx.stroke();

      ctx.fillStyle = isSel ? '#020617' : '#e2e8f0';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(items[i], ix, iy);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy - 122);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Target Order Banner
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(canvas.width / 2 - 140, 20, 280, 48);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(canvas.width / 2 - 140, 20, 280, 48);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ORDER: ' + state.targetMain + ' + ' + state.targetSide, canvas.width / 2, 48);

    drawCarousel(190, 240, MAINS, state.p1Index, state.p1Confirmed, 'P1 MAIN DISH');
    drawCarousel(canvas.width - 190, 240, SIDES, state.p2Index, state.p2Confirmed, 'P2 SIDE ITEM');

    if (state.paused) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (state.paused) return;

    if (e.code === 'KeyA') {
      state.p1Index = (state.p1Index - 1 + MAINS.length) % MAINS.length;
      state.p1Confirmed = false;
    } else if (e.code === 'KeyD') {
      state.p1Index = (state.p1Index + 1) % MAINS.length;
      state.p1Confirmed = false;
    } else if (e.code === 'Space') {
      state.p1Confirmed = !state.p1Confirmed;
      tryAdvanceRound();
    }

    if (e.code === 'ArrowLeft') {
      state.p2Index = (state.p2Index - 1 + SIDES.length) % SIDES.length;
      state.p2Confirmed = false;
    } else if (e.code === 'ArrowRight') {
      state.p2Index = (state.p2Index + 1) % SIDES.length;
      state.p2Confirmed = false;
    } else if (e.code === 'Enter') {
      state.p2Confirmed = !state.p2Confirmed;
      tryAdvanceRound();
    }

    updateHud();
    draw();
  });

  pauseBtn.addEventListener('click', function () {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    draw();
  });
  restartBtn.addEventListener('click', resetGame);
  helpBtn.addEventListener('click', function () {
    state.paused = true;
    modalEl.hidden = false;
    draw();
  });
  closeHelpBtn.addEventListener('click', function () {
    modalEl.hidden = true;
    state.paused = false;
    pauseBtn.textContent = 'Pause';
    draw();
  });

  resetGame();
})();
