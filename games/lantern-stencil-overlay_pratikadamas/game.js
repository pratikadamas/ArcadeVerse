(function () {
  'use strict';

  var SIZE = 4;

  var BASE_MASKS = [
    [
      [1, 1, 0, 1],
      [1, 0, 1, 1],
      [1, 1, 1, 0],
      [0, 1, 1, 1]
    ],
    [
      [1, 0, 1, 1],
      [1, 1, 0, 1],
      [0, 1, 1, 1],
      [1, 1, 1, 0]
    ],
    [
      [1, 1, 1, 0],
      [0, 1, 1, 1],
      [1, 1, 0, 1],
      [1, 0, 1, 1]
    ]
  ];

  var STAGES = [
    { solution: [0, 1, 2], start: [1, 3, 0] },
    { solution: [1, 2, 3], start: [2, 0, 1] },
    { solution: [2, 0, 1], start: [0, 2, 3] },
    { solution: [3, 1, 0], start: [1, 3, 2] }
  ];

  var state = {
    stageIndex: 0,
    rotations: [0, 0, 0],
    targetMask: [],
    selectedPlate: 0,
    moves: 0,
    score: 0,
    paused: false,
    helpOpen: false,
    won: false
  };

  var el = {
    stage: document.getElementById('stage-val'),
    moves: document.getElementById('moves-val'),
    match: document.getElementById('match-val'),
    score: document.getElementById('score-val'),
    combined: document.getElementById('combined-grid'),
    target: document.getElementById('target-grid'),
    plates: document.getElementById('plates-container'),
    status: document.getElementById('status-msg'),
    modalHelp: document.getElementById('modal-help'),
    modalPause: document.getElementById('modal-pause'),
    modalWin: document.getElementById('modal-win'),
    winSummary: document.getElementById('win-summary')
  };

  function rotateMatrix(matrix, quarterTurns) {
    var turns = ((quarterTurns % 4) + 4) % 4;
    var current = matrix.map(function (row) { return row.slice(); });
    for (var t = 0; t < turns; t++) {
      var next = [];
      for (var r = 0; r < SIZE; r++) {
        next.push([]);
        for (var c = 0; c < SIZE; c++) {
          next[r][c] = current[SIZE - 1 - c][r];
        }
      }
      current = next;
    }
    return current;
  }

  function computeCombinedMask(rotations) {
    var rotated = [];
    for (var i = 0; i < BASE_MASKS.length; i++) {
      rotated.push(rotateMatrix(BASE_MASKS[i], rotations[i]));
    }
    var out = [];
    for (var r = 0; r < SIZE; r++) {
      var row = [];
      for (var c = 0; c < SIZE; c++) {
        var open = 1;
        for (var p = 0; p < rotated.length; p++) {
          open = open & rotated[p][r][c];
        }
        row.push(open);
      }
      out.push(row);
    }
    return out;
  }

  function loadStage(index) {
    var idx = index % STAGES.length;
    var cfg = STAGES[idx];
    state.stageIndex = idx;
    state.rotations = cfg.start.slice();
    state.targetMask = computeCombinedMask(cfg.solution);
    state.selectedPlate = 0;
    state.moves = 0;
    state.paused = false;
    state.won = false;
    if (el.status) {
      el.status.textContent = 'Stage ' + (idx + 1) + ' loaded. Rotate plates to match the target glyph.';
    }
    render();
  }

  function rotatePlate(plateIndex, delta) {
    if (state.paused || state.helpOpen || state.won) return;
    state.selectedPlate = plateIndex;
    state.rotations[plateIndex] = (state.rotations[plateIndex] + delta + 4) % 4;
    state.moves += 1;

    var combined = computeCombinedMask(state.rotations);
    var matches = 0;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (combined[r][c] === state.targetMask[r][c]) matches += 1;
      }
    }

    if (matches === SIZE * SIZE) {
      state.won = true;
      state.score += Math.max(100, 400 - state.moves * 15);
      if (el.winSummary) {
        el.winSummary.textContent = 'Stage ' + (state.stageIndex + 1) + ' solved in ' + state.moves + ' rotations.';
      }
      if (el.status) {
        el.status.textContent = 'Exact glyph silhouette revealed.';
      }
    } else if (el.status) {
      el.status.textContent = 'Rotated Plate ' + (plateIndex + 1) + ' to ' + (state.rotations[plateIndex] * 90) + ' deg.';
    }
    render();
  }

  function render() {
    var combined = computeCombinedMask(state.rotations);
    var matches = 0;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (combined[r][c] === state.targetMask[r][c]) matches += 1;
      }
    }
    var pct = Math.round((matches / (SIZE * SIZE)) * 100);

    el.stage.textContent = String(state.stageIndex + 1);
    el.moves.textContent = String(state.moves);
    el.match.textContent = pct + '%';
    el.score.textContent = String(state.score);

    el.combined.textContent = '';
    el.target.textContent = '';
    for (var rr = 0; rr < SIZE; rr++) {
      for (var cc = 0; cc < SIZE; cc++) {
        var cCell = document.createElement('div');
        cCell.className = 'lso-cell' + (combined[rr][cc] ? ' lit' : '');
        el.combined.appendChild(cCell);

        var tCell = document.createElement('div');
        tCell.className = 'lso-cell' + (state.targetMask[rr][cc] ? ' target-on' : '');
        el.target.appendChild(tCell);
      }
    }

    el.plates.textContent = '';
    for (var p = 0; p < BASE_MASKS.length; p++) {
      (function (plateIdx) {
        var card = document.createElement('article');
        card.className = 'lso-plate-card' + (state.selectedPlate === plateIdx ? ' active' : '');

        var head = document.createElement('div');
        head.className = 'lso-plate-head';
        var title = document.createElement('strong');
        title.textContent = 'Plate ' + (plateIdx + 1);
        var deg = document.createElement('span');
        deg.textContent = (state.rotations[plateIdx] * 90) + ' deg';
        head.appendChild(title);
        head.appendChild(deg);

        var mini = document.createElement('div');
        mini.className = 'lso-mini-grid';
        var rotated = rotateMatrix(BASE_MASKS[plateIdx], state.rotations[plateIdx]);
        for (var mr = 0; mr < SIZE; mr++) {
          for (var mc = 0; mc < SIZE; mc++) {
            var mcEl = document.createElement('div');
            mcEl.className = 'lso-mini-cell' + (rotated[mr][mc] ? ' open' : '');
            mini.appendChild(mcEl);
          }
        }

        var controls = document.createElement('div');
        controls.className = 'lso-plate-controls';
        var btnL = document.createElement('button');
        btnL.type = 'button';
        btnL.textContent = 'Rotate -90';
        btnL.addEventListener('click', function () { rotatePlate(plateIdx, -1); });
        var btnR = document.createElement('button');
        btnR.type = 'button';
        btnR.textContent = 'Rotate +90';
        btnR.addEventListener('click', function () { rotatePlate(plateIdx, 1); });
        controls.appendChild(btnL);
        controls.appendChild(btnR);

        card.appendChild(head);
        card.appendChild(mini);
        card.appendChild(controls);
        el.plates.appendChild(card);
      })(p);
    }

    el.modalHelp.classList.toggle('hidden', !state.helpOpen);
    el.modalPause.classList.toggle('hidden', !state.paused);
    el.modalWin.classList.toggle('hidden', !state.won);
  }

  document.getElementById('btn-help').addEventListener('click', function () {
    state.helpOpen = true;
    render();
  });
  document.getElementById('btn-close-help').addEventListener('click', function () {
    state.helpOpen = false;
    render();
  });
  document.getElementById('btn-pause').addEventListener('click', function () {
    if (!state.won && !state.helpOpen) {
      state.paused = !state.paused;
      render();
    }
  });
  document.getElementById('btn-resume').addEventListener('click', function () {
    state.paused = false;
    render();
  });
  document.getElementById('btn-restart').addEventListener('click', function () {
    loadStage(state.stageIndex);
  });
  document.getElementById('btn-next').addEventListener('click', function () {
    loadStage(state.stageIndex + 1);
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3') {
      state.selectedPlate = Number(k) - 1;
      render();
    } else if (k === 'q' || k === 'arrowleft') {
      rotatePlate(state.selectedPlate, -1);
    } else if (k === 'e' || k === 'arrowright') {
      rotatePlate(state.selectedPlate, 1);
    } else if (k === 'r') {
      loadStage(state.stageIndex);
    } else if (k === 'p') {
      if (!state.won && !state.helpOpen) {
        state.paused = !state.paused;
        render();
      }
    } else if (k === 'h') {
      state.helpOpen = !state.helpOpen;
      render();
    }
  });

  loadStage(0);
})();
