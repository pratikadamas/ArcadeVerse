(function () {
  'use strict';

  const WORD_POOL = [
    'Linen', 'Cedar', 'Brass', 'Slate', 'Moss', 'Amber',
    'Flint', 'Birch', 'Ochre', 'Cinder', 'Reed', 'Pebble',
  ];
  const TEXTURES = ['stripe', 'grid', 'dots'];

  const state = {
    round: 1,
    score: 0,
    phase: 'memorize',
    paused: false,
    selectedClip: 0,
    clips: [],
    guesses: [],
    trayWords: [],
    feedback: null,
  };

  const els = {
    roundNum: document.getElementById('round-num'),
    scoreVal: document.getElementById('score-val'),
    phaseLabel: document.getElementById('phase-label'),
    clipCount: document.getElementById('clip-count'),
    statusMsg: document.getElementById('status-msg'),
    rail: document.getElementById('tags-rail'),
    tray: document.getElementById('label-tray'),
    btnHide: document.getElementById('btn-hide'),
    btnCheck: document.getElementById('btn-check'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnRestart: document.getElementById('btn-restart'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    pauseOverlay: document.getElementById('pause-overlay'),
    helpModal: document.getElementById('help-modal'),
  };

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function startRound(roundNum) {
    state.round = roundNum;
    state.phase = 'memorize';
    state.selectedClip = 0;
    state.feedback = null;

    const chosen = shuffle(WORD_POOL).slice(0, 6);
    const textureOrder = ['stripe', 'stripe', 'grid', 'grid', 'dots', 'dots'];
    const mixedTextures = shuffle(textureOrder);

    state.clips = chosen.map((label, idx) => ({
      clipPos: idx + 1,
      label,
      texture: mixedTextures[idx],
    }));
    state.guesses = new Array(6).fill(null);
    state.trayWords = shuffle(chosen);

    els.btnHide.classList.remove('hidden');
    els.btnCheck.classList.add('hidden');
    els.btnNext.classList.add('hidden');
    els.statusMsg.textContent = 'Memorize each label, its texture, and its exact clip number (shared textures repeat!).';
    render();
  }

  function hideLabels() {
    if (state.phase !== 'memorize' || state.paused) return;
    state.phase = 'recall';
    els.btnHide.classList.add('hidden');
    els.btnCheck.classList.remove('hidden');
    els.statusMsg.textContent = 'Labels hidden! Use texture and clip position to reconstruct every tag.';
    render();
  }

  function assignLabel(word) {
    if (state.phase !== 'recall' || state.paused) return;
    state.guesses[state.selectedClip] = word;
    state.feedback = null;
    if (state.selectedClip < state.clips.length - 1) {
      state.selectedClip++;
    }
    render();
  }

  function verifyTags() {
    if (state.phase !== 'recall' || state.paused) return;
    let right = 0;
    const fb = state.clips.map((clip, idx) => {
      const ok = state.guesses[idx] === clip.label;
      if (ok) right++;
      return ok;
    });
    state.feedback = fb;
    if (right === state.clips.length) {
      state.phase = 'solved';
      const pts = 120 + state.round * 25;
      state.score += pts;
      els.btnCheck.classList.add('hidden');
      els.btnNext.classList.remove('hidden');
      els.statusMsg.textContent = `Every hanging tag matched by texture and clip position (+${pts} pts)!`;
    } else {
      els.statusMsg.textContent = `${right}/${state.clips.length} clips matched. Adjust red tags and verify again.`;
    }
    render();
  }

  function togglePause() {
    state.paused = !state.paused;
    els.pauseOverlay.classList.toggle('hidden', !state.paused);
    els.btnPause.textContent = state.paused ? 'Resume' : 'Pause';
  }

  function render() {
    els.roundNum.textContent = String(state.round);
    els.scoreVal.textContent = String(state.score);
    els.phaseLabel.textContent = state.phase.charAt(0).toUpperCase() + state.phase.slice(1);
    els.clipCount.textContent = String(state.clips.length);

    els.rail.innerHTML = '';
    state.clips.forEach((clip, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'tag-card';
      card.dataset.texture = clip.texture;
      if (state.phase === 'recall' && state.selectedClip === idx) card.classList.add('selected');
      if (state.feedback) card.classList.add(state.feedback[idx] ? 'correct' : 'wrong');

      const shown = state.phase === 'memorize'
        ? clip.label
        : (state.guesses[idx] || '???');
      card.innerHTML = `<span class="clip-num">Clip #${clip.clipPos}</span><span class="tag-label">${shown}</span><span class="tag-texture-name">${clip.texture}</span>`;
      card.addEventListener('click', () => {
        state.selectedClip = idx;
        render();
      });
      els.rail.appendChild(card);
    });

    els.tray.innerHTML = '';
    state.trayWords.forEach((word) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'label-btn';
      btn.textContent = word;
      btn.disabled = state.phase !== 'recall';
      btn.addEventListener('click', () => assignLabel(word));
      els.tray.appendChild(btn);
    });
  }

  function onKeyDown(e) {
    const lower = e.key.toLowerCase();
    if (e.key === 'Escape') return els.helpModal.classList.add('hidden');
    if (lower === 'p') return togglePause();
    if (lower === 'h') return els.helpModal.classList.toggle('hidden');
    if (lower === 'r') {
      state.score = 0;
      return startRound(1);
    }
    if (e.key === 'Enter') {
      if (state.phase === 'memorize') hideLabels();
      else if (state.phase === 'recall') verifyTags();
      else startRound(state.round + 1);
      return;
    }
    if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
      state.selectedClip = Number(e.key) - 1;
      render();
    } else if (e.key === 'ArrowLeft') {
      state.selectedClip = (state.selectedClip + 5) % 6;
      render();
    } else if (e.key === 'ArrowRight') {
      state.selectedClip = (state.selectedClip + 1) % 6;
      render();
    }
  }

  els.btnHide.addEventListener('click', hideLabels);
  els.btnCheck.addEventListener('click', verifyTags);
  els.btnNext.addEventListener('click', () => startRound(state.round + 1));
  els.btnPause.addEventListener('click', togglePause);
  els.btnResume.addEventListener('click', togglePause);
  els.btnRestart.addEventListener('click', () => {
    state.score = 0;
    startRound(1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
  document.addEventListener('keydown', onKeyDown);

  startRound(1);
})();
