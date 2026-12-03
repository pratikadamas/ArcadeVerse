/**
 * assets/js/lmc-assembly-vm.js
 * Little Man Computer (LMC) Two-Pass Assembler & Virtual Machine Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LmcVM = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // LMC Instruction Opcodes (1xx to 9xx)
  const OPCODES = {
    'ADD': 1, // 1xx: Add contents of mailbox xx to ACC
    'SUB': 2, // 2xx: Subtract contents of mailbox xx from ACC
    'STA': 3, // 3xx: Store ACC in mailbox xx
    'LDA': 5, // 5xx: Load mailbox xx into ACC
    'BRA': 6, // 6xx: Branch unconditionally to xx
    'BRZ': 7, // 7xx: Branch to xx if ACC === 0
    'BRP': 8, // 8xx: Branch to xx if ACC >= 0 (and flag not negative)
    'INP': 901, // 901: Input into ACC
    'OUT': 902, // 902: Output from ACC
    'HLT': 0,   // 000: Halt execution
    'COB': 0    // 000: Alternative Coffee Break / Halt
  };

  // Sample LMC programs
  const SAMPLE_PROGRAMS = {
    'fibonacci': `// Fibonacci generator
       LDA ZERO
       STA FIRST
       LDA ONE
       STA SECOND
LOOP   LDA FIRST
       OUT
       ADD SECOND
       STA NEXT
       LDA SECOND
       STA FIRST
       LDA NEXT
       STA SECOND
       SUB LIMIT
       BRP STOP
       BRA LOOP
STOP   HLT
ZERO   DAT 0
ONE    DAT 1
LIMIT  DAT 55
FIRST  DAT 0
SECOND DAT 0
NEXT   DAT 0`,

    'max_two': `// Read two numbers and output the maximum
       INP
       STA NUM1
       INP
       STA NUM2
       SUB NUM1
       BRP NUM2MAX
       LDA NUM1
       OUT
       HLT
NUM2MAX LDA NUM2
       OUT
       HLT
NUM1   DAT 0
NUM2   DAT 0`,

    'countdown': `// Countdown from input to 0
       INP
LOOP   OUT
       SUB ONE
       BRP LOOP
       HLT
ONE    DAT 1`
  };

  // Two-pass assembler
  function assemble(sourceCode) {
    const lines = sourceCode.split('\n');
    const symbolTable = {};
    const parsedLines = [];
    let mailbox = 0;

    // Pass 1: Collect labels and symbols
    for (let i = 0; i < lines.length; i++) {
      let rawLine = lines[i];
      // Strip comments (// or ;)
      const commentIdx = rawLine.search(/(\/\/|;)/);
      if (commentIdx !== -1) rawLine = rawLine.substring(0, commentIdx);
      rawLine = rawLine.trim();

      if (!rawLine) continue;

      const tokens = rawLine.split(/\s+/);
      let label = null;
      let mnemonic = null;
      let operand = null;

      const firstUpper = tokens[0].toUpperCase();
      if (OPCODES[firstUpper] !== undefined || firstUpper === 'DAT') {
        mnemonic = firstUpper;
        operand = tokens[1] || null;
      } else {
        label = tokens[0];
        symbolTable[label] = mailbox;
        if (tokens.length > 1) {
          mnemonic = tokens[1].toUpperCase();
          operand = tokens[2] || null;
        }
      }

      parsedLines.push({
        lineNum: i + 1,
        mailbox,
        label,
        mnemonic,
        operand
      });

      mailbox++;
      if (mailbox > 100) throw new Error(`Memory capacity exceeded (max 100 mailboxes) at line ${i + 1}`);
    }

    // Pass 2: Generate machine code
    const memory = new Int16Array(100);

    for (const item of parsedLines) {
      if (!item.mnemonic) {
        memory[item.mailbox] = 0;
        continue;
      }

      const m = item.mnemonic;
      if (m === 'DAT') {
        let val = 0;
        if (item.operand !== null) {
          if (!isNaN(parseInt(item.operand, 10))) {
            val = parseInt(item.operand, 10);
          } else if (symbolTable[item.operand] !== undefined) {
            val = symbolTable[item.operand];
          } else {
            throw new Error(`Line ${item.lineNum}: Undefined symbol '${item.operand}'`);
          }
        }
        memory[item.mailbox] = val % 1000;
      } else if (m === 'INP') {
        memory[item.mailbox] = 901;
      } else if (m === 'OUT') {
        memory[item.mailbox] = 902;
      } else if (m === 'HLT' || m === 'COB') {
        memory[item.mailbox] = 0;
      } else if (OPCODES[m] !== undefined) {
        let addr = 0;
        if (item.operand !== null) {
          if (symbolTable[item.operand] !== undefined) {
            addr = symbolTable[item.operand];
          } else if (!isNaN(parseInt(item.operand, 10))) {
            addr = parseInt(item.operand, 10);
          } else {
            throw new Error(`Line ${item.lineNum}: Undefined label '${item.operand}'`);
          }
        }
        if (addr < 0 || addr > 99) {
          throw new Error(`Line ${item.lineNum}: Address '${addr}' out of 00-99 bounds`);
        }
        memory[item.mailbox] = OPCODES[m] * 100 + addr;
      } else {
        throw new Error(`Line ${item.lineNum}: Unknown instruction mnemonic '${m}'`);
      }
    }

    return {
      memory,
      symbolTable
    };
  }

  class LittleManComputer {
    constructor() {
      this.memory = new Int16Array(100);
      this.acc = 0;
      this.pc = 0;
      this.negativeFlag = false;
      this.halted = false;
      this.inputs = [];
      this.outputs = [];
      this.cycles = 0;
      this.maxCycles = 50000;
    }

    reset() {
      this.memory.fill(0);
      this.acc = 0;
      this.pc = 0;
      this.negativeFlag = false;
      this.halted = false;
      this.inputs = [];
      this.outputs = [];
      this.cycles = 0;
    }

    load(memoryArray, inputs = []) {
      this.reset();
      for (let i = 0; i < Math.min(100, memoryArray.length); i++) {
        this.memory[i] = memoryArray[i];
      }
      this.inputs = [...inputs];
    }

    step() {
      if (this.halted || this.pc < 0 || this.pc >= 100) {
        this.halted = true;
        return false;
      }

      this.cycles++;
      if (this.cycles > this.maxCycles) {
        this.halted = true;
        throw new Error('Watchdog cycle limit reached: potential infinite loop');
      }

      const instruction = this.memory[this.pc];
      this.pc = (this.pc + 1) % 100;

      const opcode = Math.floor(instruction / 100);
      const operand = instruction % 100;

      switch (opcode) {
        case 0: // HLT
          this.halted = true;
          return false;
        case 1: // ADD
          this.acc += this.memory[operand];
          if (this.acc > 999) {
            this.acc %= 1000;
          }
          this.negativeFlag = false;
          break;
        case 2: // SUB
          this.acc -= this.memory[operand];
          if (this.acc < 0) {
            this.negativeFlag = true;
            this.acc = (this.acc + 1000) % 1000;
          } else {
            this.negativeFlag = false;
          }
          break;
        case 3: // STA
          this.memory[operand] = this.acc;
          break;
        case 5: // LDA
          this.acc = this.memory[operand];
          this.negativeFlag = false;
          break;
        case 6: // BRA
          this.pc = operand;
          break;
        case 7: // BRZ
          if (this.acc === 0 && !this.negativeFlag) {
            this.pc = operand;
          }
          break;
        case 8: // BRP
          if (!this.negativeFlag) {
            this.pc = operand;
          }
          break;
        case 9:
          if (instruction === 901) {
            // INP
            if (this.inputs.length > 0) {
              this.acc = this.inputs.shift() % 1000;
            } else {
              this.acc = 0;
            }
            this.negativeFlag = false;
          } else if (instruction === 902) {
            // OUT
            this.outputs.push(this.acc);
          }
          break;
      }

      return true;
    }

    run() {
      while (!this.halted) {
        this.step();
      }
      return this.outputs;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="lmc-workbench">
        <div class="lmc-header">
          <div class="lmc-title">Little Man Computer Assembly IDE & Step Debugger</div>
        </div>
        <div class="lmc-grid">
          <div class="lmc-editor-card">
            <div class="lmc-panel-title">Assembly Source Code</div>
            <textarea id="lmc-code" class="lmc-textarea">${SAMPLE_PROGRAMS['fibonacci']}</textarea>
            <div class="lmc-button-bar">
              <button class="lmc-btn lmc-btn-primary" id="lmc-btn-assemble">Assemble Code</button>
              <button class="lmc-btn" id="lmc-btn-step">Step</button>
              <button class="lmc-btn" id="lmc-btn-run">Run to End</button>
              <button class="lmc-btn" id="lmc-btn-reset">Reset</button>
            </div>
            <div style="margin-top:0.5rem;">
              <label style="font-size:0.75rem; color:var(--lmc-accent);">Load Preset Program:</label>
              <select id="lmc-preset-select" class="lmc-btn" style="width:100%; margin-top:0.25rem;">
                <option value="fibonacci">Fibonacci Sequence</option>
                <option value="max_two">Max of Two Numbers</option>
                <option value="countdown">Countdown Timer</option>
              </select>
            </div>
          </div>
          <div class="lmc-hardware-card">
            <div class="lmc-panel-title">CPU Registers & Mailbox Matrix (10x10)</div>
            <div class="lmc-registers-row">
              <div class="lmc-reg-pill active">PC: <span id="lmc-val-pc">00</span></div>
              <div class="lmc-reg-pill">ACC: <span id="lmc-val-acc">000</span></div>
              <div class="lmc-reg-pill">Flag: <span id="lmc-val-flag">Pos</span></div>
              <div class="lmc-reg-pill">Cycles: <span id="lmc-val-cycles">0</span></div>
            </div>
            <div class="lmc-mailbox-matrix" id="lmc-matrix"></div>
            <div class="lmc-io-section">
              <div>
                <label style="font-size:0.75rem; color:var(--lmc-accent);">Input Stream (comma separated):</label>
                <input type="text" id="lmc-input-stream" value="10, 20" style="width:100%; background:var(--lmc-bg); border:1px solid var(--lmc-border); color:#fff; padding:0.3rem; border-radius:4px; font-family:monospace; margin-top:0.25rem;">
              </div>
              <div>
                <label style="font-size:0.75rem; color:var(--lmc-accent);">Output Log:</label>
                <div class="lmc-io-box" id="lmc-output-log">-</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const codeArea = container.querySelector('#lmc-code');
    const assembleBtn = container.querySelector('#lmc-btn-assemble');
    const stepBtn = container.querySelector('#lmc-btn-step');
    const runBtn = container.querySelector('#lmc-btn-run');
    const resetBtn = container.querySelector('#lmc-btn-reset');
    const presetSel = container.querySelector('#lmc-preset-select');
    const matrixEl = container.querySelector('#lmc-matrix');
    const pcEl = container.querySelector('#lmc-val-pc');
    const accEl = container.querySelector('#lmc-val-acc');
    const flagEl = container.querySelector('#lmc-val-flag');
    const cyclesEl = container.querySelector('#lmc-val-cycles');
    const inputEl = container.querySelector('#lmc-input-stream');
    const outputEl = container.querySelector('#lmc-output-log');

    const lmc = new LittleManComputer();

    function renderMatrix() {
      let html = '';
      for (let i = 0; i < 100; i++) {
        const isPc = lmc.pc === i && !lmc.halted;
        const valStr = lmc.memory[i].toString().padStart(3, '0');
        const addrStr = i.toString().padStart(2, '0');
        html += `<div class="lmc-cell ${isPc ? 'pc-active' : ''}">
          <span class="cell-addr">${addrStr}</span>
          <span>${valStr}</span>
        </div>`;
      }
      matrixEl.innerHTML = html;

      pcEl.textContent = lmc.pc.toString().padStart(2, '0');
      accEl.textContent = lmc.acc.toString().padStart(3, '0');
      flagEl.textContent = lmc.negativeFlag ? 'Neg' : 'Pos';
      cyclesEl.textContent = lmc.cycles;
      outputEl.textContent = lmc.outputs.length > 0 ? lmc.outputs.join(', ') : 'None';
    }

    function doAssemble() {
      try {
        const res = assemble(codeArea.value);
        const inputVals = inputEl.value.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
        lmc.load(res.memory, inputVals);
        renderMatrix();
      } catch (e) {
        outputEl.textContent = `Assemble Error: ${e.message}`;
      }
    }

    assembleBtn.addEventListener('click', doAssemble);
    stepBtn.addEventListener('click', () => {
      lmc.step();
      renderMatrix();
    });
    runBtn.addEventListener('click', () => {
      try {
        lmc.run();
        renderMatrix();
      } catch (e) {
        outputEl.textContent = `Runtime Error: ${e.message}`;
      }
    });
    resetBtn.addEventListener('click', doAssemble);

    presetSel.addEventListener('change', (e) => {
      codeArea.value = SAMPLE_PROGRAMS[e.target.value] || '';
      doAssemble();
    });

    doAssemble();

    return {
      lmc,
      assemble
    };
  }

  return {
    OPCODES,
    SAMPLE_PROGRAMS,
    assemble,
    LittleManComputer,
    initWorkbench
  };
});
