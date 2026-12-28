/**
 * ===================================================================
 * KITCHEN TRIVET TURNS - Offset Timing & Trivet Coordination Puzzle
 * ArcadeVerse Contribution
 * 100% Pure Vanilla JS (ES6+), Zero External Dependencies, Zero Emojis
 * ===================================================================
 */

(function () {
  'use strict';

  /* ===================================================================
     1. CENTRALIZED TIMING & PRACTICE-SPEED CONFIGURATION
     =================================================================== */

  const TIMING_CONFIG = {
    normal: {
      label: 'NORMAL SPEED',
      cycleMultiplier: 1.0,
      windowRatio: 0.16,
      scoreMultiplier: 1.0
    },
    practice: {
      label: 'PRACTICE SPEED',
      cycleMultiplier: 1.6,
      windowRatio: 0.28,
      scoreMultiplier: 0.75
    }
  };

  const STATIONS = [
    { id: 1, name: 'Cast-Iron Skillet', color: '#242423', accent: '#c86d3b' },
    { id: 2, name: 'Copper Kettle', color: '#b45309', accent: '#fbbf24' },
    { id: 3, name: 'Terracotta Bake', color: '#c86b43', accent: '#fde68a' },
    { id: 4, name: 'Dutch Oven', color: '#3a6b52', accent: '#86efac' }
  ];

  const ROUNDS = [
    {
      num: 1,
      name: 'Morning Simmer',
      baseCycleMs: 2600,
      targetFlips: 8,
      offsets: [0.0, 0.22, 0.44, 0.66],
      targetCenter: 0.75
    },
    {
      num: 2,
      name: 'Midday Prep',
      baseCycleMs: 2400,
      targetFlips: 10,
      offsets: [0.0, 0.30, 0.60, 0.15],
      targetCenter: 0.75
    },
    {
      num: 3,
      name: 'Dinner Rush',
      baseCycleMs: 2200,
      targetFlips: 12,
      offsets: [0.0, 0.45, 0.18, 0.68],
      targetCenter: 0.76
    },
    {
      num: 4,
      name: 'Banquet Heat',
      baseCycleMs: 2050,
      targetFlips: 14,
      offsets: [0.0, 0.14, 0.50, 0.64],
      targetCenter: 0.76
    },
    {
      num: 5,
      name: 'Master Chef Service',
      baseCycleMs: 1900,
      targetFlips: 16,
      offsets: [0.0, 0.37, 0.74, 0.21],
      targetCenter: 0.78
    }
  ];

  /* ===================================================================
     2. MAIN GAME CONTROLLER
     =================================================================== */

  class KitchenTrivetGame {
    constructor() {
      // DOM
      this.hudRound = document.getElementById('hud-round');
      this.hudFlips = document.getElementById('hud-flips');
      this.hudStreak = document.getElementById('hud-streak');
      this.hudAccuracy = document.getElementById('hud-accuracy');
      this.hudScore = document.getElementById('hud-score');

      this.roundNameBadge = document.getElementById('round-name-badge');
      this.timingSummary = document.getElementById('timing-summary');
      this.btnPractice = document.getElementById('btn-practice');
      this.tracksContainer = document.getElementById('tracks-container');
      this.feedbackBar = document.getElementById('feedback-bar');

      this.modalHow = document.getElementById('modal-how');
      this.modalPause = document.getElementById('modal-pause');
      this.modalComplete = document.getElementById('modal-complete');

      // State
      this.roundIdx = 0;
      this.practiceMode = false;
      this.paused = false;
      this.roundCompleted = false;
      this.elapsedMs = 0;

      this.score = 0;
      this.successfulFlips = 0;
      this.missedFlips = 0;
      this.roundFlips = 0;
      this.streak = 0;

      this.tracks = [];
      this.trackDom = [];
      this.lastTime = performance.now();
      this.rafId = null;

      this.bindEvents();
      this.initRound(0);
      this.startLoop();
    }

    getEffectiveTiming(roundCfg = ROUNDS[this.roundIdx]) {
      const modeCfg = this.practiceMode ? TIMING_CONFIG.practice : TIMING_CONFIG.normal;
      const cycleMs = Math.round(roundCfg.baseCycleMs * modeCfg.cycleMultiplier);
      const windowRatio = modeCfg.windowRatio;
      const windowMs = Math.round(cycleMs * windowRatio);
      return {
        cycleMs,
        windowRatio,
        windowMs,
        scoreMultiplier: modeCfg.scoreMultiplier,
        targetCenter: roundCfg.targetCenter
      };
    }

    initRound(idx) {
      this.roundIdx = Math.max(0, Math.min(ROUNDS.length - 1, idx));
      const cfg = ROUNDS[this.roundIdx];

      this.roundCompleted = false;
      this.roundFlips = 0;
      this.elapsedMs = 0;

      this.tracks = STATIONS.map((st, i) => ({
        station: st,
        offset: cfg.offsets[i],
        lastCycleIndex: -1,
        flippedThisCycle: false,
        state: 'waiting', // waiting, approaching, ready, flipped, missed
        flashUntilMs: 0,
        flipAnimUntilMs: 0
      }));

      this.buildTrackElements();
      this.updateTimingBanner();
      this.updateHUD();
      this.setFeedback(`Round ${cfg.num}: ${cfg.name} — Flip each trivet when its cursor enters the gold target zone.`, 'normal');
    }

    restartGame() {
      this.score = 0;
      this.successfulFlips = 0;
      this.missedFlips = 0;
      this.streak = 0;
      this.paused = false;
      this.modalPause.classList.add('hidden');
      this.modalComplete.classList.add('hidden');
      this.initRound(0);
    }

    buildTrivetSvg(color, accent) {
      return `
        <svg class="trivet-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="27" fill="none" stroke="${color}" stroke-width="5"/>
          <circle cx="32" cy="32" r="18" fill="none" stroke="${accent}" stroke-width="3"/>
          <line x1="32" y1="5" x2="32" y2="59" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="5" y1="32" x2="59" y2="32" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>
          <circle cx="32" cy="32" r="6" fill="${accent}" stroke="${color}" stroke-width="2.5"/>
        </svg>
      `;
    }

    buildTrackElements() {
      const cfg = ROUNDS[this.roundIdx];
      const eff = this.getEffectiveTiming(cfg);
      this.tracksContainer.innerHTML = '';
      this.trackDom = [];

      this.tracks.forEach((tr, idx) => {
        const row = document.createElement('div');
        row.className = 'track-row';
        row.dataset.track = String(idx);

        const offsetSec = ((tr.offset * eff.cycleMs) / 1000).toFixed(2);

        row.innerHTML = `
          <div class="station-meta">
            <span class="station-name">[${idx + 1}] ${tr.station.name}</span>
            <span class="station-offset">Offset: ${offsetSec}s</span>
            <span class="station-state-pill">WAITING</span>
          </div>
          <div class="trivet-stage">
            <div class="trivet-disc">${this.buildTrivetSvg(tr.station.color, tr.station.accent)}</div>
          </div>
          <div class="timing-lane">
            <div class="target-zone"><div class="target-center-line"></div></div>
            <div class="timing-cursor"></div>
          </div>
          <button class="flip-btn" type="button">FLIP [${idx + 1}]</button>
        `;

        const zone = row.querySelector('.target-zone');
        zone.style.left = `${(eff.targetCenter - eff.windowRatio / 2) * 100}%`;
        zone.style.width = `${eff.windowRatio * 100}%`;

        row.querySelector('.flip-btn').addEventListener('click', () => this.attemptFlip(idx));

        this.tracksContainer.appendChild(row);
        this.trackDom.push({
          row,
          offsetEl: row.querySelector('.station-offset'),
          statePill: row.querySelector('.station-state-pill'),
          disc: row.querySelector('.trivet-disc'),
          zone,
          cursor: row.querySelector('.timing-cursor')
        });
      });
    }

    togglePracticeSpeed() {
      this.practiceMode = !this.practiceMode;
      this.btnPractice.classList.toggle('active', this.practiceMode);
      this.btnPractice.setAttribute('aria-pressed', String(this.practiceMode));
      this.btnPractice.textContent = this.practiceMode ? 'PRACTICE SPEED: ON [P]' : 'PRACTICE SPEED: OFF [P]';

      this.updateTimingBanner();
      const eff = this.getEffectiveTiming();
      this.trackDom.forEach((dom, i) => {
        dom.zone.style.left = `${(eff.targetCenter - eff.windowRatio / 2) * 100}%`;
        dom.zone.style.width = `${eff.windowRatio * 100}%`;
        const offsetSec = ((this.tracks[i].offset * eff.cycleMs) / 1000).toFixed(2);
        dom.offsetEl.textContent = `Offset: ${offsetSec}s`;
      });

      this.setFeedback(
        this.practiceMode
          ? 'Practice Speed ON: Cycle slowed by 60% and valid flip window widened to 28%!'
          : 'Normal Speed restored: Standard cycle and 16% target window.',
        'normal'
      );
    }

    updateTimingBanner() {
      const cfg = ROUNDS[this.roundIdx];
      const eff = this.getEffectiveTiming(cfg);
      this.roundNameBadge.textContent = `Round ${cfg.num}: ${cfg.name}`;
      this.timingSummary.textContent = `Cycle: ${(eff.cycleMs / 1000).toFixed(2)}s | Window: ${Math.round(eff.windowRatio * 100)}% (${eff.windowMs}ms)`;
    }

    bindEvents() {
      this.btnPractice.addEventListener('click', () => this.togglePracticeSpeed());
      document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
      document.getElementById('btn-restart').addEventListener('click', () => this.restartGame());
      document.getElementById('btn-restart-pause').addEventListener('click', () => this.restartGame());

      const openHow = () => {
        this.paused = true;
        this.modalPause.classList.add('hidden');
        this.modalHow.classList.remove('hidden');
      };
      const closeHow = () => {
        this.modalHow.classList.add('hidden');
        this.paused = false;
        this.lastTime = performance.now();
      };

      document.getElementById('btn-how').addEventListener('click', openHow);
      document.getElementById('btn-how-pause').addEventListener('click', openHow);
      document.getElementById('btn-close-how').addEventListener('click', closeHow);
      document.getElementById('btn-start-how').addEventListener('click', closeHow);

      document.getElementById('btn-next-round').addEventListener('click', () => {
        this.modalComplete.classList.add('hidden');
        this.initRound(this.roundIdx + 1);
      });
      document.getElementById('btn-play-again').addEventListener('click', () => this.restartGame());

      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;

        if (e.code === 'Escape' || e.code === 'KeyH') {
          if (!this.modalHow.classList.contains('hidden')) {
            closeHow();
            return;
          }
          if (e.code === 'KeyH') {
            e.preventDefault();
            openHow();
            return;
          }
        }

        if (e.code === 'Space' && this.modalHow.classList.contains('hidden') && this.modalComplete.classList.contains('hidden')) {
          e.preventDefault();
          this.togglePause();
          return;
        }

        if (e.code === 'KeyP') {
          e.preventDefault();
          this.togglePracticeSpeed();
          return;
        }

        if (e.code === 'KeyR') {
          e.preventDefault();
          this.restartGame();
          return;
        }

        if (this.paused || this.roundCompleted || !this.modalHow.classList.contains('hidden')) return;

        if (e.key === '1') this.attemptFlip(0);
        else if (e.key === '2') this.attemptFlip(1);
        else if (e.key === '3') this.attemptFlip(2);
        else if (e.key === '4') this.attemptFlip(3);
      });

      // ArcadeVerse Hub Bridge
      window.addEventListener('message', (e) => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.type === 'ARCADEVERSE_PAUSE') this.togglePause(true);
        else if (e.data.type === 'ARCADEVERSE_RESUME') this.togglePause(false);
        else if (e.data.type === 'ARCADEVERSE_TEARDOWN') this.togglePause(true);
      });
    }

    togglePause(force) {
      this.paused = typeof force === 'boolean' ? force : !this.paused;
      this.modalPause.classList.toggle('hidden', !this.paused);
      if (!this.paused) {
        this.lastTime = performance.now();
      }
    }

    getTrackPhase(track, eff) {
      const shiftedMs = this.elapsedMs + track.offset * eff.cycleMs;
      const cycleIndex = Math.floor(shiftedMs / eff.cycleMs);
      const phase = (shiftedMs % eff.cycleMs) / eff.cycleMs;
      return { cycleIndex, phase };
    }

    attemptFlip(trackIdx) {
      if (this.paused || this.roundCompleted) return;
      const tr = this.tracks[trackIdx];
      const eff = this.getEffectiveTiming();
      const { phase } = this.getTrackPhase(tr, eff);

      if (tr.flippedThisCycle) {
        this.setFeedback(`Station ${trackIdx + 1} already flipped this cycle!`, 'normal');
        return;
      }

      const halfWin = eff.windowRatio / 2;
      const dist = Math.abs(phase - eff.targetCenter);

      if (dist <= halfWin) {
        // Valid Flip!
        tr.flippedThisCycle = true;
        tr.state = 'flipped';
        tr.flashUntilMs = this.elapsedMs + 340;
        tr.flipAnimUntilMs = this.elapsedMs + 320;

        this.successfulFlips++;
        this.roundFlips++;
        this.streak++;

        const accuracyFactor = 1 - dist / halfWin;
        const pts = Math.round((40 + accuracyFactor * 30 + Math.min(this.streak, 10) * 5) * eff.scoreMultiplier);
        this.score += pts;

        this.setFeedback(`Clean flip on ${tr.station.name}! +${pts} pts (Streak: ${this.streak})`, 'good');
        this.updateHUD();

        const cfg = ROUNDS[this.roundIdx];
        if (this.roundFlips >= cfg.targetFlips) {
          this.completeRound();
        }
      } else {
        // Early / Off-target Mistake
        tr.state = 'missed';
        tr.flashUntilMs = this.elapsedMs + 340;
        this.missedFlips++;
        this.streak = 0;
        this.score = Math.max(0, this.score - 15);
        this.setFeedback(`Off-target flip on ${tr.station.name}! Wait for the gold zone. (-15 pts)`, 'bad');
        this.updateHUD();
      }
    }

    completeRound() {
      this.roundCompleted = true;
      const cfg = ROUNDS[this.roundIdx];
      const eff = this.getEffectiveTiming(cfg);
      const roundBonus = Math.round((100 + cfg.num * 40) * eff.scoreMultiplier);
      this.score += roundBonus;
      this.updateHUD();

      const totalAttempts = this.successfulFlips + this.missedFlips;
      const acc = totalAttempts > 0 ? Math.round((this.successfulFlips / totalAttempts) * 100) : 100;
      const isFinal = this.roundIdx === ROUNDS.length - 1;

      document.getElementById('comp-tag').textContent = isFinal ? 'ALL 5 ROUNDS COMPLETE' : `ROUND ${cfg.num} COMPLETE`;
      document.getElementById('comp-title').textContent = isFinal ? 'MASTER CHEF!' : `${cfg.name} Cleared!`;
      document.getElementById('comp-sub').textContent = isFinal
        ? 'Every kitchen trivet coordinated across all five dinner services!'
        : `Round bonus: +${roundBonus} pts. Ready for the next service?`;
      document.getElementById('comp-score').textContent = this.score.toLocaleString();
      document.getElementById('comp-acc').textContent = `${acc}%`;
      document.getElementById('comp-hits').textContent = String(this.successfulFlips);
      document.getElementById('comp-misses').textContent = String(this.missedFlips);

      document.getElementById('btn-next-round').classList.toggle('hidden', isFinal);
      document.getElementById('btn-play-again').classList.toggle('hidden', !isFinal);
      this.modalComplete.classList.remove('hidden');

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'ARCADEVERSE_SCORE_SUBMIT',
          game: 'kitchen-trivet-turns',
          score: this.score
        }, '*');
      }
    }

    setFeedback(msg, kind = 'normal') {
      this.feedbackBar.textContent = msg;
      this.feedbackBar.className = `feedback-bar ${kind === 'normal' ? '' : kind}`;
    }

    updateHUD() {
      const cfg = ROUNDS[this.roundIdx];
      const totalAttempts = this.successfulFlips + this.missedFlips;
      const acc = totalAttempts > 0 ? Math.round((this.successfulFlips / totalAttempts) * 100) : 100;

      this.hudRound.textContent = `${cfg.num} / ${ROUNDS.length}`;
      this.hudFlips.textContent = `${this.roundFlips} / ${cfg.targetFlips}`;
      this.hudStreak.textContent = String(this.streak);
      this.hudAccuracy.textContent = `${acc}%`;
      this.hudScore.textContent = this.score.toLocaleString();
    }

    update(dtMs) {
      if (this.paused || this.roundCompleted) return;

      this.elapsedMs += dtMs;
      const eff = this.getEffectiveTiming();
      const winStart = eff.targetCenter - eff.windowRatio / 2;
      const winEnd = eff.targetCenter + eff.windowRatio / 2;

      for (let i = 0; i < this.tracks.length; i++) {
        const tr = this.tracks[i];
        const dom = this.trackDom[i];
        const { cycleIndex, phase } = this.getTrackPhase(tr, eff);

        // New cycle reset
        if (cycleIndex !== tr.lastCycleIndex) {
          tr.lastCycleIndex = cycleIndex;
          tr.flippedThisCycle = false;
        }

        // Determine track state
        if (this.elapsedMs < tr.flashUntilMs) {
          // Keep temporary flipped/missed feedback
        } else if (phase >= winStart && phase <= winEnd && !tr.flippedThisCycle) {
          tr.state = 'ready';
        } else if (phase > winEnd && !tr.flippedThisCycle && phase < winEnd + 0.08) {
          // Missed window if player let it pass without flipping? Count gentle miss once per cycle
          if (tr.state === 'ready') {
            tr.state = 'missed';
            tr.flashUntilMs = this.elapsedMs + 300;
            this.missedFlips++;
            this.streak = 0;
            this.updateHUD();
          }
        } else if (phase >= winStart - 0.18 && phase < winStart) {
          tr.state = 'approaching';
        } else {
          tr.state = 'waiting';
        }

        // Update DOM visuals
        dom.cursor.style.left = `${phase * 100}%`;
        dom.row.classList.remove('state-ready', 'state-flipped', 'state-missed');
        if (tr.state === 'ready') dom.row.classList.add('state-ready');
        else if (tr.state === 'flipped') dom.row.classList.add('state-flipped');
        else if (tr.state === 'missed') dom.row.classList.add('state-missed');

        const stateLabels = {
          waiting: 'WAITING',
          approaching: 'APPROACHING',
          ready: 'READY TO FLIP',
          flipped: 'FLIPPED',
          missed: 'MISSED'
        };
        dom.statePill.textContent = stateLabels[tr.state] || 'WAITING';

        const isFlipping = this.elapsedMs < tr.flipAnimUntilMs;
        dom.disc.classList.toggle('flipping', isFlipping);
        if (!isFlipping) {
          dom.disc.style.transform = `rotate(${Math.round(phase * 360)}deg)`;
        } else {
          dom.disc.style.transform = '';
        }
      }
    }

    startLoop() {
      const tick = (now) => {
        const dtMs = Math.min(now - this.lastTime, 50);
        this.lastTime = now;
        this.update(dtMs);
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new KitchenTrivetGame();
  });
})();

