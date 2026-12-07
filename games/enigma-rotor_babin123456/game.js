(() => {
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const ROTORS = [
    'EKMFLGDQVZNTOWYHXUSPAIBRCJ',
    'AJDKSIRUXBLHWTMCQGZNPYFVOE',
    'BDFHJLCPRTXVZNYEIWGAKMUSQO',
  ];
  const REFLECTOR = 'YRUHQSLDPXNGOKMIEBFZCWVJAT';

  function encryptChar(ch, pos) {
    const idx0 = ALPHA.indexOf(ch);
    if (idx0 === -1) return ch;
    let c = idx0;
    for (let r = 2; r >= 0; r--) {
      const shifted = (c + pos[r]) % 26;
      c = (ALPHA.indexOf(ROTORS[r][shifted]) - pos[r] + 26) % 26;
    }
    c = ALPHA.indexOf(REFLECTOR[c]);
    for (let r = 0; r < 3; r++) {
      const shifted = (c + pos[r]) % 26;
      c = (ROTORS[r].indexOf(ALPHA[shifted]) - pos[r] + 26) % 26;
    }
    return ALPHA[c];
  }

  function runEnigma(text, startPos) {
    const pos = startPos.slice();
    let out = '';
    for (const ch of text) {
      if (ALPHA.includes(ch)) {
        pos[2] = (pos[2] + 1) % 26;
        if (pos[2] === 0) pos[1] = (pos[1] + 1) % 26;
        if (pos[2] === 0 && pos[1] === 0) pos[0] = (pos[0] + 1) % 26;
        out += encryptChar(ch, pos);
      } else {
        out += ch;
      }
    }
    return out;
  }

  const MESSAGES = [
    { plain: 'WEATHERCLEARNORTHSEA', crib: 'WEATHER', key: [0, 0, 3] },
    { plain: 'CONVOYATDAWNSECTORFOUR', crib: 'CONVOY', key: [0, 1, 5] },
    { plain: 'SUBMARINESIGHTEDWEST', crib: 'SUBMARINE', key: [0, 2, 7] },
    { plain: 'HARBOROPENATMIDNIGHT', crib: 'HARBOR', key: [1, 0, 4] },
    { plain: 'RADARSTATIONOPERATIONAL', crib: 'RADAR', key: [1, 2, 9] },
    { plain: 'SIGNALRECEIVEDATOUTPOST', crib: 'SIGNAL', key: [2, 1, 6] },
    { plain: 'FUELDEPOTSECUREDFORNOW', crib: 'FUELDEPOT', key: [2, 3, 11] },
    { plain: 'AIRFIELDREADYFORLAUNCH', crib: 'AIRFIELD', key: [3, 0, 8] },
    { plain: 'BEACONLIGHTACTIVATED', crib: 'BEACON', key: [3, 2, 14] },
    { plain: 'ANCHORAGEISCLEAROFMINES', crib: 'ANCHORAGE', key: [4, 1, 10] },
    { plain: 'RESUPPLYARRIVINGATNOON', crib: 'RESUPPLY', key: [4, 4, 15] },
    { plain: 'MISSIONCOMPLETEALLCLEAR', crib: 'MISSION', key: [5, 2, 19] },
  ];

  const LEVELS = MESSAGES.map((m, i) => ({
    id: i + 1,
    crib: m.crib,
    key: m.key,
    cipher: runEnigma(m.plain, m.key),
  }));

  const state = {
    levelIdx: 0,
    pos: [0, 0, 0],
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    crib: document.getElementById('hud-crib'),
    cipher: document.getElementById('ciphertext-box'),
    plain: document.getElementById('plaintext-box'),
    status: document.getElementById('status-banner'),
    btnHint: document.getElementById('btn-hint'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    const lv = LEVELS[idx];
    state.pos = [lv.key[0], lv.key[1], 0];
    state.won = false;
    els.btnNext.disabled = true;
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.crib.textContent = lv.crib;
    els.cipher.textContent = lv.cipher;
    els.status.textContent = `Find rotor setting that reveals "${lv.crib}".`;
    render();
  }

  function render() {
    for (let i = 0; i < 3; i++) {
      document.getElementById(`r-val-${i}`).textContent = ALPHA[state.pos[i]];
    }
    const lv = LEVELS[state.levelIdx];
    const dec = runEnigma(lv.cipher, state.pos);
    els.plain.textContent = dec;
    if (dec.includes(lv.crib)) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Crib "${lv.crib}" matched! Intercept decrypted.`;
    }
  }

  document.querySelectorAll('[data-rotor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = parseInt(btn.dataset.rotor, 10);
      const dir = parseInt(btn.dataset.dir, 10);
      state.pos[r] = (state.pos[r] + dir + 26) % 26;
      render();
    });
  });

  els.btnHint.addEventListener('click', () => {
    state.pos[2] = (state.pos[2] + 1) % 26;
    render();
  });
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  loadLevel(0);
})();
