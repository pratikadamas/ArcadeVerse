/**
 * Deterministic Brainfuck & Tape-Machine Optimizing JIT Step Debugger Engine
 * Pure Vanilla JS. Zero external dependencies. Zero emojis.
 */

// IR Instruction OpCodes
const IR_OPS = {
  ADD: 'ADD',     // add n to current cell (folds + and -)
  MOVE: 'MOVE',   // move pointer by n (folds > and <)
  ZERO: 'ZERO',   // set current cell to 0 (folds [-])
  OUT: 'OUT',     // output character (.)
  IN: 'IN',       // input character (,)
  LOOP_START: 'LOOP_START', // [
  LOOP_END: 'LOOP_END'      // ]
};

class TapeVMCompiler {
  static validate(source) {
    let balance = 0;
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '[') balance++;
      else if (source[i] === ']') {
        balance--;
        if (balance < 0) {
          return { valid: false, error: `Unmatched closing bracket ']' at position ${i}` };
        }
      }
    }
    if (balance > 0) {
      return { valid: false, error: `Unclosed opening bracket '[': ${balance} unclosed` };
    }
    return { valid: true, error: null };
  }

  // Compile Brainfuck source into unoptimized IR
  static compileUnoptimized(source) {
    const ir = [];
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === '+') ir.push({ op: IR_OPS.ADD, val: 1 });
      else if (c === '-') ir.push({ op: IR_OPS.ADD, val: -1 });
      else if (c === '>') ir.push({ op: IR_OPS.MOVE, val: 1 });
      else if (c === '<') ir.push({ op: IR_OPS.MOVE, val: -1 });
      else if (c === '.') ir.push({ op: IR_OPS.OUT });
      else if (c === ',') ir.push({ op: IR_OPS.IN });
      else if (c === '[') ir.push({ op: IR_OPS.LOOP_START });
      else if (c === ']') ir.push({ op: IR_OPS.LOOP_END });
    }
    this.linkJumpTargets(ir);
    return ir;
  }

  // Compile and optimize: instruction folding and clear-loop detection
  static compileOptimized(source) {
    const raw = [];
    // Filter down to valid BF characters
    for (let i = 0; i < source.length; i++) {
      if ('+-<>.,[]'.includes(source[i])) raw.push(source[i]);
    }

    const ir = [];
    let i = 0;
    while (i < raw.length) {
      const c = raw[i];

      // Check for clear loop: [-]
      if (c === '[' && i + 2 < raw.length && raw[i + 1] === '-' && raw[i + 2] === ']') {
        ir.push({ op: IR_OPS.ZERO });
        i += 3;
        continue;
      }

      // Fold consecutive '+' and '-'
      if (c === '+' || c === '-') {
        let delta = 0;
        while (i < raw.length && (raw[i] === '+' || raw[i] === '-')) {
          delta += raw[i] === '+' ? 1 : -1;
          i++;
        }
        if (delta !== 0) {
          ir.push({ op: IR_OPS.ADD, val: delta });
        }
        continue;
      }

      // Fold consecutive '>' and '<'
      if (c === '>' || c === '<') {
        let delta = 0;
        while (i < raw.length && (raw[i] === '>' || raw[i] === '<')) {
          delta += raw[i] === '>' ? 1 : -1;
          i++;
        }
        if (delta !== 0) {
          ir.push({ op: IR_OPS.MOVE, val: delta });
        }
        continue;
      }

      if (c === '.') ir.push({ op: IR_OPS.OUT });
      else if (c === ',') ir.push({ op: IR_OPS.IN });
      else if (c === '[') ir.push({ op: IR_OPS.LOOP_START });
      else if (c === ']') ir.push({ op: IR_OPS.LOOP_END });
      i++;
    }

    this.linkJumpTargets(ir);
    return ir;
  }

  // Pre-calculate loop jump indices
  static linkJumpTargets(ir) {
    const stack = [];
    for (let idx = 0; idx < ir.length; idx++) {
      const instr = ir[idx];
      if (instr.op === IR_OPS.LOOP_START) {
        stack.push(idx);
      } else if (instr.op === IR_OPS.LOOP_END) {
        const startIdx = stack.pop();
        instr.jumpTarget = startIdx;
        ir[startIdx].jumpTarget = idx;
      }
    }
  }
}

class TapeVM {
  constructor(tapeSize = 30000, maxCycles = 500000) {
    this.tapeSize = tapeSize;
    this.maxCycles = maxCycles;
    this.tape = new Uint8Array(tapeSize);
    this.ptr = 0;
    this.pc = 0;
    this.ir = [];
    this.output = '';
    this.cycles = 0;
    this.isHalted = false;
    this.error = null;
  }

  load(ir) {
    this.tape.fill(0);
    this.ptr = 0;
    this.pc = 0;
    this.ir = ir;
    this.output = '';
    this.cycles = 0;
    this.isHalted = false;
    this.error = null;
  }

