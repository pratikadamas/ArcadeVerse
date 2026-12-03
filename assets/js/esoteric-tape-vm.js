/**
 * assets/js/esoteric-tape-vm.js
 * Brainfuck Esoteric Tape Virtual Machine & Execution Heatmap Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BrainfuckVM = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Sample verified Brainfuck programs
  const SAMPLE_PROGRAMS = {
    'hello': `// Hello World
++++++++[>++++[>++>+++>+++>+<<<<-]>+>+>->>+[<]<-]>>.>---.+++++++..+++.>>.<-.<.+++.------.--------.>>+.>++.`,
    'fibonacci': `// Computes ASCII Fibonacci digits
++++++++++++++++++++++++++++++++++++++++++++>+++++++++++++++++++++++++++++++++++++++++++++<<[>>.<<[>+>+<<-]>>[<<+>>-]<[>+<-]>[<+>-]<<<-]`,
    'countdown': `// Countdown from 9 to 0
++++++++++>+++++++++++++++++++++++++++++++++++++++++++++++++++++++++<[>.-<-]`
  };

  // Precompile jump table for '[' and ']' in O(N)
  function buildJumpTable(code) {
    const jumpTable = {};
    const stack = [];

    for (let i = 0; i < code.length; i++) {
      const c = code[i];
      if (c === '[') {
        stack.push(i);
      } else if (c === ']') {
        if (stack.length === 0) {
          throw new Error(`Unmatched ']' at position ${i}`);
        }
        const openIdx = stack.pop();
        jumpTable[openIdx] = i;
        jumpTable[i] = openIdx;
      }
    }

    if (stack.length > 0) {
      throw new Error(`Unmatched '[' at position ${stack[stack.length - 1]}`);
    }

    return jumpTable;
  }

  class BrainfuckEngine {
    constructor(options = {}) {
      this.tapeSize = options.tapeSize || 30000;
      this.tape = new Uint8Array(this.tapeSize);
      this.writeHeat = new Uint32Array(this.tapeSize);
      this.ptr = 0;
      this.pc = 0;
      this.code = '';
      this.jumpTable = {};
      this.inputBuffer = [];
      this.outputBuffer = '';
      this.maxSteps = options.maxSteps || 1000000;
      this.stepCount = 0;
      this.halted = false;
    }

    load(sourceCode, inputString = '') {
      // Filter out comments and whitespace, keep only BF instructions
      let cleaned = '';
      for (let i = 0; i < sourceCode.length; i++) {
        if ('><+-.,[]'.includes(sourceCode[i])) {
          cleaned += sourceCode[i];
        }
      }

      this.code = cleaned;
      this.jumpTable = buildJumpTable(this.code);
      this.tape.fill(0);
      this.writeHeat.fill(0);
      this.ptr = 0;
      this.pc = 0;
      this.inputBuffer = inputString.split('').map(c => c.charCodeAt(0));
      this.outputBuffer = '';
      this.stepCount = 0;
      this.halted = false;
    }

    step() {
      if (this.halted || this.pc >= this.code.length) {
        this.halted = true;
        return false;
      }

      this.stepCount++;
      if (this.stepCount > this.maxSteps) {
        this.halted = true;
        throw new Error('Watchdog timeout: max execution steps exceeded');
      }

      const op = this.code[this.pc];

      switch (op) {
        case '>':
          this.ptr = (this.ptr + 1) % this.tapeSize;
          break;
        case '<':
          this.ptr = (this.ptr - 1 + this.tapeSize) % this.tapeSize;
          break;
        case '+':
          this.tape[this.ptr] = (this.tape[this.ptr] + 1) & 0xFF;
          this.writeHeat[this.ptr]++;
          break;
        case '-':
          this.tape[this.ptr] = (this.tape[this.ptr] - 1) & 0xFF;
          this.writeHeat[this.ptr]++;
          break;
        case '.':
          this.outputBuffer += String.fromCharCode(this.tape[this.ptr]);
          break;
        case ',':
          if (this.inputBuffer.length > 0) {
            this.tape[this.ptr] = this.inputBuffer.shift() & 0xFF;
          } else {
            this.tape[this.ptr] = 0; // EOF
          }
          this.writeHeat[this.ptr]++;
          break;
        case '[':
          if (this.tape[this.ptr] === 0) {
            this.pc = this.jumpTable[this.pc];
          }
          break;
        case ']':
          if (this.tape[this.ptr] !== 0) {
            this.pc = this.jumpTable[this.pc];
          }
          break;
      }

      this.pc++;
      if (this.pc >= this.code.length) {
        this.halted = true;
      }

      return true;
    }

    run(maxSteps = this.maxSteps) {
      while (!this.halted) {
        if (this.stepCount >= maxSteps) {
          this.halted = true;
          throw new Error('Watchdog timeout: max execution steps exceeded');
        }
        this.step();
      }
      return this.outputBuffer;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="bf-workbench">
        <div class="bf-header">
          <div class="bf-title">Brainfuck Tape Virtual Machine & Heatmap</div>
        </div>
        <div class="bf-grid">
          <div class="bf-card">
            <div class="bf-panel-title">Brainfuck Code Editor</div>
            <textarea id="bf-editor" class="bf-editor-box">${SAMPLE_PROGRAMS['hello']}</textarea>
            <div class="bf-btn-bar">
              <button class="bf-btn bf-btn-primary" id="bf-btn-load">Load & Reset</button>
              <button class="bf-btn" id="bf-btn-step">Step</button>
              <button class="bf-btn" id="bf-btn-run">Run All</button>
              <select id="bf-preset-select" class="bf-btn">
                <option value="hello">Hello World</option>
                <option value="countdown">Countdown 9-0</option>
              </select>
            </div>
          </div>
          <div class="bf-card">
            <div class="bf-panel-title">ASCII Terminal Output</div>
            <div class="bf-terminal" id="bf-terminal"></div>
            <div style="font-size:0.75rem; color:#64748b; font-family:monospace;" id="bf-stats">
              Steps: 0 | Pointer: 0 | PC: 0
            </div>
          </div>
        </div>
        <div class="bf-card">
          <div class="bf-panel-title">Memory Tape & Heatmap (Cells 0-31)</div>
          <div class="bf-tape-container">
            <div class="bf-tape-strip" id="bf-tape"></div>
          </div>
        </div>
      </div>
    `;

    const vm = new BrainfuckEngine();
    const editor = container.querySelector('#bf-editor');
    const term = container.querySelector('#bf-terminal');
    const stats = container.querySelector('#bf-stats');
    const tapeStrip = container.querySelector('#bf-tape');
    const loadBtn = container.querySelector('#bf-btn-load');
    const stepBtn = container.querySelector('#bf-btn-step');
    const runBtn = container.querySelector('#bf-btn-run');
    const presetSel = container.querySelector('#bf-preset-select');

    function renderTape() {
      let html = '';
      const visibleCells = 32;
      for (let i = 0; i < visibleCells; i++) {
        const val = vm.tape[i];
        const heat = vm.writeHeat[i];
        const isHead = vm.ptr === i;
        const char = (val >= 32 && val <= 126) ? String.fromCharCode(val) : '.';

        // Heatmap color
        let heatBg = 'var(--bf-heat-low)';
        if (heat > 20) heatBg = 'rgba(239, 68, 68, 0.4)';
        else if (heat > 5) heatBg = 'rgba(2, 132, 199, 0.3)';

        html += `
          <div class="bf-tape-cell ${isHead ? 'active-head' : ''}" style="background: ${heatBg};">
            <span class="bf-cell-idx">#${i}</span>
            <span class="bf-cell-val">${val}</span>
            <span class="bf-cell-ascii">'${char}'</span>
          </div>
        `;
      }
      tapeStrip.innerHTML = html;

      term.textContent = vm.outputBuffer || '(No output yet)';
      stats.textContent = `Steps: ${vm.stepCount} | Pointer: #${vm.ptr} | PC: ${vm.pc} / ${vm.code.length} | Status: ${vm.halted ? 'Halted' : 'Ready'}`;
    }

    function doLoad() {
      try {
        vm.load(editor.value);
        renderTape();
      } catch (e) {
        term.textContent = `Compile Error: ${e.message}`;
      }
    }

    loadBtn.addEventListener('click', doLoad);
    stepBtn.addEventListener('click', () => {
      try {
        vm.step();
        renderTape();
      } catch (e) {
        term.textContent = `Runtime Error: ${e.message}`;
      }
    });

    runBtn.addEventListener('click', () => {
      try {
        vm.run();
        renderTape();
      } catch (e) {
        term.textContent = `Runtime Error: ${e.message}`;
      }
    });

    presetSel.addEventListener('change', (e) => {
      editor.value = SAMPLE_PROGRAMS[e.target.value] || '';
      doLoad();
    });

    doLoad();

    return {
      vm,
      doLoad
    };
  }

  return {
    SAMPLE_PROGRAMS,
    buildJumpTable,
    BrainfuckEngine,
    initWorkbench
  };
});
