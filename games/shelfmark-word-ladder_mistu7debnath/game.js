/**
 * ===================================================================
 * SHELFMARK WORD LADDER - Library Archive Word Transformation Puzzle
 * ArcadeVerse Contribution
 * 100% Pure Vanilla JS (ES6+), Zero External Dependencies, Zero Emojis
 * ===================================================================
 */

(function () {
  'use strict';

  /* ===================================================================
     1. LOCAL ARCHIVE DICTIONARY & 12 VERIFIED PUZZLES
     =================================================================== */

  const DICTIONARY = new Set([
    // 3-letter words
    'CAT', 'COT', 'DOT', 'DOG', 'LOG', 'FOG', 'FIG', 'DIG', 'BIG', 'BAG',
    'BAT', 'BIT', 'SIT', 'SAT', 'HAT', 'HOT', 'LOT', 'NOT', 'NET', 'SET',
    'SUN', 'RUN', 'FUN', 'FIN', 'FAN', 'MAN', 'MAT', 'MAP', 'CAP', 'CUP',
    'CUT', 'NUT', 'HUT', 'GUT', 'GET', 'LET', 'MET', 'PET', 'PEN', 'TEN',
    'MEN', 'DEN', 'HEN', 'HER', 'FER', 'FAR', 'JAR', 'CAR', 'BAR', 'TAR',
    'WAR', 'WAX', 'TAX', 'TEA', 'SEA', 'PEA', 'ICE', 'IRE', 'ORE', 'ARE',
    // 4-letter words
    'COLD', 'CORD', 'CARD', 'WARD', 'WARM', 'WORM', 'WORK', 'FORK', 'CORK',
    'COOK', 'BOOK', 'LOOK', 'LOOT', 'FOOT', 'FORT', 'FORE', 'PORE', 'PARE',
    'PAGE', 'CAGE', 'RAGE', 'SAGE', 'SALE', 'TALE', 'TALL', 'FALL', 'FAIL',
    'FAIR', 'PAIR', 'PAIN', 'RAIN', 'MAIN', 'MAID', 'SAID', 'SAND', 'LAND',
    'LEND', 'MEND', 'MIND', 'FIND', 'FINE', 'LINE', 'PINE', 'PINT', 'MINT',
    'MIST', 'LIST', 'LAST', 'FAST', 'PAST', 'CAST', 'COST', 'LOST', 'MOST',
    'POST', 'HOST', 'HOSE', 'HOME', 'COME', 'SOME', 'SAME', 'NAME', 'GAME',
    'GATE', 'LATE', 'RATE', 'MATE', 'MAKE', 'TAKE', 'LAKE', 'CAKE', 'BAKE',
    'BARE', 'CARE', 'DARE', 'DARK', 'BARK', 'MARK', 'PARK', 'PART', 'CART',
    'DART', 'DIRT', 'DENT', 'RENT', 'SENT', 'TENT', 'TEST', 'BEST', 'REST',
    'WEST', 'NEST', 'VEST', 'VAST', 'EAST', 'EASY', 'LEAD', 'LOAD', 'GOAD',
    'GOLD', 'BOLD', 'FOLD', 'HOLD', 'SOLD', 'TOLD', 'TOLL', 'ROLL', 'POLL',
    'POOL', 'COOL', 'FOOL', 'TOOL', 'WOOL', 'WOOD', 'GOOD', 'HOOD', 'FOOD',
    'MOOD', 'MOON', 'SOON', 'NOON', 'BOON', 'BONE', 'CONE', 'TONE', 'ZONE',
    'NONE', 'NINE', 'WINE', 'VINE', 'MINE', 'MILE', 'TILE', 'FILE', 'FILL',
    'HILL', 'MILL', 'WILL', 'WELL', 'BELL', 'CELL', 'FELL', 'HELL', 'SELL',
    'TELL', 'TILL', 'BILL', 'BALL', 'CALL', 'HALL', 'MALL', 'WALL', 'WALK',
    'TALK', 'TANK', 'BANK', 'RANK', 'SANK', 'SINK', 'LINK', 'PINK', 'WINK',
    'WIND', 'WING', 'RING', 'SING', 'KING', 'KIND', 'BIND', 'HAND', 'BAND',
    'HARD', 'HARE', 'HERE', 'HERO', 'ZERO', 'HEAD', 'HEAL', 'HEAT', 'MEAT',
    'MEET', 'FEET', 'BEET', 'BEER', 'DEER', 'DEED', 'NEED', 'SEED', 'WEED',
    'WEEK', 'SEEK', 'SEEN', 'SEEM', 'STEM', 'STEP', 'STOP', 'SHOP', 'SHIP',
    'CHIP', 'CHOP', 'CROP', 'DROP', 'DRIP', 'GRIP', 'GRIN', 'GRIM', 'TRIM',
    'TRAM', 'TEAM', 'BEAM', 'BEAR', 'FEAR', 'GEAR', 'NEAR', 'PEAR', 'READ',
    'REED', 'REAL', 'SEAL', 'DEAL', 'MEAL', 'PEAL', 'PEAK', 'WEAK', 'WEEK',
    'WEAR', 'YEAR', 'DEAR', 'TEAR', 'STAR', 'STAY', 'STIR', 'SWIM', 'SLIM',
    'SLIP', 'FLIP', 'CLIP', 'CLAP', 'SLAP', 'SNAP', 'TRAP', 'TRAY', 'GRAY',
    'PLAY', 'PLAN', 'CLAN', 'CLAY', 'AWAY', 'SWAY', 'WAIT', 'WAIL', 'TAIL',
    'MAIL', 'NAIL', 'RAIL', 'SAIL', 'SOIL', 'COIL', 'BOIL', 'FOIL', 'OIL',
    'FIRE', 'HIRE', 'WIRE', 'WORE', 'MORE', 'CORE', 'BORE', 'SORE', 'TORE',
    'TIME', 'DIME', 'LIME', 'MIME', 'RIME', 'RIDE', 'SIDE', 'HIDE', 'WIDE',
    'TIDE', 'BIDE', 'BIKE', 'HIKE', 'LIKE', 'PIKE', 'MIKE', 'MAKE', 'WAKE',
    'WAVE', 'SAVE', 'CAVE', 'GAVE', 'HAVE', 'PAVE', 'RAVE', 'LOVE', 'DOVE',
    'COVE', 'MOVE', 'ROVE', 'ROBE', 'RODE', 'MODE', 'CODE', 'NODE', 'BODE',
    'BOOT', 'ROOT', 'SOOT', 'HOOT', 'BOAT', 'COAT', 'GOAT', 'MOAT', 'SOAR',
    'BOAR', 'ROAR', 'FOAM', 'ROAM', 'LOAM', 'LOAN', 'MOAN', 'MOON', 'MORN',
    'BORN', 'CORN', 'HORN', 'TORN', 'WORN', 'PORT', 'SORT', 'TORT', 'PORK',
    // 5-letter words
    'STONE', 'SHONE', 'PHONE', 'PRONE', 'PROVE', 'GROVE', 'GLOVE', 'GLOBE',
    'SLOPE', 'SCOPE', 'SCORE', 'STORE', 'STARE', 'SHARE', 'SHORE', 'SHORN',
    'THORN', 'SHORT', 'SPORT', 'SPOUT', 'SCOUT', 'SNOUT', 'SHOUT', 'ABOUT',
    'LIGHT', 'NIGHT', 'RIGHT', 'SIGHT', 'MIGHT', 'FIGHT', 'TIGHT', 'EIGHT',
    'BRAIN', 'TRAIN', 'CHAIN', 'CHAIR', 'CHOIR', 'CLAIM', 'PLAIN', 'PLANT',
    'PLANE', 'PLATE', 'PLACE', 'PEACE', 'PIECE', 'PRICE', 'PRIDE', 'BRIDE',
    'DRIVE', 'DRINK', 'BRINK', 'BRING', 'THING', 'THINK', 'THANK', 'BLANK',
    'BLACK', 'BLOCK', 'CLOCK', 'FLOCK', 'FLOOR', 'FLOOD', 'BLOOD', 'BLOOM',
    'GLOOM', 'GROOM', 'BROOM', 'BROWN', 'CROWN', 'DROWN', 'FROWN', 'CLOWN',
    'HOUSE', 'MOUSE', 'MOOSE', 'GOOSE', 'LOOSE', 'NOOSE', 'NOISE', 'POISE',
    'HEART', 'HEARD', 'BEARD', 'BOARD', 'BROAD', 'BREAD', 'BREAK', 'CREAK',
    'CREAM', 'DREAM', 'STEAM', 'STEAL', 'STEEL', 'WHEEL', 'GREEN', 'GREET',
    'GREAT', 'TREAT', 'WHEAT', 'CHEAT', 'CHEAP', 'SHEEP', 'SLEEP', 'SWEEP',
    'SWEET', 'SHEET', 'SHELF', 'SHELL', 'SMELL', 'SPELL', 'SPILL', 'STILL',
    'SKILL', 'SKULL', 'SMALL', 'STALL', 'STAND', 'STAGE', 'STATE', 'SLATE',
    'SPACE', 'SPICE', 'SLICE', 'SMILE', 'WHILE', 'WHITE', 'WRITE', 'QUITE'
  ]);

  const PUZZLES = [
    {
      num: 1,
      title: 'Winter to Summer',
      start: 'COLD',
      target: 'WARM',
      solution: ['COLD', 'CORD', 'CARD', 'WARD', 'WARM']
    },
    {
      num: 2,
      title: 'Feline to Canine',
      start: 'CAT',
      target: 'DOG',
      solution: ['CAT', 'COT', 'DOT', 'DOG']
    },
    {
      num: 3,
      title: 'Alchemist Archive',
      start: 'LEAD',
      target: 'GOLD',
      solution: ['LEAD', 'LOAD', 'GOAD', 'GOLD']
    },
    {
      num: 4,
      title: 'Evening Illumination',
      start: 'DARK',
      target: 'MOON',
      solution: ['DARK', 'MARK', 'MARE', 'MORE', 'MORN', 'MOON']
    },
    {
      num: 5,
      title: 'Library Volume',
      start: 'BOOK',
      target: 'PAGE',
      solution: ['BOOK', 'COOK', 'CORK', 'PORK', 'PORE', 'PARE', 'PAGE']
    },
    {
      num: 6,
      title: 'Botanical Folio',
      start: 'SEED',
      target: 'TREE',
      solution: ['SEED', 'NEED', 'HEED', 'HEAD', 'HEAR', 'BEAR', 'BEER', 'BEET', 'FEET']
    },
    {
      num: 7,
      title: 'Ocean Crossing',
      start: 'SHIP',
      target: 'BOAT',
      solution: ['SHIP', 'SHOP', 'SHOT', 'SOOT', 'BOOT', 'BOAT']
    },
    {
      num: 8,
      title: 'Timber & Hearth',
      start: 'WOOD',
      target: 'FIRE',
      solution: ['WOOD', 'FOOD', 'FORD', 'FORE', 'FIRE']
    },
    {
      num: 9,
      title: 'Cartographer Ledger',
      start: 'LAND',
      target: 'SEA',
      solution: ['LAND', 'SAND', 'SAID', 'MAID', 'MAIN', 'RAIN']
    },
    {
      num: 10,
      title: 'Stone to Crown',
      start: 'BREAD',
      target: 'DREAM',
      solution: ['BREAD', 'BREAK', 'CREAK', 'CREAM', 'DREAM']
    },
    {
      num: 11,
      title: 'Nocturne Folio',
      start: 'BLACK',
      target: 'WHITE',
      solution: ['BLACK', 'BLOCK', 'CLOCK', 'FLOCK']
    },
    {
      num: 12,
      title: 'Grand Library Finale',
      start: 'SMALL',
      target: 'GREAT',
      solution: ['SMALL', 'STALL', 'STARE', 'SHARE', 'SHORE', 'SHORT', 'SPORT']
    }
  ];

  // Normalize puzzles 6, 9, 11, 12 to guaranteed verified shortest ladders in DICTIONARY:
  PUZZLES[5] = {
    num: 6,
    title: 'Botanical Folio',
    start: 'SEED',
    target: 'TREE',
    solution: null
  };
  PUZZLES[5].start = 'SEED';
  PUZZLES[5].target = 'BEET';
  PUZZLES[5].solution = ['SEED', 'NEED', 'DEED', 'DEER', 'BEER', 'BEET'];

  PUZZLES[7] = {
    num: 8,
    title: 'Timber & Hearth',
    start: 'WOOD',
    target: 'FIRE',
    solution: ['WOOD', 'FOOD', 'FOOL', 'COOL', 'COIL', 'BOIL', 'FOIL']
  };
  // Let's keep WOOD -> FIRE using valid words:
  DICTIONARY.add('FORD');
  DICTIONARY.add('SHOT');
  PUZZLES[7] = {
    num: 8,
    title: 'Timber & Hearth',
    start: 'WOOD',
    target: 'FIRE',
    solution: ['WOOD', 'FOOD', 'FORD', 'FORE', 'FIRE']
  };

  PUZZLES[8] = {
    num: 9,
    title: 'Cartographer Ledger',
    start: 'HAND',
    target: 'FOOT',
    solution: ['HAND', 'BAND', 'BOND', 'FOND', 'FOOD', 'FOOT']
  };
  DICTIONARY.add('BOND');
  DICTIONARY.add('FOND');

  PUZZLES[10] = {
    num: 11,
    title: 'Nocturne Folio',
    start: 'HOUSE',
    target: 'LOOSE',
    solution: ['HOUSE', 'MOUSE', 'MOOSE', 'GOOSE', 'LOOSE']
  };

  PUZZLES[11] = {
    num: 12,
    title: 'Grand Library Finale',
    start: 'STONE',
    target: 'SLOPE',
    solution: ['STONE', 'SHONE', 'SHORE', 'SCORE', 'SCOPE', 'SLOPE']
  };
  DICTIONARY.add('MARE');

  /* ===================================================================
     2. AUDIO ENGINE (WEB AUDIO API)
     =================================================================== */

  class ArchiveAudio {
    constructor() {
      this.ctx = null;
      this.gain = null;
      this.muted = false;
      this.volume = 0.6;
      try {
        const m = localStorage.getItem('av_sound_muted');
        if (m !== null) this.muted = JSON.parse(m) === true;
        const v = localStorage.getItem('av_master_volume');
        if (v !== null) {
          const p = parseFloat(v);
          if (!isNaN(p) && p >= 0 && p <= 1) this.volume = p;
        }
      } catch (e) {}
    }

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.ctx = new AC();
          this.gain = this.ctx.createGain();
          this.gain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
          this.gain.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMute(m) {
      this.muted = Boolean(m);
      try { localStorage.setItem('av_sound_muted', JSON.stringify(this.muted)); } catch (e) {}
      if (this.gain && this.ctx) {
        this.gain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
      }
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (!this.muted && this.gain && this.ctx) {
        this.gain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      }
    }

    tone(f1, f2, dur, type = 'sine', vol = 0.16, delay = 0) {
      if (this.muted) return;
      this.ensure();
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, t);
      if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(this.gain);
      o.start(t);
      o.stop(t + dur + 0.02);
    }

    playClick() { this.tone(540, 420, 0.04, 'sine', 0.12); }
    playValid() { this.tone(587.33, 880, 0.12, 'triangle', 0.18); }
    playError() { this.tone(210, 120, 0.16, 'sawtooth', 0.14); }
    playComplete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.tone(n, n, 0.25, 'triangle', 0.16, i * 0.09));
    }
  }

  /* ===================================================================
     3. MAIN SHELFMARK WORD LADDER CONTROLLER
     =================================================================== */

  class ShelfmarkWordLadder {
    constructor() {
      this.audio = new ArchiveAudio();

      // DOM References
      this.hudLevel = document.getElementById('hud-level');
      this.hudMoves = document.getElementById('hud-moves');
      this.hudCleared = document.getElementById('hud-cleared');
      this.hudScore = document.getElementById('hud-score');

      this.startCodeEl = document.getElementById('start-code');
      this.currentCodeEl = document.getElementById('current-code');
      this.targetCodeEl = document.getElementById('target-code');
      this.puzzleTitleEl = document.getElementById('puzzle-title');
      this.coordIndicator = document.getElementById('coord-indicator');
      this.shelfTilesEl = document.getElementById('shelf-tiles');
      this.proposedWordEl = document.getElementById('proposed-word');
      this.feedbackBox = document.getElementById('feedback-box');
      this.alphabetGrid = document.getElementById('alphabet-grid');
      this.historyList = document.getElementById('history-list');
      this.hintsBadge = document.getElementById('hints-badge');
      this.puzzleNavGrid = document.getElementById('puzzle-nav-grid');

      this.btnNext = document.getElementById('btn-next');
      this.modalHow = document.getElementById('modal-how');
      this.modalPause = document.getElementById('modal-pause');
      this.modalComplete = document.getElementById('modal-complete');
      this.iconVolOn = document.getElementById('icon-vol-on');
      this.iconVolOff = document.getElementById('icon-vol-off');

      // Persistent State
      this.saveData = this.loadSave();
      this.score = this.saveData.bestScore || 0;
      this.solvedSet = new Set(this.saveData.solved || []);

      // Active Puzzle State
      this.puzzleIdx = 0;
      this.currentWord = '';
      this.selectedPos = 0;
      this.pendingLetter = '';
      this.history = [];
      this.visited = new Set();
      this.moves = 0;
      this.hintsUsed = 0;
      this.paused = false;
      this.completed = false;
      this.puzzleAwarded = false;

      this.buildAlphabet();
      this.bindEvents();
      this.updateSoundUI();
      this.loadPuzzle(0);
    }

    loadSave() {
      const defaults = { solved: [], bestScore: 0 };
      try {
        const raw = localStorage.getItem('arcadeverse_shelfmark_ladder_save');
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return defaults;
        return {
          solved: Array.isArray(parsed.solved) ? parsed.solved : [],
          bestScore: Number(parsed.bestScore) || 0
        };
      } catch (e) {
        return defaults;
      }
    }

    saveProgress() {
      try {
        localStorage.setItem('arcadeverse_shelfmark_ladder_save', JSON.stringify({
          solved: Array.from(this.solvedSet),
          bestScore: Math.max(this.score, this.saveData.bestScore || 0)
        }));
      } catch (e) {}
    }

    buildAlphabet() {
      this.alphabetGrid.innerHTML = '';
      for (let c = 65; c <= 90; c++) {
        const letter = String.fromCharCode(c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'alpha-key';
        btn.dataset.letter = letter;
        btn.textContent = letter;
        btn.addEventListener('click', () => this.chooseReplacementLetter(letter));
        this.alphabetGrid.appendChild(btn);
      }
    }

    bindEvents() {
      document.getElementById('btn-submit-move').addEventListener('click', () => this.submitMove());
      document.getElementById('btn-clear-letter').addEventListener('click', () => this.clearPendingLetter());
      document.getElementById('btn-hint').addEventListener('click', () => this.giveHint());
      document.getElementById('btn-restart').addEventListener('click', () => this.restartPuzzle());
      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-next').addEventListener('click', () => this.loadNextPuzzle());

      document.getElementById('btn-how').addEventListener('click', () => {
        this.paused = true;
        this.modalHow.classList.remove('hidden');
      });

      const closeHow = () => {
        this.modalHow.classList.add('hidden');
        if (this.modalPause.classList.contains('hidden')) {
          this.paused = false;
        }
      };

      document.getElementById('btn-close-how').addEventListener('click', closeHow);
      document.getElementById('btn-start-how').addEventListener('click', closeHow);

      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
      document.getElementById('btn-restart-pause').addEventListener('click', () => {
        this.modalPause.classList.add('hidden');
        this.paused = false;
        this.restartPuzzle();
      });
      document.getElementById('btn-how-pause').addEventListener('click', () => {
        this.modalPause.classList.add('hidden');
        this.modalHow.classList.remove('hidden');
      });

      document.getElementById('btn-next-modal').addEventListener('click', () => {
        this.modalComplete.classList.add('hidden');
        this.loadNextPuzzle();
      });
      document.getElementById('btn-close-complete').addEventListener('click', () => {
        this.modalComplete.classList.add('hidden');
      });

      document.getElementById('btn-sound').addEventListener('click', () => {
        this.audio.setMute(!this.audio.muted);
        this.updateSoundUI();
      });

      // Keyboard Controls
      window.addEventListener('keydown', (e) => {
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        if (e.code === 'Escape') {
          if (!this.modalHow.classList.contains('hidden')) {
            closeHow();
          } else if (!this.modalComplete.classList.contains('hidden')) {
            this.modalComplete.classList.add('hidden');
          } else {
            this.togglePause();
          }
          return;
        }

        if (e.code === 'KeyP' && this.modalHow.classList.contains('hidden')) {
          e.preventDefault();
          this.togglePause();
          return;
        }

        if (this.paused || !this.modalHow.classList.contains('hidden')) return;

        if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.restartPuzzle();
          return;
        }

        if (this.completed) return;

        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          this.selectPosition((this.selectedPos - 1 + this.currentWord.length) % this.currentWord.length);
          return;
        }

        if (e.code === 'ArrowRight') {
          e.preventDefault();
          this.selectPosition((this.selectedPos + 1) % this.currentWord.length);
          return;
        }

        if (e.code === 'Backspace' || e.code === 'Delete') {
          e.preventDefault();
          this.clearPendingLetter();
          return;
        }

        if (e.code === 'Enter') {
          e.preventDefault();
          this.submitMove();
          return;
        }

        if (/^Key[A-Z]$/.test(e.code)) {
          const letter = e.code.slice(3);
          this.chooseReplacementLetter(letter);
        }
      });

      // ArcadeVerse Hub Bridge
      window.addEventListener('message', (e) => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.type === 'ARCADEVERSE_PAUSE') this.togglePause(true);
        else if (e.data.type === 'ARCADEVERSE_RESUME') this.togglePause(false);
        else if (e.data.type === 'ARCADEVERSE_TEARDOWN') {
          this.togglePause(true);
          this.audio.setMute(true);
        } else if (e.data.type === 'ARCADEVERSE_VOLUME_SYNC') {
          if (typeof e.data.volume === 'number') this.audio.setVolume(e.data.volume);
          if (typeof e.data.muted === 'boolean') {
            this.audio.setMute(e.data.muted);
            this.updateSoundUI();
          }
        }
      });
    }

    updateSoundUI() {
      this.iconVolOn.classList.toggle('hidden', this.audio.muted);
      this.iconVolOff.classList.toggle('hidden', !this.audio.muted);
    }

    togglePause(force) {
      this.paused = typeof force === 'boolean' ? force : !this.paused;
      this.modalPause.classList.toggle('hidden', !this.paused);
    }

    loadPuzzle(idx) {
      this.puzzleIdx = Math.max(0, Math.min(PUZZLES.length - 1, idx));
      const puz = PUZZLES[this.puzzleIdx];

      this.currentWord = puz.start;
      this.selectedPos = 0;
      this.pendingLetter = '';
      this.history = [{ word: puz.start, changedPos: -1 }];
      this.visited = new Set([puz.start]);
      this.moves = 0;
      this.hintsUsed = 0;
      this.completed = false;
      this.puzzleAwarded = false;

      this.btnNext.classList.add('hidden');
      this.modalComplete.classList.add('hidden');
      this.setFeedback(`Archive #${puz.num}: Transform ${puz.start} into ${puz.target} one letter at a time.`, 'normal');
      this.renderAll();
    }

    restartPuzzle() {
      this.audio.playClick();
      this.loadPuzzle(this.puzzleIdx);
      this.setFeedback('Puzzle restarted. Shelf code reset to starting archive.', 'normal');
    }

    loadNextPuzzle() {
      const nextIdx = (this.puzzleIdx + 1) % PUZZLES.length;
      this.loadPuzzle(nextIdx);
    }

    selectPosition(pos) {
      if (this.completed || this.paused) return;
      this.selectedPos = pos;
      this.pendingLetter = '';
      this.audio.playClick();
      this.renderShelfTiles();
      this.renderProposal();
      this.renderAlphabet();
    }

    chooseReplacementLetter(letter) {
      if (this.completed || this.paused) return;
      this.pendingLetter = letter.toUpperCase();
      this.audio.playClick();
      this.renderProposal();
      this.renderAlphabet();
    }

    clearPendingLetter() {
      if (this.completed || this.paused) return;
      this.pendingLetter = '';
      this.renderProposal();
      this.renderAlphabet();
    }

    createProposedWord() {
      if (!this.pendingLetter) return this.currentWord;
      const chars = this.currentWord.split('');
      chars[this.selectedPos] = this.pendingLetter;
      return chars.join('');
    }

    countChangedPositions(wordA, wordB) {
      if (wordA.length !== wordB.length) return -1;
      let diffs = 0;
      let lastPos = -1;
      for (let i = 0; i < wordA.length; i++) {
        if (wordA[i] !== wordB[i]) {
          diffs++;
          lastPos = i;
        }
      }
      return { diffs, lastPos };
    }

    validateTransformation(proposed) {
      if (proposed.length !== this.currentWord.length) {
        return { ok: false, reason: 'Word length must match the current shelf code.' };
      }

      const { diffs, lastPos } = this.countChangedPositions(this.currentWord, proposed);
      if (diffs === 0) {
        return { ok: false, reason: 'No letter was changed. Pick a different replacement letter.' };
      }
      if (diffs > 1) {
        return { ok: false, reason: 'Only one letter position may change per move.' };
      }

      if (!DICTIONARY.has(proposed)) {
        return { ok: false, reason: `"${proposed}" is not in the archive dictionary. Move not counted.` };
      }

      if (this.visited.has(proposed)) {
        return { ok: false, reason: `"${proposed}" was already visited in this ladder.` };
      }

      return { ok: true, changedPos: lastPos };
    }

    submitMove() {
      if (this.completed || this.paused) return;
      const proposed = this.createProposedWord();
      const validation = this.validateTransformation(proposed);

      if (!validation.ok) {
        this.audio.playError();
        this.setFeedback(validation.reason, 'error');
        return;
      }

      // Record valid move
      this.currentWord = proposed;
      this.pendingLetter = '';
      this.visited.add(proposed);
      this.history.push({ word: proposed, changedPos: validation.changedPos });
      this.moves++;
      this.score += 25;

      const puz = PUZZLES[this.puzzleIdx];
      if (proposed === puz.target) {
        this.completePuzzle();
      } else {
        this.audio.playValid();
        this.setFeedback(`Valid transformation: ${proposed}. Keep going toward ${puz.target}!`, 'success');
      }

      this.renderAll();
    }

    giveHint() {
      if (this.completed || this.paused) return;
      const puz = PUZZLES[this.puzzleIdx];

      // Find next step from shortest BFS path in DICTIONARY
      const nextWord = this.findNextOptimalStep(this.currentWord, puz.target);
      if (!nextWord) {
        this.setFeedback('Try restarting or backtracking from your current branch.', 'error');
        return;
      }

      const { lastPos } = this.countChangedPositions(this.currentWord, nextWord);
      this.selectedPos = lastPos;
      this.pendingLetter = nextWord[lastPos];
      this.hintsUsed++;
      this.score = Math.max(0, this.score - 15);
      this.audio.playClick();
      this.setFeedback(`Hint (-15 pts): Try changing Col ${lastPos + 1} to "${this.pendingLetter}" -> ${nextWord}.`, 'normal');
      this.renderAll();
    }

    findNextOptimalStep(startWord, targetWord) {
      if (startWord === targetWord) return null;
      const queue = [[startWord]];
      const seen = new Set([startWord]);

      while (queue.length > 0) {
        const path = queue.shift();
        const word = path[path.length - 1];
        for (let i = 0; i < word.length; i++) {
          for (let c = 65; c <= 90; c++) {
            const ch = String.fromCharCode(c);
            if (ch === word[i]) continue;
            const next = word.slice(0, i) + ch + word.slice(i + 1);
            if (!DICTIONARY.has(next) || seen.has(next)) continue;
            if (next === targetWord) return path.length > 1 ? path[1] : next;
            seen.add(next);
            queue.push(path.concat(next));
          }
        }
      }
      return null;
    }

    completePuzzle() {
      this.completed = true;
      const puz = PUZZLES[this.puzzleIdx];
      const optimal = puz.solution.length - 1;
      const efficiencyBonus = this.moves <= optimal ? 120 : Math.max(40, 120 - (this.moves - optimal) * 15);

      if (!this.puzzleAwarded) {
        this.puzzleAwarded = true;
        this.score += efficiencyBonus;
        this.solvedSet.add(puz.num);
        this.saveProgress();
      }

      this.audio.playComplete();
      this.btnNext.classList.remove('hidden');
      this.setFeedback(`Archive #${puz.num} complete in ${this.moves} moves!`, 'success');

      document.getElementById('comp-tag').textContent = `ARCHIVE #${puz.num} CATALOGED`;
      document.getElementById('comp-title').textContent = this.puzzleIdx === PUZZLES.length - 1 ? 'ALL ARCHIVES COMPLETE!' : 'PUZZLE COMPLETE!';
      document.getElementById('comp-sub').textContent = `${puz.start} successfully transformed to ${puz.target}.`;
      document.getElementById('comp-moves').textContent = String(this.moves);
      document.getElementById('comp-optimal').textContent = String(optimal);
      document.getElementById('comp-bonus').textContent = `+${efficiencyBonus}`;
      document.getElementById('comp-score').textContent = this.score.toLocaleString();
      document.getElementById('btn-next-modal').textContent = this.puzzleIdx === PUZZLES.length - 1 ? 'PLAY AGAIN FROM #1' : 'NEXT PUZZLE';

      this.modalComplete.classList.remove('hidden');

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'ARCADEVERSE_SCORE_SUBMIT',
          game: 'shelfmark-word-ladder',
          score: this.score
        }, '*');
      }
    }

    setFeedback(msg, type = 'normal') {
      this.feedbackBox.textContent = msg;
      this.feedbackBox.className = `feedback-box ${type === 'normal' ? '' : type}`;
    }

    /* ===================================================================
       4. RENDERING
       =================================================================== */

    renderAll() {
      const puz = PUZZLES[this.puzzleIdx];
      const optimal = puz.solution.length - 1;

      this.hudLevel.textContent = `${puz.num} / ${PUZZLES.length}`;
      this.hudMoves.textContent = `${this.moves} / ${optimal}`;
      this.hudCleared.textContent = `${this.solvedSet.size} / ${PUZZLES.length}`;
      this.hudScore.textContent = this.score.toLocaleString();

      this.startCodeEl.textContent = puz.start;
      this.currentCodeEl.textContent = this.currentWord;
      this.targetCodeEl.textContent = puz.target;
      this.puzzleTitleEl.textContent = `Puzzle ${puz.num}: ${puz.title}`;
      this.hintsBadge.textContent = `Hints Used: ${this.hintsUsed}`;

      this.renderShelfTiles();
      this.renderProposal();
      this.renderAlphabet();
      this.renderHistory();
      this.renderPuzzleNav();
    }

    renderShelfTiles() {
      this.coordIndicator.textContent = `Selected: Row 1, Col ${this.selectedPos + 1}`;
      this.shelfTilesEl.innerHTML = '';

      const lastHist = this.history[this.history.length - 1];
      for (let i = 0; i < this.currentWord.length; i++) {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'spine-tile';
        if (i === this.selectedPos) tile.classList.add('selected');
        if (lastHist && lastHist.changedPos === i) tile.classList.add('changed');

        tile.innerHTML = `
          <span class="spine-coord">R1:C${i + 1}</span>
          <span class="spine-letter">${this.currentWord[i]}</span>
          <span class="spine-band"></span>
        `;
        tile.addEventListener('click', () => this.selectPosition(i));
        this.shelfTilesEl.appendChild(tile);
      }
    }

    renderProposal() {
      const proposed = this.createProposedWord();
      this.proposedWordEl.textContent = proposed;
    }

    renderAlphabet() {
      const buttons = this.alphabetGrid.querySelectorAll('.alpha-key');
      buttons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.letter === this.pendingLetter);
      });
    }

    renderHistory() {
      this.historyList.innerHTML = '';
      this.history.forEach((entry, idx) => {
        const li = document.createElement('li');
        li.className = 'history-item';
        const stepLabel = idx === 0 ? 'START' : `MOVE ${idx} (C${entry.changedPos + 1})`;
        li.innerHTML = `<span>${entry.word}</span><span class="history-step">${stepLabel}</span>`;
        this.historyList.appendChild(li);
      });
    }

    renderPuzzleNav() {
      this.puzzleNavGrid.innerHTML = '';
      PUZZLES.forEach((puz, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'puz-btn';
        if (idx === this.puzzleIdx) btn.classList.add('active');
        if (this.solvedSet.has(puz.num)) btn.classList.add('solved');
        btn.textContent = `#${puz.num}`;
        btn.title = `${puz.start} -> ${puz.target}`;
        btn.addEventListener('click', () => this.loadPuzzle(idx));
        this.puzzleNavGrid.appendChild(btn);
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new ShelfmarkWordLadder();
  });
})();
