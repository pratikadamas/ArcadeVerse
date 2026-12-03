/**
 * Signal Forge - Logic Gate Breadboard Routing & Timing Diagram Puzzle
 * Features 12 levels of combinational and clocked sequential logic gates
 * (NOT, AND, OR, NAND, XOR, D-FF), breadboard placement, wire routing,
 * propagation evaluation, and live waveform / truth-table comparison.
 */

class LogicSimulator {
  static evaluateGate(type, in1, in2 = 0, state = 0) {
    switch (type) {
      case 'NOT':
        return { out: in1 ? 0 : 1, nextState: 0 };
      case 'AND':
        return { out: (in1 && in2) ? 1 : 0, nextState: 0 };
      case 'OR':
        return { out: (in1 || in2) ? 1 : 0, nextState: 0 };
      case 'NAND':
        return { out: !(in1 && in2) ? 1 : 0, nextState: 0 };
      case 'XOR':
        return { out: (in1 ^ in2) ? 1 : 0, nextState: 0 };
      case 'DFF':
        // D-Flip-Flop: output is current state, nextState captures in1 (D input)
        return { out: state, nextState: in1 };
      default:
        return { out: 0, nextState: 0 };
    }
  }
}

const SIGNAL_FORGE_LEVELS = [
  {
    id: 1,
    name: 'Inverter Basics',
    inputs: ['A'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 1, 0, 1] },
    targetSequence: [1, 0, 1, 0],
    availableGates: ['NOT', 'AND']
  },
  {
    id: 2,
    name: 'AND Gate Conjunction',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [0, 0, 0, 1],
    availableGates: ['AND', 'OR', 'NOT']
  },
  {
    id: 3,
    name: 'OR Disjunction',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [0, 1, 1, 1],
    availableGates: ['OR', 'AND', 'NOT']
  },
  {
    id: 4,
    name: 'NAND Universality',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [1, 1, 1, 0],
    availableGates: ['NAND', 'AND', 'OR']
  },
  {
    id: 5,
    name: 'XOR Parity Detector',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [0, 1, 1, 0],
    availableGates: ['XOR', 'NAND', 'OR']
  },
  {
    id: 6,
    name: 'Half Adder Sum',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 1, 0, 1], 'B': [0, 0, 1, 1] },
    targetSequence: [0, 1, 1, 0],
    availableGates: ['XOR', 'AND']
  },
  {
    id: 7,
    name: 'Half Adder Carry',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 1, 0, 1], 'B': [0, 0, 1, 1] },
    targetSequence: [0, 0, 0, 1],
    availableGates: ['AND', 'OR', 'NOT']
  },
  {
    id: 8,
    name: 'NOR From Scratch',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [1, 0, 0, 0],
    availableGates: ['OR', 'NOT', 'AND']
  },
  {
    id: 9,
    name: 'XNOR Equivalence',
    inputs: ['A', 'B'],
    clockCycles: 4,
    inputSequences: { 'A': [0, 0, 1, 1], 'B': [0, 1, 0, 1] },
    targetSequence: [1, 0, 0, 1],
    availableGates: ['XOR', 'NOT', 'AND']
  },
  {
    id: 10,
    name: '2-to-1 Multiplexer',
    inputs: ['A', 'B', 'SEL'],
    clockCycles: 4,
    inputSequences: { 'A': [1, 0, 1, 0], 'B': [0, 1, 0, 1], 'SEL': [0, 0, 1, 1] },
    targetSequence: [1, 0, 0, 1], // SEL=0 -> A, SEL=1 -> B
    availableGates: ['AND', 'OR', 'NOT']
  },
  {
    id: 11,
    name: 'D-Latch One-Clock Delay',
    inputs: ['A'],
    clockCycles: 4,
    inputSequences: { 'A': [1, 0, 1, 1] },
    targetSequence: [0, 1, 0, 1], // Delayed by 1 cycle
    availableGates: ['DFF', 'NOT']
  },
  {
    id: 12,
    name: 'Toggle Pulse Divider',
    inputs: ['CLK'],
    clockCycles: 4,
    inputSequences: { 'CLK': [1, 1, 1, 1] },
    targetSequence: [0, 1, 0, 1], // T-Flip Flop (DFF with Q inverted fed back)
    availableGates: ['DFF', 'NOT']
  }
];

