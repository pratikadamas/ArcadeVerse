(function () {
  'use strict';

  var TRACK_CAPACITY = 4;
  var state = {
    stage: 1,
    shunts: 0,
    score: 0,
    nextExit: 1,
    totalCards: 6,
    tracks: [[], [], []],
    exited: [],
    selectedTrack: null,
    paused: false,
    helpOpen: false,
    won: false
  };

  var el = {
    stage: document.getElementById('stage-val'),
    shunts: document.getElementById('shunts-val'),
    next: document.getElementById('next-val'),
    score: document.getElementById('score-val'),
    exitProgress: document.getElementById('exit-progress'),
    exitSlots: document.getElementById('exit-slots'),
    feedback: document.getElementById('feedback-msg'),
    modalHelp: document.getElementById('modal-help'),
    modalPause: document.getElementById('modal-pause'),
    modalWin: document.getElementById('modal-win'),
    winSummary: document.getElementById('win-summary')
  };

  function buildStageDeck(stage) {
    var count = Math.min(10, 5 + stage);
    var deck = [];
    for (var i = 1; i <= count; i++) {
      deck.push(i);
    }
    var seed = stage * 73 + 19;
    for (var j = deck.length - 1; j > 0; j--) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      var k = seed % (j + 1);
      var tmp = deck[j];
      deck[j] = deck[k];
      deck[k] = tmp;
    }
    return deck;
  }

  function loadStage(stageNum) {
    var deck = buildStageDeck(stageNum);
    state.stage = stageNum;
    state.shunts = 0;
    state.nextExit = 1;
    state.totalCards = deck.length;
    state.tracks = [[], [], []];
    state.exited = [];
    state.selectedTrack = null;
    state.paused = false;
    state.won = false;

    for (var i = 0; i < deck.length; i++) {
      var target = i % 3;
      if (state.tracks[target].length >= TRACK_CAPACITY) {
        target = (target + 1) % 3;
      }
      state.tracks[target].push(deck[i]);
    }
    setFeedback('Stage ' + stageNum + ' ready. Select a siding track (1, 2, or 3).');
    render();
  }

  function setFeedback(msg) {
    if (el.feedback) {
      el.feedback.textContent = msg;
    }
  }

  function flashRejected(trackIndex) {
    var card = document.querySelector('.siding-card[data-track="' + trackIndex + '"]');
    if (!card) return;
    card.classList.add('rejected');
    setTimeout(function () {
      card.classList.remove('rejected');
    }, 320);
  }

  function selectOrMove(trackIndex) {
    if (state.paused || state.helpOpen || state.won) return;

    if (state.selectedTrack === null) {
      if (state.tracks[trackIndex].length === 0) {
        setFeedback('Siding ' + (trackIndex + 1) + ' is empty.');
        return;
      }
      state.selectedTrack = trackIndex;
      var topCard = state.tracks[trackIndex][state.tracks[trackIndex].length - 1];
      setFeedback('Selected lantern #' + topCard + ' from Siding ' + (trackIndex + 1) + '.');
      render();
      return;
    }

    if (state.selectedTrack === trackIndex) {
      state.selectedTrack = null;
      setFeedback('Selection cleared.');
      render();
      return;
    }

    var dest = state.tracks[trackIndex];
    if (dest.length >= TRACK_CAPACITY) {
      flashRejected(trackIndex);
      setFeedback('Move rejected: Siding ' + (trackIndex + 1) + ' is full (' + TRACK_CAPACITY + '/' + TRACK_CAPACITY + '). Shunts unchanged.');
      state.selectedTrack = null;
      render();
      return;
    }

    var moved = state.tracks[state.selectedTrack].pop();
    dest.push(moved);
    state.shunts += 1;
    state.selectedTrack = null;
    setFeedback('Shunted lantern #' + moved + ' to Siding ' + (trackIndex + 1) + '.');
    render();
  }

  function dispatchExit() {
    if (state.paused || state.helpOpen || state.won) return;
    if (state.selectedTrack === null) {
      setFeedback('Select a siding track first before dispatching to Exit.');
      return;
    }
    var src = state.tracks[state.selectedTrack];
    if (src.length === 0) {
      state.selectedTrack = null;
      render();
      return;
    }
    var top = src[src.length - 1];
    if (top !== state.nextExit) {
      flashRejected(state.selectedTrack);
      setFeedback('Cannot exit #' + top + '. Next required ascending card is #' + state.nextExit + '.');
      return;
    }
    src.pop();
    state.exited.push(top);
    state.nextExit += 1;
    state.score += 100;
    state.selectedTrack = null;
    setFeedback('Dispatched lantern #' + top + ' to the ascending exit line.');

    if (state.exited.length === state.totalCards) {
      state.won = true;
      state.score += Math.max(50, 300 - state.shunts * 10);
      if (el.winSummary) {
        el.winSummary.textContent = 'Stage ' + state.stage + ' cleared in ' + state.shunts + ' shunts.';
      }
    }
    render();
  }

  function togglePause() {
    if (state.won || state.helpOpen) return;
    state.paused = !state.paused;
    render();
  }

  function toggleHelp(open) {
    state.helpOpen = typeof open === 'boolean' ? open : !state.helpOpen;
    render();
  }

  function render() {
    el.stage.textContent = String(state.stage);
    el.shunts.textContent = String(state.shunts);
    el.next.textContent = state.nextExit <= state.totalCards ? String(state.nextExit) : 'Done';
    el.score.textContent = String(state.score);
    el.exitProgress.textContent = state.exited.length + ' / ' + state.totalCards + ' dispatched';

    el.exitSlots.textContent = '';
    for (var e = 0; e < state.exited.length; e++) {
      var chip = document.createElement('span');
      chip.className = 'exit-chip';
      chip.textContent = '#' + state.exited[e];
      el.exitSlots.appendChild(chip);
    }

    for (var t = 0; t < 3; t++) {
      var cardEl = document.querySelector('.siding-card[data-track="' + t + '"]');
      var railEl = document.getElementById('track-' + t);
      var capEl = document.getElementById('cap-' + t);
      var track = state.tracks[t];

      cardEl.classList.toggle('selected', state.selectedTrack === t);
      capEl.textContent = track.length + ' / ' + TRACK_CAPACITY;
      railEl.textContent = '';

      for (var c = 0; c < track.length; c++) {
        var item = document.createElement('div');
        item.className = 'lantern-card' + (c === track.length - 1 ? ' top-card' : '');
        item.textContent = 'Lantern #' + track[c];
        railEl.appendChild(item);
      }
    }

    el.modalHelp.classList.toggle('hidden', !state.helpOpen);
    el.modalPause.classList.toggle('hidden', !state.paused);
    el.modalWin.classList.toggle('hidden', !state.won);
  }

  document.querySelectorAll('[data-select]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectOrMove(Number(btn.getAttribute('data-select')));
    });
  });

  document.getElementById('btn-exit').addEventListener('click', dispatchExit);
  document.getElementById('btn-restart').addEventListener('click', function () {
    loadStage(state.stage);
  });
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-help').addEventListener('click', function () {
    toggleHelp(true);
  });
  document.getElementById('btn-close-help').addEventListener('click', function () {
    toggleHelp(false);
  });
  document.getElementById('btn-next-stage').addEventListener('click', function () {
    loadStage(state.stage + 1);
  });

  document.addEventListener('keydown', function (event) {
    var key = event.key.toLowerCase();
    if (key === '1' || key === '2' || key === '3') {
      selectOrMove(Number(key) - 1);
    } else if (key === 'e') {
      dispatchExit();
    } else if (key === 'r') {
      loadStage(state.stage);
    } else if (key === 'p') {
      togglePause();
    } else if (key === 'h') {
      toggleHelp();
    }
  });

  loadStage(1);
})();
