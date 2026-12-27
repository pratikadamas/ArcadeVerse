/**
 * ===================================================================
 * ABBREVIATION GARDEN - Botanical Word & Container Capacity Puzzle
 * ArcadeVerse Contribution (Issue #6493)
 * 100% Pure Vanilla JS (ES6+), Zero External Dependencies, Zero Emojis
 * ===================================================================
 */

(function () {
  'use strict';

  /* ===================================================================
     1. ABBREVIATION VALIDATOR & LEVEL DATA (6 VERIFIED LEVELS)
     =================================================================== */

  function isOrderedSubsequence(label, abbr) {
    if (typeof label !== 'string' || typeof abbr !== 'string') return false;
    const cleanLabel = label.toUpperCase().replace(/[^A-Z]/g, '');
    const cleanAbbr = abbr.toUpperCase().replace(/[^A-Z]/g, '');
    if (cleanAbbr.length < 2) return false;
    let li = 0;
    for (let ai = 0; ai < cleanAbbr.length; ai++) {
      const ch = cleanAbbr[ai];
      while (li < cleanLabel.length && cleanLabel[li] !== ch) {
        li++;
      }
      if (li >= cleanLabel.length) return false;
      li++;
    }
    return true;
  }

  // Each level has pots with DIFFERENT capacities (2, 3, and 4 in every level) and a shared seed letter pool.
  const LEVELS = [
    {
      num: 1,
      name: 'Seedling Tray',
      pots: [
        { label: 'Basil Herb', capacity: 2, solution: 'BH' },
        { label: 'Fern Stem', capacity: 3, solution: 'FST' },
        { label: 'Mint Leaf', capacity: 4, solution: 'MNLF' }
      ],
      seedPool: ['B', 'H', 'F', 'S', 'T', 'M', 'N', 'L', 'F', 'E']
    },
    {
      num: 2,
      name: 'Herb Bed',
      pots: [
        { label: 'Sage Leaf', capacity: 2, solution: 'SL' },
        { label: 'Rose Bush', capacity: 3, solution: 'RBS' },
        { label: 'Lemon Balm', capacity: 4, solution: 'LMBL' }
      ],
      seedPool: ['S', 'L', 'R', 'B', 'S', 'L', 'M', 'B', 'L', 'E']
    },
    {
      num: 3,
      name: 'Greenhouse Shelf',
      pots: [
        { label: 'Lily Bulb', capacity: 2, solution: 'LB' },
        { label: 'Lotus Seed', capacity: 3, solution: 'LTS' },
        { label: 'Palm Frond', capacity: 4, solution: 'PMFD' },
        { label: 'Pine Cone', capacity: 3, solution: 'PCN' }
      ],
      seedPool: ['L', 'B', 'L', 'T', 'S', 'P', 'M', 'F', 'D', 'P', 'C', 'N', 'A']
    },
    {
      num: 4,
      name: 'Botanical Path',
      pots: [
        { label: 'Daisy Stem', capacity: 3, solution: 'DST' },
        { label: 'Iris Root', capacity: 2, solution: 'IR' },
        { label: 'Bamboo Shoot', capacity: 4, solution: 'BMSH' },
        { label: 'Clover Leaf', capacity: 3, solution: 'CLF' }
      ],
      seedPool: ['D', 'S', 'T', 'I', 'R', 'B', 'M', 'S', 'H', 'C', 'L', 'F', 'O']
    },
    {
      num: 5,
      name: 'Conservatory',
      pots: [
        { label: 'Tulip Bulb', capacity: 2, solution: 'TB' },
        { label: 'Orchid Bloom', capacity: 3, solution: 'OBM' },
        { label: 'Cactus Spine', capacity: 4, solution: 'CTSP' },
        { label: 'Moss Patch', capacity: 2, solution: 'MP' },
        { label: 'Cedar Twig', capacity: 3, solution: 'CDT' }
      ],
      seedPool: ['T', 'B', 'O', 'B', 'M', 'C', 'T', 'S', 'P', 'M', 'P', 'C', 'D', 'T', 'R']
    },
    {
      num: 6,
      name: 'Royal Nursery',
      pots: [
        { label: 'Jasmine Vine', capacity: 3, solution: 'JVN' },
        { label: 'Lavender Stem', capacity: 4, solution: 'LVST' },
        { label: 'Holly Berry', capacity: 2, solution: 'HB' },
        { label: 'Willow Bark', capacity: 3, solution: 'WBK' },
        { label: 'Maple Sprout', capacity: 4, solution: 'MPSP' }
      ],
      seedPool: ['J', 'V', 'N', 'L', 'V', 'S', 'T', 'H', 'B', 'W', 'B', 'K', 'M', 'P', 'S', 'P', 'A']
    }
  ];

  /* ===================================================================
     2. WEB AUDIO SYNTHESIZER (NO EXTERNAL AUDIO FILES)
     =================================================================== */

  class GardenAudio {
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

    tone(f1, f2, dur, type = 'sine', vol = 0.18, delay = 0) {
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

    playPlace() { this.tone(520, 680, 0.07, 'sine', 0.16); }
    playRemove() { this.tone(420, 300, 0.06, 'sine', 0.14); }
    playBloom() {
      this.tone(523.25, 659.25, 0.12, 'triangle', 0.18, 0);
      this.tone(783.99, 1046.5, 0.2, 'sine', 0.18, 0.08);
    }
    playError() { this.tone(240, 140, 0.16, 'sawtooth', 0.14); }
    playLevelClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.tone(n, n, 0.24, 'triangle', 0.16, i * 0.09));
    }
  }

  /* ===================================================================
     3. MAIN GAME CONTROLLER (SINGLE SOURCE OF TRUTH STATE)
     =================================================================== */

  class AbbreviationGardenGame {
    constructor() {
      this.audio = new GardenAudio();

      // DOM Elements
      this.hudLevelDesc = document.getElementById('hud-level-desc');
      this.hudLevel = document.getElementById('hud-level');
      this.hudBloomed = document.getElementById('hud-bloomed');
      this.hudAssigned = document.getElementById('hud-assigned');
      this.hudRemaining = document.getElementById('hud-remaining');
      this.hudScore = document.getElementById('hud-score');

      this.feedbackBanner = document.getElementById('feedback-banner');
      this.potsGrid = document.getElementById('pots-grid');
      this.seedTray = document.getElementById('seed-tray');
      this.selectedTileBadge = document.getElementById('selected-tile-badge');

      this.modalHow = document.getElementById('modal-how');
      this.modalPause = document.getElementById('modal-pause');
      this.modalComplete = document.getElementById('modal-complete');
      this.iconVolOn = document.getElementById('icon-vol-on');
      this.iconVolOff = document.getElementById('icon-vol-off');

      // Single Source of Truth State
      this.currentLevelIdx = 0;
      this.score = 0;
      this.paused = false;
      this.levelCompleted = false;
      this.activePotIdx = 0;
      this.selectedTileId = null;

      // Active level state
      this.tiles = []; // { id, letter, usedByPot }
      this.pots = [];  // { label, capacity, solution, placedTileIds: [], status: 'empty'|'progress'|'bloomed'|'invalid' }

      this.bindEvents();
      this.updateSoundUI();
      this.loadLevel(0);
    }

    bindEvents() {
      document.getElementById('btn-start-garden').addEventListener('click', () => {
        this.audio.ensure();
        this.modalHow.classList.add('hidden');
        this.paused = false;
      });

      document.getElementById('btn-close-how').addEventListener('click', () => {
        this.modalHow.classList.add('hidden');
        this.paused = false;
      });

      document.getElementById('btn-how').addEventListener('click', () => {
        this.paused = true;
        this.modalHow.classList.remove('hidden');
      });

      document.getElementById('btn-how-pause').addEventListener('click', () => {
        this.modalPause.classList.add('hidden');
        this.modalHow.classList.remove('hidden');
      });

      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));

      document.getElementById('btn-reset').addEventListener('click', () => this.loadLevel(this.currentLevelIdx));
      document.getElementById('btn-restart-pause').addEventListener('click', () => {
        this.modalPause.classList.add('hidden');
        this.paused = false;
        this.loadLevel(this.currentLevelIdx);
      });

      document.getElementById('btn-hint').addEventListener('click', () => this.useHint());

      document.getElementById('btn-sound').addEventListener('click', () => {
        this.audio.setMute(!this.audio.muted);
        this.updateSoundUI();
      });

      document.getElementById('btn-next-level').addEventListener('click', () => {
        this.modalComplete.classList.add('hidden');
        this.loadLevel(this.currentLevelIdx + 1);
      });

      document.getElementById('btn-replay-all').addEventListener('click', () => {
        this.modalComplete.classList.add('hidden');
        this.score = 0;
        this.loadLevel(0);
      });

      // Keyboard Controls
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          if (!this.modalHow.classList.contains('hidden')) {
            this.modalHow.classList.add('hidden');
            this.paused = false;
          } else if (this.modalComplete.classList.contains('hidden')) {
            this.togglePause();
          }
          return;
        }

        if (this.paused || this.levelCompleted || !this.modalHow.classList.contains('hidden')) return;

        // Number keys 1-9 select available seed tiles
        if (e.key >= '1' && e.key <= '9') {
          const avail = this.tiles.filter((t) => t.usedByPot === null);
          const idx = parseInt(e.key, 10) - 1;
          if (avail[idx]) {
            e.preventDefault();
            this.selectSeedTile(avail[idx].id);
          }
          return;
        }

        if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
          e.preventDefault();
          const avail = this.tiles.filter((t) => t.usedByPot === null);
          if (avail.length === 0) return;
          const curPos = avail.findIndex((t) => t.id === this.selectedTileId);
          const step = e.code === 'ArrowRight' ? 1 : -1;
          const nextPos = curPos < 0 ? 0 : (curPos + step + avail.length) % avail.length;
          this.selectSeedTile(avail[nextPos].id);
          return;
        }

        if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
          e.preventDefault();
          const step = e.code === 'ArrowDown' ? 1 : -1;
          this.activePotIdx = (this.activePotIdx + step + this.pots.length) % this.pots.length;
          this.renderPots();
          return;
        }

        if (e.code === 'Enter' || e.code === 'Space') {
          if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
          e.preventDefault();
          if (this.selectedTileId !== null) {
            this.assignSelectedToPot(this.activePotIdx);
          }
          return;
        }

        if (e.code === 'Backspace' || e.code === 'Delete') {
          e.preventDefault();
          this.removeLastFromPot(this.activePotIdx);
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

    togglePause(forceState) {
      this.paused = typeof forceState === 'boolean' ? forceState : !this.paused;
      this.modalPause.classList.toggle('hidden', !this.paused);
    }

    loadLevel(idx) {
      this.currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      const lv = LEVELS[this.currentLevelIdx];

      this.levelCompleted = false;
      this.activePotIdx = 0;
      this.selectedTileId = null;

      this.tiles = lv.seedPool.map((letter, i) => ({
        id: i,
        letter,
        usedByPot: null
      }));

      this.pots = lv.pots.map((p) => ({
        label: p.label,
        capacity: p.capacity,
        solution: p.solution,
        placedTileIds: [],
        status: 'empty',
        awarded: false
      }));

      this.setFeedback(`Level ${lv.num}: ${lv.name} — Select a seed letter and plant it into a matching pot.`, 'normal');
      this.renderAll();
    }

    selectSeedTile(tileId) {
      const tile = this.tiles.find((t) => t.id === tileId);
      if (!tile || tile.usedByPot !== null) return;
      this.selectedTileId = this.selectedTileId === tileId ? null : tileId;
      this.renderSeedTray();
    }

    assignSelectedToPot(potIdx) {
      if (this.paused || this.levelCompleted) return;
      this.activePotIdx = potIdx;
      const pot = this.pots[potIdx];

      if (this.selectedTileId === null) {
        this.renderPots();
        return;
      }

      if (pot.placedTileIds.length >= pot.capacity) {
        this.audio.playError();
        this.setFeedback(`Pot "${pot.label}" is already at full capacity (${pot.capacity} letters)!`, 'error');
        this.renderPots();
        return;
      }

      const tile = this.tiles.find((t) => t.id === this.selectedTileId);
      if (!tile || tile.usedByPot !== null) return;

      tile.usedByPot = potIdx;
      pot.placedTileIds.push(tile.id);
      this.selectedTileId = null;
      this.audio.playPlace();

      this.evaluatePot(potIdx);
      this.renderAll();
      this.checkLevelCompletion();
    }

    removeTileFromPot(potIdx, slotIdx) {
      if (this.paused || this.levelCompleted) return;
      const pot = this.pots[potIdx];
      const tileId = pot.placedTileIds[slotIdx];
      if (tileId === undefined) return;

      const tile = this.tiles.find((t) => t.id === tileId);
      if (tile) tile.usedByPot = null;

      pot.placedTileIds.splice(slotIdx, 1);
      this.activePotIdx = potIdx;
      this.audio.playRemove();

      this.evaluatePot(potIdx);
      this.setFeedback(`Removed letter from "${pot.label}".`, 'normal');
      this.renderAll();
    }

    removeLastFromPot(potIdx) {
      const pot = this.pots[potIdx];
      if (!pot || pot.placedTileIds.length === 0) return;
      this.removeTileFromPot(potIdx, pot.placedTileIds.length - 1);
    }

    clearPot(potIdx) {
      if (this.paused || this.levelCompleted) return;
      const pot = this.pots[potIdx];
      pot.placedTileIds.forEach((tid) => {
        const tile = this.tiles.find((t) => t.id === tid);
        if (tile) tile.usedByPot = null;
      });
      pot.placedTileIds = [];
      pot.status = 'empty';
      this.activePotIdx = potIdx;
      this.audio.playRemove();
      this.setFeedback(`Cleared "${pot.label}" pot.`, 'normal');
      this.renderAll();
    }

    evaluatePot(potIdx) {
      const pot = this.pots[potIdx];
      const abbr = pot.placedTileIds
        .map((tid) => this.tiles.find((t) => t.id === tid).letter)
        .join('');

      if (abbr.length === 0) {
        pot.status = 'empty';
        return;
      }

      if (abbr.length < pot.capacity) {
        pot.status = 'progress';
        return;
      }

      // Exact validation against intended solution + ordered subsequence + capacity match
      const isExactMatch = abbr === pot.solution && isOrderedSubsequence(pot.label, abbr);

      if (isExactMatch) {
        pot.status = 'bloomed';
        if (!pot.awarded) {
          pot.awarded = true;
          this.score += 35 + pot.capacity * 10;
        }
        this.audio.playBloom();
        this.setFeedback(`"${pot.label}" bloomed with abbreviation ${abbr}!`, 'success');
      } else {
        pot.status = 'invalid';
        this.audio.playError();
        this.setFeedback(`${abbr} does not match the intended ${pot.capacity}-letter abbreviation for "${pot.label}". Remove letters or try Hint.`, 'error');
      }
    }

    useHint() {
      if (this.paused || this.levelCompleted) return;
      const targetIdx = this.pots.findIndex((p) => p.status !== 'bloomed');
      if (targetIdx < 0) return;

      this.clearPot(targetIdx);
      const pot = this.pots[targetIdx];

      for (let i = 0; i < pot.solution.length; i++) {
        const neededChar = pot.solution[i];
        let tile = this.tiles.find((t) => t.letter === neededChar && t.usedByPot === null);
        if (!tile) {
          // Reclaim from another non-bloomed pot if shared
          tile = this.tiles.find((t) => t.letter === neededChar && this.pots[t.usedByPot].status !== 'bloomed');
          if (tile) {
            const oldPot = this.pots[tile.usedByPot];
            oldPot.placedTileIds = oldPot.placedTileIds.filter((id) => id !== tile.id);
            this.evaluatePot(tile.usedByPot);
            tile.usedByPot = null;
          }
        }
        if (tile) {
          tile.usedByPot = targetIdx;
          pot.placedTileIds.push(tile.id);
        }
      }

      this.score = Math.max(0, this.score - 15);
      this.evaluatePot(targetIdx);
      this.setFeedback(`Hint applied to "${pot.label}" (-15 pts).`, 'normal');
      this.renderAll();
      this.checkLevelCompletion();
    }

    checkLevelCompletion() {
      const allBloomed = this.pots.every((p) => p.status === 'bloomed');
      if (!allBloomed) return;

      this.levelCompleted = true;
      const bonus = 100 + this.currentLevelIdx * 25;
      this.score += bonus;
      this.updateHUD();
      this.audio.playLevelClear();

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'ARCADEVERSE_SCORE_SUBMIT',
          game: 'abbreviation-garden',
          score: this.score
        }, '*');
      }

      const isFinal = this.currentLevelIdx === LEVELS.length - 1;
      document.getElementById('comp-tag').textContent = isFinal ? 'ALL 6 GARDEN BEDS BLOOMED' : `LEVEL ${this.currentLevelIdx + 1} CLEARED`;
      document.getElementById('comp-title').textContent = isFinal ? 'MASTER BOTANIST!' : 'LEVEL COMPLETE!';
      document.getElementById('comp-sub').textContent = isFinal
        ? 'You cultivated every abbreviation bed in the nursery!'
        : 'All pots matched their capacities and bloomed.';
      document.getElementById('comp-bonus').textContent = `+${bonus}`;
      document.getElementById('comp-score').textContent = this.score.toLocaleString();

      document.getElementById('btn-next-level').classList.toggle('hidden', isFinal);
      document.getElementById('btn-replay-all').classList.toggle('hidden', !isFinal);

      this.modalComplete.classList.remove('hidden');
    }

    setFeedback(msg, type = 'normal') {
      this.feedbackBanner.textContent = msg;
      this.feedbackBanner.className = `feedback-banner ${type === 'normal' ? '' : type}`;
    }

    /* ===================================================================
       4. RENDERING (DERIVED FROM SINGLE SOURCE OF TRUTH)
       =================================================================== */

    renderAll() {
      this.renderPots();
      this.renderSeedTray();
      this.updateHUD();
    }

    updateHUD() {
      const lv = LEVELS[this.currentLevelIdx];
      const bloomedCount = this.pots.filter((p) => p.status === 'bloomed').length;
      const assignedCount = this.pots.reduce((sum, p) => sum + p.placedTileIds.length, 0);
      const totalSlots = this.pots.reduce((sum, p) => sum + p.capacity, 0);
      const remainingCount = Math.max(0, totalSlots - assignedCount);

      this.hudLevelDesc.textContent = `Level ${lv.num}: ${lv.name}`;
      this.hudLevel.textContent = `${lv.num}/${LEVELS.length}`;
      this.hudBloomed.textContent = `${bloomedCount}/${this.pots.length}`;
      this.hudAssigned.textContent = String(assignedCount);
      this.hudRemaining.textContent = String(remainingCount);
      this.hudScore.textContent = this.score.toLocaleString();
    }

    renderPots() {
      this.potsGrid.innerHTML = '';
      this.pots.forEach((pot, potIdx) => {
        const card = document.createElement('div');
        card.className = 'pot-card';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `${pot.label}, capacity ${pot.capacity} letters`);

        if (potIdx === this.activePotIdx) card.classList.add('active-pot');
        if (pot.status === 'bloomed') card.classList.add('bloomed');
        if (pot.status === 'invalid') card.classList.add('invalid-pot');

        const statusTxt =
          pot.status === 'bloomed' ? 'BLOOMED' :
          pot.status === 'invalid' ? 'INVALID' :
          `${pot.placedTileIds.length}/${pot.capacity}`;

        const flowerSvg = pot.status === 'bloomed'
          ? `<svg class="pot-plant-svg" viewBox="0 0 44 36" aria-hidden="true">
               <path d="M22 34V16" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>
               <path d="M22 26c-5-2-8-6-7-9 4 0 7 3 7 9z" fill="#4ade80"/>
               <circle cx="22" cy="11" r="6" fill="#fb7185"/>
               <circle cx="16" cy="13" r="4" fill="#fda4af"/>
               <circle cx="28" cy="13" r="4" fill="#fda4af"/>
               <circle cx="22" cy="11" r="3" fill="#fde047"/>
             </svg>`
          : `<svg class="pot-plant-svg" viewBox="0 0 44 36" aria-hidden="true">
               <path d="M22 34V22" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round"/>
               <path d="M22 24c-4-2-6-5-5-8 3 0 5 3 5 8z" fill="#86efac"/>
               <path d="M22 24c4-2 6-5 5-8-3 0-5 3-5 8z" fill="#4ade80"/>
             </svg>`;

        card.innerHTML = `
          <div class="pot-top-row">
            <span class="cap-tag">CAP: ${pot.capacity}</span>
            <span class="pot-status-tag">${statusTxt}</span>
          </div>
          ${flowerSvg}
          <div class="pot-label">${pot.label}</div>
        `;

        const rim = document.createElement('div');
        rim.className = 'terracotta-rim';
        for (let s = 0; s < pot.capacity; s++) {
          const slot = document.createElement('button');
          slot.type = 'button';
          slot.className = 'letter-slot';
          const tid = pot.placedTileIds[s];
          if (tid !== undefined) {
            const tile = this.tiles.find((t) => t.id === tid);
            slot.classList.add('filled');
            slot.textContent = tile ? tile.letter : '';
            slot.title = 'Click to remove letter';
            slot.addEventListener('click', (e) => {
              e.stopPropagation();
              this.removeTileFromPot(potIdx, s);
            });
          } else {
            slot.textContent = '';
            slot.title = 'Empty slot';
            slot.addEventListener('click', (e) => {
              e.stopPropagation();
              this.assignSelectedToPot(potIdx);
            });
          }
          rim.appendChild(slot);
        }
        card.appendChild(rim);

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'pot-clear-btn';
        clearBtn.textContent = 'CLEAR POT';
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.clearPot(potIdx);
        });
        card.appendChild(clearBtn);

        card.addEventListener('click', () => this.assignSelectedToPot(potIdx));
        this.potsGrid.appendChild(card);
      });
    }

    renderSeedTray() {
      this.seedTray.innerHTML = '';
      const selTile = this.tiles.find((t) => t.id === this.selectedTileId);
      this.selectedTileBadge.textContent = selTile ? `SELECTED: ${selTile.letter}` : 'NO LETTER SELECTED';

      let availNum = 0;
      this.tiles.forEach((tile) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'seed-tile';
        const used = tile.usedByPot !== null;
        btn.disabled = used;
        if (tile.id === this.selectedTileId) btn.classList.add('selected');

        let badgeHtml = '';
        if (!used) {
          availNum++;
          if (availNum <= 9) badgeHtml = `<span class="seed-idx">${availNum}</span>`;
        }
        btn.innerHTML = `${badgeHtml}<span>${tile.letter}</span>`;
        btn.addEventListener('click', () => this.selectSeedTile(tile.id));
        this.seedTray.appendChild(btn);
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new AbbreviationGardenGame();
  });
})();