class CircuitBreadboard {
  constructor(canvasWidth = 620, canvasHeight = 420) {
    this.width = canvasWidth;
    this.height = canvasHeight;
    this.currentLevelIndex = 0;
    this.gates = []; // Placed gates { id, type, x, y, rotation, state, nextState }
    this.wires = []; // { fromGateId, fromPin, toGateId, toPin }
    this.nextGateId = 1;
    this.selectedGate = null;
    this.activeWiringPin = null;

    // Simulation outputs
    this.simulatedSequence = [];
    this.isMatch = false;
  }

  getLevel() {
    return SIGNAL_FORGE_LEVELS[this.currentLevelIndex];
  }

  resetCircuit() {
    this.gates = [];
    this.wires = [];
    this.selectedGate = null;
    this.activeWiringPin = null;
    this.simulatedSequence = [];
    this.isMatch = false;
  }

  addGate(type, x, y) {
    const gate = {
      id: this.nextGateId++,
      type,
      x: Math.round(x / 30) * 30,
      y: Math.round(y / 30) * 30,
      rotation: 0,
      state: 0,
      nextState: 0
    };
    this.gates.push(gate);
    return gate;
  }

  removeGate(gateId) {
    this.gates = this.gates.filter(g => g.id !== gateId);
    this.wires = this.wires.filter(w => w.fromGateId !== gateId && w.toGateId !== gateId);
    if (this.selectedGate && this.selectedGate.id === gateId) {
      this.selectedGate = null;
    }
  }

  addWire(fromGateId, fromPin, toGateId, toPin) {
    // Avoid duplicate wires to same destination pin
    this.wires = this.wires.filter(w => !(w.toGateId === toGateId && w.toPin === toPin));
    this.wires.push({ fromGateId, fromPin, toGateId, toPin });
  }

  rotateSelectedGate() {
    if (this.selectedGate) {
      this.selectedGate.rotation = (this.selectedGate.rotation + 90) % 360;
    }
  }

  /**
   * Run full multi-cycle simulation on breadboard circuit
   */
  simulate() {
    const level = this.getLevel();
    const cycles = level.clockCycles;
    this.simulatedSequence = [];

    // Reset all gate sequential states (D-FF)
    this.gates.forEach(g => {
      g.state = 0;
      g.nextState = 0;
    });

    for (let c = 0; c < cycles; c++) {
      // Step evaluation for current cycle
      // Inputs for cycle c:
      const cycleInputs = {};
      level.inputs.forEach(inpKey => {
        cycleInputs[inpKey] = level.inputSequences[inpKey][c];
      });

      // Iterative combinational propagation (up to 8 passes to settle)
      const gateOutputs = {};
      for (let pass = 0; pass < 8; pass++) {
        for (const gate of this.gates) {
          // Resolve input pins
          let in1 = 0;
          let in2 = 0;

          // Check wire feeds for in1
          const w1 = this.wires.find(w => w.toGateId === gate.id && w.toPin === 'in1');
          if (w1) {
            if (typeof w1.fromGateId === 'string' && w1.fromGateId.startsWith('IN_')) {
              const inName = w1.fromGateId.replace('IN_', '');
              in1 = cycleInputs[inName] || 0;
            } else if (gateOutputs[w1.fromGateId] !== undefined) {
              in1 = gateOutputs[w1.fromGateId];
            }
          }

          // Check wire feeds for in2
          const w2 = this.wires.find(w => w.toGateId === gate.id && w.toPin === 'in2');
          if (w2) {
            if (typeof w2.fromGateId === 'string' && w2.fromGateId.startsWith('IN_')) {
              const inName = w2.fromGateId.replace('IN_', '');
              in2 = cycleInputs[inName] || 0;
            } else if (gateOutputs[w2.fromGateId] !== undefined) {
              in2 = gateOutputs[w2.fromGateId];
            }
          }

          const res = LogicSimulator.evaluateGate(gate.type, in1, in2, gate.state);
          gateOutputs[gate.id] = res.out;
          gate.nextState = res.nextState;
        }
      }

      // Check what feeds the master circuit output terminal 'OUT_MAIN'
      const outWire = this.wires.find(w => w.toGateId === 'OUT_MAIN');
      let cycleOut = 0;
      if (outWire) {
        if (typeof outWire.fromGateId === 'string' && outWire.fromGateId.startsWith('IN_')) {
          cycleOut = cycleInputs[outWire.fromGateId.replace('IN_', '')] || 0;
        } else if (gateOutputs[outWire.fromGateId] !== undefined) {
          cycleOut = gateOutputs[outWire.fromGateId];
        }
      }

      this.simulatedSequence.push(cycleOut);

      // Rising clock edge latch for sequential elements
      for (const gate of this.gates) {
        gate.state = gate.nextState;
      }
    }

    // Compare with target
    this.isMatch = level.targetSequence.every((val, idx) => val === this.simulatedSequence[idx]);
    return this.isMatch;
  }
}

