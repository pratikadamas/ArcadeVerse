/**
 * ===================================================================
 * CONTAINER CODE: THE ABBREVIATION PUZZLE
 * ArcadeVerse Contribution
 * 100% Pure Vanilla JS (ES6+), Zero External Dependencies, Zero Emojis
 * ===================================================================
 */

(function () {
  'use strict';

  /* ===================================================================
     1. ABBREVIATION VALIDATION & LEVEL DATA (10 SOLVABLE LEVELS)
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

  const LEVELS = [
    {
      num: 1,
      title: 'Receiving Bay',
      rows: 2,
      cols: 2,
      containers: [
        { label: 'Copper Wire', capacity: 2, options: ['CW', 'CR', 'CI'] },
        { label: 'Copper Wash', capacity: 2, options: ['CW', 'CS', 'CA'] },
        { label: 'Steel Bolt', capacity: 2, options: ['SB', 'ST', 'SL'] },
        { label: 'Steel Bar', capacity: 2, options: ['SB', 'SR', 'SA'] }
      ]
    },
    {
      num: 2,
      title: 'Fastener Rack',
      rows: 2,
      cols: 2,
      containers: [
        { label: 'Iron Pipe', capacity: 2, options: ['IP', 'IR', 'IN'] },
        { label: 'Iron Plate', capacity: 2, options: ['IP', 'IL', 'IT'] },
        { label: 'Brass Valve', capacity: 2, options: ['BV', 'BR', 'BL'] },
        { label: 'Brass Vent', capacity: 2, options: ['BV', 'BN', 'BT'] }
      ]
    },
    {
      num: 3,
      title: 'Power Grid',
      rows: 2,
      cols: 3,
      containers: [
        { label: 'Solar Panel', capacity: 2, options: ['SP', 'SL', 'SR'] },
        { label: 'Surge Protector', capacity: 2, options: ['SP', 'SG', 'SR'] },
        { label: 'Signal Probe', capacity: 2, options: ['SP', 'SN', 'SB'] },
        { label: 'Power Cable', capacity: 2, options: ['PC', 'PW', 'PB'] },
        { label: 'Power Cell', capacity: 2, options: ['PC', 'PL', 'PE'] },
        { label: 'Pulse Coil', capacity: 2, options: ['PC', 'PL', 'PI'] }
      ]
    },
    {
      num: 4,
      title: 'Fluid Lines',
      rows: 2,
      cols: 3,
      containers: [
        { label: 'Water Pump', capacity: 2, options: ['WP', 'WT', 'WM'] },
        { label: 'Waste Pipe', capacity: 2, options: ['WP', 'WS', 'WE'] },
        { label: 'Water Valve', capacity: 2, options: ['WV', 'WT', 'VL'] },
        { label: 'Air Filter', capacity: 2, options: ['AF', 'AR', 'AL'] },
        { label: 'Acid Flask', capacity: 2, options: ['AF', 'AC', 'AK'] },
        { label: 'Air Fan', capacity: 2, options: ['AF', 'AN', 'AI'] }
      ]
    },
    {
      num: 5,
      title: 'Three-Letter Dock',
      rows: 2,
      cols: 3,
      containers: [
        { label: 'Control Relay', capacity: 3, options: ['CRL', 'CTR', 'CLY'] },
        { label: 'Copper Rail', capacity: 3, options: ['CRL', 'CPR', 'CAL'] },
        { label: 'Cooling Rack', capacity: 3, options: ['CRK', 'CLG', 'CLR'] },
        { label: 'Metal Sheet', capacity: 3, options: ['MSH', 'MTL', 'MST'] },
        { label: 'Motor Shaft', capacity: 3, options: ['MSH', 'MTR', 'MST'] },
        { label: 'Main Switch', capacity: 3, options: ['MSW', 'MNS', 'MST'] }
      ]
    },
    {
      num: 6,
      title: 'Warehouse Sector A',
      rows: 3,
      cols: 3,
      containers: [
        { label: 'Steel Tube', capacity: 2, options: ['ST', 'SL', 'SB'] },
        { label: 'Storm Tank', capacity: 2, options: ['ST', 'SM', 'SK'] },
        { label: 'Steam Trap', capacity: 2, options: ['ST', 'SP', 'SR'] },
        { label: 'Glass Tube', capacity: 2, options: ['GT', 'GL', 'GB'] },
        { label: 'Gear Train', capacity: 2, options: ['GT', 'GR', 'GN'] },
        { label: 'Gas Tank', capacity: 2, options: ['GT', 'GS', 'GK'] },
        { label: 'Lead Block', capacity: 2, options: ['LB', 'LD', 'LK'] },
        { label: 'Laser Beam', capacity: 2, options: ['LB', 'LR', 'LM'] },
        { label: 'Light Bulb', capacity: 2, options: ['LB', 'LT', 'LU'] }
      ]
    },
    {
      num: 7,
      title: 'Cryo & Fuel Bay',
      rows: 3,
      cols: 3,
      containers: [
        { label: 'Fuel Cell', capacity: 2, options: ['FC', 'FL', 'FE'] },
        { label: 'Frost Core', capacity: 2, options: ['FC', 'FR', 'FE'] },
        { label: 'Foam Case', capacity: 2, options: ['FC', 'FM', 'FS'] },
        { label: 'Cryo Pod', capacity: 2, options: ['CP', 'CR', 'CD'] },
        { label: 'Coolant Pump', capacity: 2, options: ['CP', 'CL', 'CM'] },
        { label: 'Cargo Pack', capacity: 2, options: ['CP', 'CG', 'CK'] },
        { label: 'Heat Sink', capacity: 2, options: ['HS', 'HT', 'HK'] },
        { label: 'Hydro Seal', capacity: 2, options: ['HS', 'HD', 'HL'] },
        { label: 'Heavy Strap', capacity: 2, options: ['HS', 'HV', 'HP'] }
      ]
    },
    {
      num: 8,
      title: 'Robotics Assembly',
      rows: 3,
      cols: 3,
      containers: [
        { label: 'Servo Motor', capacity: 3, options: ['SMO', 'SRV', 'SVM'] },
        { label: 'Sensor Module', capacity: 3, options: ['SMO', 'SNR', 'SML'] },
        { label: 'System Monitor', capacity: 3, options: ['SMN', 'SYS', 'SMT'] },
        { label: 'Drive Belt', capacity: 3, options: ['DBT', 'DRV', 'DBL'] },
        { label: 'Data Bridge', capacity: 3, options: ['DBR', 'DTB', 'DBG'] },
        { label: 'Dock Bracket', capacity: 3, options: ['DBK', 'DCK', 'DBR'] },
        { label: 'Logic Board', capacity: 3, options: ['LGB', 'LGC', 'LBD'] },
        { label: 'Laser Beacon', capacity: 3, options: ['LBC', 'LSR', 'LBN'] },
        { label: 'Load Balancer', capacity: 3, options: ['LBC', 'LDB', 'LBR'] }
      ]
    },
    {
      num: 9,
      title: 'Orbital Cargo Dock',
      rows: 3,
      cols: 4,
      containers: [
        { label: 'Solar Array', capacity: 2, options: ['SA', 'SL', 'SR'] },
        { label: 'Shield Armor', capacity: 2, options: ['SA', 'SH', 'SM'] },
        { label: 'Signal Amp', capacity: 2, options: ['SA', 'SG', 'SP'] },
        { label: 'Static Anchor', capacity: 2, options: ['SA', 'ST', 'SC'] },
        { label: 'Core Module', capacity: 2, options: ['CM', 'CR', 'CL'] },
        { label: 'Cargo Manifest', capacity: 2, options: ['CM', 'CG', 'CF'] },
        { label: 'Control Matrix', capacity: 2, options: ['CM', 'CT', 'CX'] },
        { label: 'Coolant Manifold', capacity: 2, options: ['CM', 'CN', 'CD'] },
        { label: 'Relay Node', capacity: 2, options: ['RN', 'RL', 'RD'] },
        { label: 'Radar Net', capacity: 2, options: ['RN', 'RR', 'RT'] },
        { label: 'Reactor Nozzle', capacity: 2, options: ['RN', 'RC', 'RZ'] },
        { label: 'Rotor Nut', capacity: 2, options: ['RN', 'RT', 'RU'] }
      ]
    },
    {
      num: 10,
      title: 'Master Logistics Hub',
      rows: 3,
      cols: 4,
      containers: [
        { label: 'Prime Conduit', capacity: 3, options: ['PCD', 'PRM', 'PCT'] },
        { label: 'Power Circuit', capacity: 3, options: ['PCT', 'PWR', 'PCR'] },
        { label: 'Plasma Chamber', capacity: 3, options: ['PCM', 'PLS', 'PCB'] },
        { label: 'Pressure Cap', capacity: 3, options: ['PCP', 'PRS', 'PRC'] },
        { label: 'Valve Housing', capacity: 3, options: ['VHS', 'VLV', 'VHG'] },
        { label: 'Vacuum Hood', capacity: 3, options: ['VHD', 'VCM', 'VCD'] },
        { label: 'Vent Heater', capacity: 3, options: ['VHT', 'VNT', 'VHR'] },
        { label: 'Volt Harness', capacity: 3, options: ['VHR', 'VLT', 'VHS'] },
        { label: 'Thermal Shield', capacity: 3, options: ['TSH', 'THM', 'TSD'] },
        { label: 'Turbine Shaft', capacity: 3, options: ['TSH', 'TRB', 'TSF'] },
        { label: 'Torque Sensor', capacity: 3, options: ['TSN', 'TRQ', 'TSR'] },
        { label: 'Thrust Stage', capacity: 3, options: ['TST', 'THR', 'TSG'] }
      ]
    }
  ];

  /* ===================================================================
     2. MAIN PUZZLE ENGINE
     =================================================================== */

  class ContainerCodeGame {
    constructor() {
      // DOM Elements
      this.hudLevelTitle = document.getElementById('hud-level-title');
      this.hudLevel = document.getElementById('hud-level');
      this.hudAssigned = document.getElementById('hud-assigned');
      this.hudScore = document.getElementById('hud-score');

      this.workspace = document.getElementById('puzzle-workspace');
      this.containerGrid = document.getElementById('container-grid');
      this.boardStatusBadge = document.getElementById('board-status-badge');

      this.inspCapacity = document.getElementById('insp-capacity');
      this.inspLabel = document.getElementById('insp-label');
      this.inspNeighbors = document.getElementById('insp-neighbors');
      this.inspAssigned = document.getElementById('insp-assigned');
      this.choicesGrid = document.getElementById('choices-grid');
      this.feedbackBox = document.getElementById('feedback-box');

      this.screenMenu = document.getElementById('screen-menu');
      this.screenHow = document.getElementById('screen-how');
      this.screenPause = document.getElementById('screen-pause');
      this.screenComplete = document.getElementById('screen-complete');

      // Persistent State
      this.saveData = this.loadProgress();
      this.state = 'MENU'; // MENU, PLAYING, PAUSED, COMPLETE
      this.currentLevelNum = 1;
      this.selectedIdx = 0;
      this.assignments = [];
      this.mistakes = 0;
      this.totalScore = 0;

      this.bindEvents();
      this.refreshMenu();
    }

    loadProgress() {
      const defaults = { unlockedLevel: 1, clearedCount: 0, bestScore: 0 };
      try {
        const raw = localStorage.getItem('arcadeverse_container_code_save');
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return defaults;
        return {
          unlockedLevel: Math.min(10, Math.max(1, Number(parsed.unlockedLevel) || 1)),
          clearedCount: Math.min(10, Math.max(0, Number(parsed.clearedCount) || 0)),
          bestScore: Math.max(0, Number(parsed.bestScore) || 0)
        };
      } catch (e) {
        return defaults;
      }
    }

    saveProgress() {
      try {
        localStorage.setItem('arcadeverse_container_code_save', JSON.stringify(this.saveData));
      } catch (e) {}
    }

    bindEvents() {
      document.getElementById('btn-play').addEventListener('click', () => {
        this.startLevel(this.currentLevelNum);
      });

      document.getElementById('btn-how-menu').addEventListener('click', () => {
        this.screenHow.classList.remove('hidden');
      });

      document.getElementById('btn-how-hud').addEventListener('click', () => {
        if (this.state === 'PLAYING') this.state = 'PAUSED';
        this.screenHow.classList.remove('hidden');
      });

      const closeHow = () => {
        this.screenHow.classList.add('hidden');
        if (this.state === 'PAUSED' && this.screenPause.classList.contains('hidden')) {
          this.state = 'PLAYING';
        }
      };

      document.getElementById('btn-close-how').addEventListener('click', closeHow);
      document.getElementById('btn-back-how').addEventListener('click', closeHow);

      document.getElementById('btn-restart-hud').addEventListener('click', () => {
        this.startLevel(this.currentLevelNum);
      });

      document.getElementById('btn-pause').addEventListener('click', () => {
        if (this.state === 'PLAYING') this.pauseGame();
        else if (this.state === 'PAUSED') this.resumeGame();
      });

      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-restart-pause').addEventListener('click', () => this.startLevel(this.currentLevelNum));
      document.getElementById('btn-menu-pause').addEventListener('click', () => this.openMenu());

      document.getElementById('btn-clear-slot').addEventListener('click', () => {
        if (this.state !== 'PLAYING') return;
        this.assignments[this.selectedIdx] = null;
        this.setFeedback('Slot cleared. Pick an abbreviation.', 'normal');
        this.renderBoard();
        this.renderInspector();
      });

      document.getElementById('btn-submit').addEventListener('click', () => this.checkAnswers());

      document.getElementById('btn-next-level').addEventListener('click', () => {
        if (this.currentLevelNum < 10) {
          this.startLevel(this.currentLevelNum + 1);
        } else {
          this.totalScore = 0;
          this.startLevel(1);
        }
      });

      document.getElementById('btn-menu-complete').addEventListener('click', () => this.openMenu());

      // Keyboard Controls
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          if (!this.screenHow.classList.contains('hidden')) {
            closeHow();
          } else if (this.state === 'PLAYING') {
            this.pauseGame();
          } else if (this.state === 'PAUSED') {
            this.resumeGame();
          }
          return;
        }

        if (e.code === 'KeyR' && (this.state === 'PLAYING' || this.state === 'PAUSED')) {
          this.startLevel(this.currentLevelNum);
          return;
        }

        if (this.state !== 'PLAYING') return;

        const lv = LEVELS[this.currentLevelNum - 1];
        const r = Math.floor(this.selectedIdx / lv.cols);
        const c = this.selectedIdx % lv.cols;

        if (e.code === 'ArrowRight') {
          e.preventDefault();
          this.selectContainer(r * lv.cols + ((c + 1) % lv.cols));
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          this.selectContainer(r * lv.cols + ((c - 1 + lv.cols) % lv.cols));
        } else if (e.code === 'ArrowDown') {
          e.preventDefault();
          this.selectContainer(((r + 1) % lv.rows) * lv.cols + c);
        } else if (e.code === 'ArrowUp') {
          e.preventDefault();
          this.selectContainer(((r - 1 + lv.rows) % lv.rows) * lv.cols + c);
        } else if (e.code === 'Enter') {
          e.preventDefault();
          const allFilled = this.assignments.every((a) => a !== null);
          if (allFilled) {
            this.checkAnswers();
          }
        }
      });

      // ArcadeVerse Hub Bridge
      window.addEventListener('message', (e) => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.type === 'ARCADEVERSE_PAUSE' && this.state === 'PLAYING') this.pauseGame();
        else if (e.data.type === 'ARCADEVERSE_RESUME' && this.state === 'PAUSED') this.resumeGame();
        else if (e.data.type === 'ARCADEVERSE_TEARDOWN') this.pauseGame();
      });
    }

    refreshMenu() {
      document.getElementById('menu-cleared').textContent = `${this.saveData.clearedCount} / 10`;
      document.getElementById('menu-best-score').textContent = this.saveData.bestScore.toLocaleString();

      const grid = document.getElementById('level-picker-grid');
      grid.innerHTML = '';
      LEVELS.forEach((lv) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lvl-pick-btn';
        if (lv.num === this.currentLevelNum) btn.classList.add('active');
        btn.disabled = lv.num > this.saveData.unlockedLevel;
        btn.textContent = `L${lv.num}`;
        btn.title = lv.title;
        btn.addEventListener('click', () => {
          this.currentLevelNum = lv.num;
          this.refreshMenu();
        });
        grid.appendChild(btn);
      });
    }

    startLevel(num) {
      this.currentLevelNum = num;
      const lv = LEVELS[num - 1];
      this.assignments = Array(lv.containers.length).fill(null);
      this.selectedIdx = 0;
      this.mistakes = 0;

      this.screenMenu.classList.add('hidden');
      this.screenHow.classList.add('hidden');
      this.screenPause.classList.add('hidden');
      this.screenComplete.classList.add('hidden');
      this.workspace.classList.remove('hidden');

      this.state = 'PLAYING';
      this.setFeedback('Select an abbreviation for Container #1. Watch out for neighbor conflicts!', 'normal');
      this.renderBoard();
      this.renderInspector();
      this.updateHUD();
    }

    pauseGame() {
      if (this.state !== 'PLAYING') return;
      this.state = 'PAUSED';
      this.screenPause.classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'PAUSED') return;
      this.screenPause.classList.add('hidden');
      this.state = 'PLAYING';
    }

    openMenu() {
      this.state = 'MENU';
      this.workspace.classList.add('hidden');
      this.screenPause.classList.add('hidden');
      this.screenComplete.classList.add('hidden');
      this.screenHow.classList.add('hidden');
      this.refreshMenu();
      this.screenMenu.classList.remove('hidden');
    }

    getNeighborIndices(idx) {
      const lv = LEVELS[this.currentLevelNum - 1];
      const r = Math.floor(idx / lv.cols);
      const c = idx % lv.cols;
      const neighbors = [];
      if (r > 0) neighbors.push((r - 1) * lv.cols + c);
      if (r < lv.rows - 1) neighbors.push((r + 1) * lv.cols + c);
      if (c > 0) neighbors.push(r * lv.cols + (c - 1));
      if (c < lv.cols - 1) neighbors.push(r * lv.cols + (c + 1));
      return neighbors;
    }

    validateContainer(idx) {
      const lv = LEVELS[this.currentLevelNum - 1];
      const cont = lv.containers[idx];
      const code = this.assignments[idx];
      if (!code) return { status: 'empty', reason: '' };

      if (code.length < 2 || code.length > cont.capacity) {
        return { status: 'invalid', reason: `Exceeds capacity (${cont.capacity})` };
      }
      if (!isOrderedSubsequence(cont.label, code)) {
        return { status: 'invalid', reason: 'Not an ordered abbreviation' };
      }

      const neighbors = this.getNeighborIndices(idx);
      const conflictingNeighbor = neighbors.find((nIdx) => this.assignments[nIdx] === code);
      if (conflictingNeighbor !== undefined) {
        return { status: 'conflict', reason: `Conflicts with Neighbor #${conflictingNeighbor + 1}` };
      }

      return { status: 'valid', reason: 'Valid' };
    }

    selectContainer(idx) {
      this.selectedIdx = idx;
      this.renderBoard();
      this.renderInspector();
    }

    assignAbbreviation(code) {
      if (this.state !== 'PLAYING') return;
      this.assignments[this.selectedIdx] = code;
      const res = this.validateContainer(this.selectedIdx);

      if (res.status === 'conflict') {
        this.setFeedback(`Conflict! ${code} is valid for this label, but ${res.reason}. Choose another option.`, 'error');
      } else if (res.status === 'valid') {
        this.setFeedback(`Assigned ${code} to Container #${this.selectedIdx + 1}.`, 'success');
      }

      this.renderBoard();
      this.renderInspector();
      this.updateHUD();
    }

    setFeedback(msg, type = 'normal') {
      this.feedbackBox.textContent = msg;
      this.feedbackBox.className = `feedback-box ${type === 'normal' ? '' : type}`;
    }

    updateHUD() {
      const lv = LEVELS[this.currentLevelNum - 1];
      const assignedCount = this.assignments.filter((a) => a !== null).length;
      this.hudLevelTitle.textContent = `Level ${lv.num}: ${lv.title}`;
      this.hudLevel.textContent = `${lv.num}/10`;
      this.hudAssigned.textContent = `${assignedCount}/${lv.containers.length}`;
      this.hudScore.textContent = this.totalScore.toLocaleString();
    }

    renderBoard() {
      const lv = LEVELS[this.currentLevelNum - 1];
      this.containerGrid.style.gridTemplateColumns = `repeat(${lv.cols}, minmax(0, 1fr))`;
      this.containerGrid.innerHTML = '';

      const selectedNeighbors = this.getNeighborIndices(this.selectedIdx);
      let conflictCount = 0;

      lv.containers.forEach((cont, idx) => {
        const val = this.validateContainer(idx);
        if (val.status === 'conflict') conflictCount++;

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'container-tile';
        if (idx === this.selectedIdx) tile.classList.add('selected');
        if (selectedNeighbors.includes(idx)) tile.classList.add('neighbor');
        if (val.status === 'valid') tile.classList.add('valid');
        if (val.status === 'conflict' || val.status === 'invalid') tile.classList.add('conflict');

        const code = this.assignments[idx];
        const stateText =
          val.status === 'valid' ? 'VALID' :
          val.status === 'conflict' ? 'CONFLICT' :
          val.status === 'invalid' ? 'INVALID' : 'UNASSIGNED';

        const stateCls =
          val.status === 'valid' ? 'ok' :
          val.status === 'conflict' || val.status === 'invalid' ? 'err' : '';

        tile.innerHTML = `
          <div class="tile-top">
            <span class="tile-id">BAY #${idx + 1}</span>
            <span class="tile-cap">CAP ${cont.capacity}</span>
          </div>
          <div class="tile-label">${cont.label}</div>
          <div class="tile-bottom">
            <span class="tile-code ${code ? '' : 'empty'}">${code || '---'}</span>
            <span class="tile-state ${stateCls}">${stateText}</span>
          </div>
        `;

        tile.addEventListener('click', () => this.selectContainer(idx));
        this.containerGrid.appendChild(tile);
      });

      this.boardStatusBadge.textContent = conflictCount > 0 ? `${conflictCount} CONFLICT(S)` : `BAY #${this.selectedIdx + 1} SELECTED`;
    }

    renderInspector() {
      const lv = LEVELS[this.currentLevelNum - 1];
      const cont = lv.containers[this.selectedIdx];
      const neighbors = this.getNeighborIndices(this.selectedIdx);

      this.inspCapacity.textContent = `MAX: ${cont.capacity} CHARS`;
      this.inspLabel.textContent = cont.label;
      this.inspNeighbors.textContent = `Neighbors: ${neighbors.map((n) => `#${n + 1}`).join(', ')}`;
      this.inspAssigned.textContent = this.assignments[this.selectedIdx] || 'NONE';

      this.choicesGrid.innerHTML = '';
      cont.options.forEach((opt) => {
        const conflictNeighbor = neighbors.find((nIdx) => this.assignments[nIdx] === opt);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        if (this.assignments[this.selectedIdx] === opt) btn.classList.add('active');
        if (conflictNeighbor !== undefined) btn.classList.add('will-conflict');

        const sub = conflictNeighbor !== undefined ? `CONFLICTS #${conflictNeighbor + 1}` : `${opt.length} CHARS`;
        btn.innerHTML = `<span>${opt}</span><span class="choice-sub">${sub}</span>`;
        btn.addEventListener('click', () => this.assignAbbreviation(opt));
        this.choicesGrid.appendChild(btn);
      });
    }

    checkAnswers() {
      if (this.state !== 'PLAYING') return;
      const lv = LEVELS[this.currentLevelNum - 1];

      const emptyIdx = this.assignments.findIndex((a) => a === null);
      if (emptyIdx >= 0) {
        this.mistakes++;
        this.selectContainer(emptyIdx);
        this.setFeedback(`Container #${emptyIdx + 1} is still unassigned! Fill all containers first.`, 'error');
        return;
      }

      for (let i = 0; i < lv.containers.length; i++) {
        const res = this.validateContainer(i);
        if (res.status !== 'valid') {
          this.mistakes++;
          this.totalScore = Math.max(0, this.totalScore - 20);
          this.selectContainer(i);
          this.setFeedback(`Submission rejected: Container #${i + 1} (${res.reason}).`, 'error');
          this.updateHUD();
          return;
        }
      }

      // Level Solved!
      const basePts = lv.containers.length * 50;
      const cleanBonus = this.mistakes === 0 ? 100 : 0;
      const levelScore = basePts + cleanBonus;
      this.totalScore += levelScore;

      if (this.currentLevelNum > this.saveData.clearedCount) {
        this.saveData.clearedCount = this.currentLevelNum;
      }
      if (this.currentLevelNum >= this.saveData.unlockedLevel && this.currentLevelNum < 10) {
        this.saveData.unlockedLevel = this.currentLevelNum + 1;
      }
      if (this.totalScore > this.saveData.bestScore) {
        this.saveData.bestScore = this.totalScore;
      }
      this.saveProgress();
      this.updateHUD();

      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'ARCADEVERSE_SCORE_SUBMIT',
          game: 'container-code',
          score: this.totalScore
        }, '*');
      }

      this.state = 'COMPLETE';
      document.getElementById('comp-level-score').textContent = levelScore.toLocaleString();
      document.getElementById('comp-total-score').textContent = this.totalScore.toLocaleString();

      const btnNext = document.getElementById('btn-next-level');
      if (this.currentLevelNum === 10) {
        document.getElementById('comp-badge').textContent = 'ALL 10 LEVELS COMPLETE';
        document.getElementById('comp-title').textContent = 'MASTER LOGISTICS COMPLETE!';
        document.getElementById('comp-sub').textContent = 'You solved every abbreviation puzzle with zero remaining conflicts.';
        btnNext.textContent = 'PLAY AGAIN FROM LEVEL 1';
      } else {
        document.getElementById('comp-badge').textContent = `LEVEL ${lv.num} CLEARED`;
        document.getElementById('comp-title').textContent = `${lv.title} Complete!`;
        document.getElementById('comp-sub').textContent = this.mistakes === 0 ? 'Perfect clear! +100 No-Mistake Bonus.' : 'All containers labeled without neighbor conflicts.';
        btnNext.textContent = `NEXT: LEVEL ${lv.num + 1}`;
      }

      this.screenComplete.classList.remove('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new ContainerCodeGame();
  });
})();