  step() {
    if (this.isHalted || this.pc >= this.ir.length) {
      this.isHalted = true;
      return false;
    }

    if (this.cycles >= this.maxCycles) {
      this.isHalted = true;
      this.error = 'Cycle limit exceeded (Infinite loop protection)';
      return false;
    }

    this.cycles++;
    const instr = this.ir[this.pc];

    switch (instr.op) {
      case IR_OPS.ADD:
        this.tape[this.ptr] = (this.tape[this.ptr] + instr.val) & 0xFF;
        this.pc++;
        break;

      case IR_OPS.MOVE:
        this.ptr = (this.ptr + instr.val + this.tapeSize) % this.tapeSize;
        this.pc++;
        break;

      case IR_OPS.ZERO:
        this.tape[this.ptr] = 0;
        this.pc++;
        break;

      case IR_OPS.OUT:
        this.output += String.fromCharCode(this.tape[this.ptr]);
        this.pc++;
        break;

      case IR_OPS.IN:
        // Null byte input default
        this.tape[this.ptr] = 0;
        this.pc++;
        break;

      case IR_OPS.LOOP_START:
        if (this.tape[this.ptr] === 0) {
          this.pc = instr.jumpTarget + 1;
        } else {
          this.pc++;
        }
        break;

      case IR_OPS.LOOP_END:
        if (this.tape[this.ptr] !== 0) {
          this.pc = instr.jumpTarget + 1;
        } else {
          this.pc++;
        }
        break;

      default:
        this.pc++;
        break;
    }

    if (this.pc >= this.ir.length) {
      this.isHalted = true;
    }

    return true;
  }

  runAll() {
    while (!this.isHalted) {
      this.step();
    }
    return {
      output: this.output,
      cycles: this.cycles,
      error: this.error
    };
  }
}

class TapeVMDebugger {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.vm = new TapeVM();
    this.isRunning = false;
    this.timer = null;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="tape-debugger-wrapper">
        <header class="tape-header">
          <h2>Brainfuck Tape-Machine Optimizing JIT Step Debugger</h2>
          <div class="tape-actions">
            <button id="tape-btn-compile" class="tape-btn">Compile & Load</button>
            <button id="tape-btn-step" class="tape-btn">Step</button>
            <button id="tape-btn-run" class="tape-btn">Run</button>
            <button id="tape-btn-reset" class="tape-btn">Reset</button>
          </div>
        </header>

        <div class="tape-grid">
          <!-- Code Editor -->
          <div class="tape-card">
            <div class="tape-card-title">Brainfuck Source</div>
            <textarea id="tape-source-input" spellcheck="false">
++++++++[>++++[>++>+++>+++>+<<<<-]>+>+>->>+[<]<-]>>.>---.+++++++..+++.>>.<-.<.+++.------.--------.>>+.>++.
            </textarea>
            <div id="tape-error-display" class="tape-error"></div>
          </div>

          <!-- Output & IR Metrics -->
          <div class="tape-card">
            <div class="tape-card-title">ASCII Terminal Output</div>
            <div id="tape-terminal-output" class="tape-terminal"></div>
            <div class="tape-metrics" id="tape-metrics">
              Cycles: 0 | Ptr: 0 | Value: 0
            </div>
          </div>
        </div>

        <!-- Visual Memory Tape Strip -->
        <div class="tape-strip-card">
          <div class="tape-card-title">Memory Tape (Cells 0 - 31)</div>
          <div class="tape-strip" id="tape-cells-container"></div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.render();
  }

  bindEvents() {
    const compileBtn = this.container.querySelector('#tape-btn-compile');
    compileBtn.addEventListener('click', () => {
      const src = this.container.querySelector('#tape-source-input').value;
      const val = TapeVMCompiler.validate(src);
      const errDisplay = this.container.querySelector('#tape-error-display');

      if (!val.valid) {
        errDisplay.textContent = val.error;
        return;
      }
      errDisplay.textContent = '';

      const ir = TapeVMCompiler.compileOptimized(src);
      this.vm.load(ir);
      this.render();
    });

    const stepBtn = this.container.querySelector('#tape-btn-step');
    stepBtn.addEventListener('click', () => {
      this.vm.step();
      this.render();
    });

    const runBtn = this.container.querySelector('#tape-btn-run');
    runBtn.addEventListener('click', () => {
      if (this.isRunning) {
        clearInterval(this.timer);
        this.isRunning = false;
        runBtn.textContent = 'Run';
      } else {
        this.isRunning = true;
        runBtn.textContent = 'Pause';
        this.timer = setInterval(() => {
          for (let i = 0; i < 50; i++) {
            if (this.vm.isHalted) {
              clearInterval(this.timer);
              this.isRunning = false;
              runBtn.textContent = 'Run';
              break;
            }
            this.vm.step();
          }
          this.render();
        }, 16);
      }
    });

    const resetBtn = this.container.querySelector('#tape-btn-reset');
    resetBtn.addEventListener('click', () => {
      if (this.vm.ir.length > 0) {
        this.vm.load(this.vm.ir);
      }
      this.render();
    });
  }

  render() {
    // Render tape strip cells
    const tapeContainer = this.container.querySelector('#tape-cells-container');
    if (tapeContainer) {
      let html = '';
      const viewSize = 24;
      const startCell = Math.max(0, this.vm.ptr - 12);
      for (let i = startCell; i < startCell + viewSize; i++) {
        const val = this.vm.tape[i] || 0;
        const isActive = i === this.vm.ptr;
        html += `
          <div class="tape-cell ${isActive ? 'active' : ''}">
            <div class="cell-idx">${i}</div>
            <div class="cell-val">${val}</div>
            <div class="cell-char">${val >= 32 && val <= 126 ? String.fromCharCode(val) : '.'}</div>
          </div>
        `;
      }
      tapeContainer.innerHTML = html;
    }

    // Update terminal output
    const terminal = this.container.querySelector('#tape-terminal-output');
    if (terminal) {
      terminal.textContent = this.vm.output || '(No output yet)';
    }

    // Update metrics
    const metrics = this.container.querySelector('#tape-metrics');
    if (metrics) {
      metrics.textContent = `Cycles: ${this.vm.cycles} | Pointer: ${this.vm.ptr} | Value: ${this.vm.tape[this.vm.ptr]} | Halted: ${this.vm.isHalted}`;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    IR_OPS,
    TapeVMCompiler,
    TapeVM,
    TapeVMDebugger
  };
}
