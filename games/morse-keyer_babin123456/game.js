(() => {
  const MORSE = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
    I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
    Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
    Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--',
    '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  };
  const REVERSE_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

  const RELAYS = [
    'SOS', 'CQ', 'GALE', 'BUOY', 'REEF', 'PORT',
    'FOG7', 'TIDE', 'HARBOR', 'RESCUE', 'BEACON', 'MAYDAY',
  ];

  const state = {
    levelIdx: 0,
    wpm: 14,
    toneHz: 680,
    staticPct: 20,
    keyDownAt: null,
    commitTimer: null,
    symbols: '',
    decoded: '',
    won: false,
    trace: new Array(120).fill(0),
  };

  const els = {
    level: document.getElementById('hud-level'),
    wpm: document.getElementById('hud-wpm'),
    acc: document.getElementById('hud-acc'),
    stat: document.getElementById('hud-static'),
    targetText: document.getElementById('target-text'),
    targetMorse: document.getElementById('target-morse'),
    liveSymbols: document.getElementById('live-symbols'),
    decodedText: document.getElementById('decoded-text'),
    btnKey: document.getElementById('btn-key'),
    btnListen: document.getElementById('btn-listen'),
    btnBack: document.getElementById('btn-backspace'),
    btnClear: document.getElementById('btn-clear'),
    btnNext: document.getElementById('btn-next'),
    btnCheat: document.getElementById('btn-cheat'),
    cheatPanel: document.getElementById('cheat-panel'),
    cheatGrid: document.getElementById('cheat-grid'),
    ctrlWpm: document.getElementById('ctrl-wpm'),
    ctrlTone: document.getElementById('ctrl-tone'),
    ctrlStatic: document.getElementById('ctrl-static'),
    valWpm: document.getElementById('val-wpm'),
    valTone: document.getElementById('val-tone'),
    valStatic: document.getElementById('val-static'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
    canvas: document.getElementById('scope-canvas'),
  };
  const ctx = els.canvas.getContext('2d');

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
  let activeOsc = null;
  let activeGain = null;

  function ensureAudio() {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    if (!AudioC) return null;
    if (!audioCtx) audioCtx = new AudioC();
    return audioCtx;
  }

  function startTone() {
    const ac = ensureAudio();
    if (!ac || activeOsc) return;
    activeOsc = ac.createOscillator();
    activeGain = ac.createGain();
    activeOsc.type = 'sine';
    activeOsc.frequency.value = state.toneHz;
    activeGain.gain.setValueAtTime(0.12, ac.currentTime);
    activeOsc.connect(activeGain);
    activeGain.connect(ac.destination);
    activeOsc.start();
  }

  function stopTone() {
    if (activeOsc && audioCtx) {
      activeGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.02);
      activeOsc.stop(audioCtx.currentTime + 0.025);
      activeOsc = null;
      activeGain = null;
    }
  }

  function encodeText(txt) {
    return txt.split('').map((c) => MORSE[c] || '').join(' ');
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.symbols = '';
    state.decoded = '';
    state.won = false;
    els.btnNext.disabled = true;
    const target = RELAYS[idx];
    els.level.textContent = `${idx + 1} / ${RELAYS.length}`;
    els.targetText.textContent = target;
    els.targetMorse.textContent = encodeText(target);
    els.status.textContent = `Key transmission "${target}" using dit/dah cadence.`;
    renderBuffer();
  }

  function renderBuffer() {
    els.liveSymbols.textContent = state.symbols || '--';
    els.decodedText.textContent = state.decoded;
    const target = RELAYS[state.levelIdx];
    let matches = 0;
    for (let i = 0; i < Math.min(target.length, state.decoded.length); i++) {
      if (target[i] === state.decoded[i]) matches++;
    }
    const acc = state.decoded.length > 0 ? Math.round((matches / Math.max(target.length, state.decoded.length)) * 100) : 100;
    els.acc.textContent = `${acc}%`;

    if (state.decoded === target && !state.won) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= RELAYS.length - 1;
      els.status.textContent = `Transmission "${target}" relayed cleanly!`;
    }
  }

  function commitSymbols() {
    if (!state.symbols) return;
    const ch = REVERSE_MORSE[state.symbols] || '?';
    state.decoded += ch;
    state.symbols = '';
    renderBuffer();
  }

  function keyDown() {
    if (state.keyDownAt !== null) return;
    if (state.commitTimer) { clearTimeout(state.commitTimer); state.commitTimer = null; }
    state.keyDownAt = performance.now();
    els.btnKey.classList.add('down');
    startTone();
  }

  function keyUp() {
    if (state.keyDownAt === null) return;
    const dur = performance.now() - state.keyDownAt;
    state.keyDownAt = null;
    els.btnKey.classList.remove('down');
    stopTone();

    const ditMs = 1200 / state.wpm;
    const sym = dur >= ditMs * 2.0 ? '-' : '.';
    state.symbols += sym;
    renderBuffer();

    state.commitTimer = setTimeout(commitSymbols, ditMs * 3.2);
  }

  els.btnKey.addEventListener('pointerdown', keyDown);
  window.addEventListener('pointerup', keyUp);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      keyDown();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      keyUp();
    }
  });

  els.btnBack.addEventListener('click', () => {
    if (state.symbols) state.symbols = state.symbols.slice(0, -1);
    else state.decoded = state.decoded.slice(0, -1);
    renderBuffer();
  });
  els.btnClear.addEventListener('click', () => {
    state.symbols = '';
    state.decoded = '';
    renderBuffer();
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < RELAYS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnCheat.addEventListener('click', () => els.cheatPanel.classList.toggle('hidden'));
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  els.ctrlWpm.addEventListener('input', () => {
    state.wpm = parseInt(els.ctrlWpm.value, 10);
    els.valWpm.textContent = String(state.wpm);
    els.wpm.textContent = String(state.wpm);
  });
  els.ctrlTone.addEventListener('input', () => {
    state.toneHz = parseInt(els.ctrlTone.value, 10);
    els.valTone.textContent = String(state.toneHz);
  });
  els.ctrlStatic.addEventListener('input', () => {
    state.staticPct = parseInt(els.ctrlStatic.value, 10);
    els.valStatic.textContent = `${state.staticPct}%`;
    els.stat.textContent = `${state.staticPct}%`;
  });

  els.btnListen.addEventListener('click', () => {
    const ac = ensureAudio();
    if (!ac) return;
    const code = encodeText(RELAYS[state.levelIdx]);
    const dit = 1.2 / state.wpm;
    let t = ac.currentTime + 0.05;
    for (const ch of code) {
      if (ch === '.' || ch === '-') {
        const len = ch === '-' ? dit * 3 : dit;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.frequency.value = state.toneHz;
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(t);
        osc.stop(t + len + 0.01);
        t += len + dit;
      } else {
        t += dit * 2;
      }
    }
  });

  // Populate cheat sheet
  Object.entries(MORSE).forEach(([ch, code]) => {
    const div = document.createElement('div');
    div.className = 'cheat-item';
    div.innerHTML = `<span>${ch}</span><strong>${code}</strong>`;
    els.cheatGrid.appendChild(div);
  });

  function drawScope() {
    state.trace.shift();
    const noise = ((Math.random() - 0.5) * state.staticPct) / 100;
    state.trace.push((state.keyDownAt !== null ? 0.85 : 0) + noise * 0.35);

    ctx.fillStyle = '#070b0f';
    ctx.fillRect(0, 0, els.canvas.width, els.canvas.height);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const mid = els.canvas.height * 0.75;
    state.trace.forEach((v, i) => {
      const x = (i / (state.trace.length - 1)) * els.canvas.width;
      const y = mid - v * 75;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    requestAnimationFrame(drawScope);
  }

  loadLevel(0);
  requestAnimationFrame(drawScope);
})();