// Browser GUI & Canvas Rendering
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const circuitCanvas = document.getElementById('circuit-canvas');
    const waveformCanvas = document.getElementById('waveform-canvas');
    if (!circuitCanvas || !waveformCanvas) return;

    const cCtx = circuitCanvas.getContext('2d');
    const wCtx = waveformCanvas.getContext('2d');

    const breadboard = new CircuitBreadboard(circuitCanvas.width, circuitCanvas.height);

    const levelBadge = document.getElementById('level-badge');
    const levelName = document.getElementById('level-name');
    const btnSimulate = document.getElementById('btn-simulate');
    const btnClockStep = document.getElementById('btn-clock-step');
    const btnReset = document.getElementById('btn-reset');
    const btnHelp = document.getElementById('btn-help');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const helpModal = document.getElementById('help-modal');
    const matchVerdict = document.getElementById('match-verdict');
    const btnNextLevel = document.getElementById('btn-next-level');

    const tableHeadRow = document.getElementById('table-head-row');
    const tableBody = document.getElementById('table-body');

    // UI Updates
    function updateLevelDisplay() {
      const level = breadboard.getLevel();
      if (levelBadge) levelBadge.textContent = `LEVEL ${level.id} / ${SIGNAL_FORGE_LEVELS.length}`;
      if (levelName) levelName.textContent = level.name;

      // Update truth table header
      if (tableHeadRow) {
        tableHeadRow.innerHTML = '';
        level.inputs.forEach(inp => {
          const th = document.createElement('th');
          th.textContent = inp;
          tableHeadRow.appendChild(th);
        });
        const thTarget = document.createElement('th');
        thTarget.textContent = 'Target';
        const thActual = document.createElement('th');
        thActual.textContent = 'Actual';
        const thStatus = document.createElement('th');
        thStatus.textContent = 'Status';
        tableHeadRow.appendChild(thTarget);
        tableHeadRow.appendChild(thActual);
        tableHeadRow.appendChild(thStatus);
      }

      updateTruthTable();
      renderWaveform();
      renderCircuit();
    }

    function updateTruthTable() {
      const level = breadboard.getLevel();
      if (!tableBody) return;
      tableBody.innerHTML = '';

      for (let c = 0; c < level.clockCycles; c++) {
        const tr = document.createElement('tr');
        level.inputs.forEach(inp => {
          const td = document.createElement('td');
          td.textContent = level.inputSequences[inp][c];
          tr.appendChild(td);
        });

        const targetVal = level.targetSequence[c];
        const actualVal = breadboard.simulatedSequence[c] !== undefined ? breadboard.simulatedSequence[c] : '-';
        const isMatched = actualVal === targetVal;

        const tdTarget = document.createElement('td');
        tdTarget.textContent = targetVal;
        tr.appendChild(tdTarget);

        const tdActual = document.createElement('td');
        tdActual.textContent = actualVal;
        tr.appendChild(tdActual);

        const tdStatus = document.createElement('td');
        tdStatus.className = `status-cell ${actualVal === '-' ? '' : (isMatched ? 'pass' : 'fail')}`;
        tdStatus.textContent = actualVal === '-' ? '...' : (isMatched ? 'PASS' : 'FAIL');
        tr.appendChild(tdStatus);

        tableBody.appendChild(tr);
      }

      if (matchVerdict) {
        if (breadboard.isMatch) {
          matchVerdict.className = 'match-verdict success';
          matchVerdict.textContent = 'CIRCUIT VERIFIED - ALL CYCLES MATCH';
          if (btnNextLevel) btnNextLevel.style.display = 'block';
        } else {
          matchVerdict.className = 'match-verdict pending';
          matchVerdict.textContent = 'WAVEFORM MISMATCH';
          if (btnNextLevel) btnNextLevel.style.display = 'none';
        }
      }
    }

    // Modal controls
    btnHelp?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'flex';
    });
    btnCloseModal?.addEventListener('click', () => {
      if (helpModal) helpModal.style.display = 'none';
    });

    // Next level
    btnNextLevel?.addEventListener('click', () => {
      if (breadboard.currentLevelIndex < SIGNAL_FORGE_LEVELS.length - 1) {
        breadboard.currentLevelIndex++;
        breadboard.resetCircuit();
        updateLevelDisplay();
      }
    });

    btnReset?.addEventListener('click', () => {
      breadboard.resetCircuit();
      updateLevelDisplay();
    });

    btnSimulate?.addEventListener('click', () => {
      breadboard.simulate();
      updateTruthTable();
      renderWaveform();
      renderCircuit();
    });

    btnClockStep?.addEventListener('click', () => {
      breadboard.simulate();
      updateTruthTable();
      renderWaveform();
      renderCircuit();
    });

    // Keyboard rotation & deletion
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'r') {
        breadboard.rotateSelectedGate();
        renderCircuit();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (breadboard.selectedGate) {
          breadboard.removeGate(breadboard.selectedGate.id);
          renderCircuit();
        }
      }
    });

    // Drag gate from palette
    const gateCards = document.querySelectorAll('.gate-card');
    gateCards.forEach(card => {
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', card.dataset.type);
      });
    });

    circuitCanvas.addEventListener('dragover', (e) => e.preventDefault());
    circuitCanvas.addEventListener('drop', (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('text/plain');
      if (!type) return;
      const rect = circuitCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      breadboard.addGate(type, x, y);
      renderCircuit();
    });

    // Wire clicks & gate selection
    circuitCanvas.addEventListener('click', (e) => {
      const rect = circuitCanvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // 1. Check if clicked on input terminals (left side)
      const level = breadboard.getLevel();
      const termSpacing = circuitCanvas.height / (level.inputs.length + 1);
      for (let i = 0; i < level.inputs.length; i++) {
        const tx = 30;
        const ty = termSpacing * (i + 1);
        if (Math.hypot(x - tx, y - ty) < 14) {
          breadboard.activeWiringPin = { gateId: `IN_${level.inputs[i]}`, pin: 'out' };
          renderCircuit();
          return;
        }
      }

      // 2. Check if clicked on output terminal (right side)
      const outX = circuitCanvas.width - 30;
      const outY = circuitCanvas.height / 2;
      if (Math.hypot(x - outX, y - outY) < 14) {
        if (breadboard.activeWiringPin && breadboard.activeWiringPin.pin === 'out') {
          breadboard.addWire(breadboard.activeWiringPin.gateId, 'out', 'OUT_MAIN', 'in');
          breadboard.activeWiringPin = null;
          renderCircuit();
          return;
        }
      }

      // 3. Check gate pins & bodies
      for (const gate of breadboard.gates) {
        // Output pin (right side)
        const pinOutX = gate.x + 36;
        const pinOutY = gate.y;
        if (Math.hypot(x - pinOutX, y - pinOutY) < 10) {
          breadboard.activeWiringPin = { gateId: gate.id, pin: 'out' };
          renderCircuit();
          return;
        }

        // Input pin 1
        const pinIn1X = gate.x - 36;
        const pinIn1Y = gate.y - (gate.type === 'NOT' ? 0 : 10);
        if (Math.hypot(x - pinIn1X, y - pinIn1Y) < 10) {
          if (breadboard.activeWiringPin && breadboard.activeWiringPin.pin === 'out') {
            breadboard.addWire(breadboard.activeWiringPin.gateId, 'out', gate.id, 'in1');
            breadboard.activeWiringPin = null;
            renderCircuit();
            return;
          }
        }

        // Input pin 2
        if (gate.type !== 'NOT') {
          const pinIn2X = gate.x - 36;
          const pinIn2Y = gate.y + 10;
          if (Math.hypot(x - pinIn2X, y - pinIn2Y) < 10) {
            if (breadboard.activeWiringPin && breadboard.activeWiringPin.pin === 'out') {
              breadboard.addWire(breadboard.activeWiringPin.gateId, 'out', gate.id, 'in2');
              breadboard.activeWiringPin = null;
              renderCircuit();
              return;
            }
          }
        }

        // Gate body click (select for move/rotation)
        if (Math.abs(x - gate.x) < 32 && Math.abs(y - gate.y) < 22) {
          breadboard.selectedGate = gate;
          breadboard.activeWiringPin = null;
          renderCircuit();
          return;
        }
      }

      // Empty click clears selection & wiring
      breadboard.selectedGate = null;
      breadboard.activeWiringPin = null;
      renderCircuit();
    });

    function renderCircuit() {
      const w = circuitCanvas.width;
      const h = circuitCanvas.height;
      cCtx.clearRect(0, 0, w, h);

      // Breadboard pin dot grid
      cCtx.fillStyle = '#1b222d';
      for (let x = 20; x < w; x += 20) {
        for (let y = 20; y < h; y += 20) {
          cCtx.fillRect(x - 1, y - 1, 2, 2);
        }
      }

      // Circuit Terminals (Inputs on left, Output on right)
      const level = breadboard.getLevel();
      const termSpacing = h / (level.inputs.length + 1);
      cCtx.font = '11px monospace';
      cCtx.textAlign = 'center';

      level.inputs.forEach((inp, i) => {
        const tx = 30;
        const ty = termSpacing * (i + 1);
        cCtx.fillStyle = '#38bdf8';
        cCtx.beginPath();
        cCtx.arc(tx, ty, 8, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = '#fff';
        cCtx.fillText(inp, tx - 16, ty + 4);
      });

      const outX = w - 30;
      const outY = h / 2;
      cCtx.fillStyle = '#00e676';
      cCtx.beginPath();
      cCtx.arc(outX, outY, 8, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.fillStyle = '#fff';
      cCtx.fillText('OUT', outX + 18, outY + 4);

      // Draw Wires
      cCtx.lineWidth = 2.5;
      for (const wire of breadboard.wires) {
        let fx = 0, fy = 0, tx = 0, ty = 0;

        // Source pin coords
        if (typeof wire.fromGateId === 'string' && wire.fromGateId.startsWith('IN_')) {
          const inpName = wire.fromGateId.replace('IN_', '');
          const idx = level.inputs.indexOf(inpName);
          fx = 30;
          fy = termSpacing * (idx + 1);
        } else {
          const gFrom = breadboard.gates.find(g => g.id === wire.fromGateId);
          if (gFrom) {
            fx = gFrom.x + 36;
            fy = gFrom.y;
          }
        }

        // Dest pin coords
        if (wire.toGateId === 'OUT_MAIN') {
          tx = outX;
          ty = outY;
        } else {
          const gTo = breadboard.gates.find(g => g.id === wire.toGateId);
          if (gTo) {
            tx = gTo.x - 36;
            ty = gTo.y + (wire.toPin === 'in1' ? (gTo.type === 'NOT' ? 0 : -10) : 10);
          }
        }

        cCtx.strokeStyle = '#38bdf8';
        cCtx.beginPath();
        cCtx.moveTo(fx, fy);
        // Orthogonal bezier routing
        const midX = (fx + tx) / 2;
        cCtx.bezierCurveTo(midX, fy, midX, ty, tx, ty);
        cCtx.stroke();
      }

      // Draw Gates
      for (const gate of breadboard.gates) {
        cCtx.save();
        cCtx.translate(gate.x, gate.y);

        // Gate Card Body
        const isSelected = breadboard.selectedGate && breadboard.selectedGate.id === gate.id;
        cCtx.fillStyle = isSelected ? '#1c2128' : '#161b22';
        cCtx.strokeStyle = isSelected ? '#38bdf8' : '#30363d';
        cCtx.lineWidth = 2;

        cCtx.beginPath();
        cCtx.roundRect(-32, -22, 64, 44, 4);
        cCtx.fill();
        cCtx.stroke();

        // Gate Label
        cCtx.fillStyle = '#ffffff';
        cCtx.font = 'bold 12px monospace';
        cCtx.textAlign = 'center';
        cCtx.fillText(gate.type, 0, 4);

        // Input Pin circles
        cCtx.fillStyle = '#8b949e';
        if (gate.type === 'NOT') {
          cCtx.beginPath();
          cCtx.arc(-36, 0, 4, 0, Math.PI * 2);
          cCtx.fill();
        } else {
          cCtx.beginPath();
          cCtx.arc(-36, -10, 4, 0, Math.PI * 2);
          cCtx.arc(-36, 10, 4, 0, Math.PI * 2);
          cCtx.fill();
        }

        // Output Pin circle
        cCtx.fillStyle = '#00e676';
        cCtx.beginPath();
        cCtx.arc(36, 0, 4, 0, Math.PI * 2);
        cCtx.fill();

        cCtx.restore();
      }

      // Draw Active wiring line
      if (breadboard.activeWiringPin) {
        cCtx.strokeStyle = '#ffea00';
        cCtx.lineWidth = 2;
        cCtx.setLineDash([4, 4]);
        cCtx.beginPath();
        cCtx.arc(w / 2, h / 2, 8, 0, Math.PI * 2); // indicator
        cCtx.stroke();
        cCtx.setLineDash([]);
      }
    }

    function renderWaveform() {
      const w = waveformCanvas.width;
      const h = waveformCanvas.height;
      wCtx.clearRect(0, 0, w, h);

      const level = breadboard.getLevel();
      const cycles = level.clockCycles;
      const stepW = (w - 60) / cycles;

      // Draw Target Waveform (Cyan)
      wCtx.font = '10px monospace';
      wCtx.fillStyle = '#8b949e';
      wCtx.fillText('TARGET', 8, 40);

      wCtx.strokeStyle = '#38bdf8';
      wCtx.lineWidth = 2;
      wCtx.beginPath();
      for (let c = 0; c < cycles; c++) {
        const val = level.targetSequence[c];
        const x1 = 60 + c * stepW;
        const x2 = x1 + stepW;
        const y = val ? 25 : 55;
        if (c === 0) wCtx.moveTo(x1, y);
        else wCtx.lineTo(x1, y);
        wCtx.lineTo(x2, y);
      }
      wCtx.stroke();

      // Draw Actual Waveform (Green or Red)
      wCtx.fillStyle = '#8b949e';
      wCtx.fillText('ACTUAL', 8, 120);

      const actualColors = breadboard.isMatch ? '#00e676' : '#f85149';
      wCtx.strokeStyle = actualColors;
      wCtx.lineWidth = 2;
      wCtx.beginPath();
      for (let c = 0; c < cycles; c++) {
        const val = breadboard.simulatedSequence[c] || 0;
        const x1 = 60 + c * stepW;
        const x2 = x1 + stepW;
        const y = val ? 105 : 135;
        if (c === 0) wCtx.moveTo(x1, y);
        else wCtx.lineTo(x1, y);
        wCtx.lineTo(x2, y);
      }
      wCtx.stroke();

      // Cycle separators
      wCtx.strokeStyle = '#21262d';
      wCtx.lineWidth = 1;
      for (let c = 0; c <= cycles; c++) {
        const x = 60 + c * stepW;
        wCtx.beginPath();
        wCtx.moveTo(x, 10);
        wCtx.lineTo(x, 160);
        wCtx.stroke();
      }
    }

    updateLevelDisplay();
  });
}

// Export for Node testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LogicSimulator, CircuitBreadboard, SIGNAL_FORGE_LEVELS };
}
