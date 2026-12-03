/**
 * MOS 6502 CPU Emulator, Two-Pass Assembler & 32x32 Pixel Display Sandbox
 * Pure Vanilla JS, HTML5 Canvas. Zero external libs. Zero emojis.
 */

// 16-color retro palette for 32x32 display ($0200 - $05FF)
const RETRO_PALETTE_16 = [
  '#000000', '#ffffff', '#880000', '#aaffee',
  '#cc44cc', '#00cc55', '#0000aa', '#eeee77',
  '#dd8855', '#664400', '#ff7777', '#333333',
  '#777777', '#aaff66', '#0088ff', '#bbbbbb'
];

class MOS6502CPU {
  constructor() {
    this.memory = new Uint8Array(65536); // 64KB address space
    this.A = 0;   // Accumulator
    this.X = 0;   // X Index Register
    this.Y = 0;   // Y Index Register
    this.SP = 0xFF; // Stack Pointer ($0100 - $01FF)
    this.PC = 0x0600; // Program Counter default start
    
    // Status Flags (NV-BDIZC)
    this.flags = {
      N: false, // Negative
      V: false, // Overflow
      B: false, // Break
      D: false, // Decimal
      I: false, // Interrupt Disable
      Z: false, // Zero
      C: false  // Carry
    };

    this.isHalted = false;
    this.cycles = 0;
  }

  reset(startPC = 0x0600) {
    this.memory.fill(0);
    this.A = 0;
    this.X = 0;
    this.Y = 0;
    this.SP = 0xFF;
    this.PC = startPC;
    this.flags = { N: false, V: false, B: false, D: false, I: false, Z: false, C: false };
    this.isHalted = false;
    this.cycles = 0;
  }

  read(addr) {
    return this.memory[addr & 0xFFFF];
  }

  write(addr, val) {
    this.memory[addr & 0xFFFF] = val & 0xFF;
  }

  push(val) {
    this.write(0x0100 + this.SP, val);
    this.SP = (this.SP - 1) & 0xFF;
  }

  pop() {
    this.SP = (this.SP + 1) & 0xFF;
    return this.read(0x0100 + this.SP);
  }

  updateNZ(val) {
    const b = val & 0xFF;
    this.flags.Z = b === 0;
    this.flags.N = (b & 0x80) !== 0;
  }

  // Execute single instruction
  step() {
    if (this.isHalted) return;

    const op = this.read(this.PC++);
    switch (op) {
      // BRK
      case 0x00:
        this.isHalted = true;
        this.flags.B = true;
        break;

      // LDA Immediate
      case 0xA9: {
        this.A = this.read(this.PC++);
        this.updateNZ(this.A);
        break;
      }
      // LDA ZeroPage
      case 0xA5: {
        const addr = this.read(this.PC++);
        this.A = this.read(addr);
        this.updateNZ(this.A);
        break;
      }
      // LDA Absolute
      case 0xAD: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const addr = (hi << 8) | lo;
        this.A = this.read(addr);
        this.updateNZ(this.A);
        break;
      }
      // LDA Absolute,X
      case 0xBD: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const addr = ((hi << 8) | lo) + this.X;
        this.A = this.read(addr);
        this.updateNZ(this.A);
        break;
      }

      // LDX Immediate
      case 0xA2: {
        this.X = this.read(this.PC++);
        this.updateNZ(this.X);
        break;
      }
      // LDY Immediate
      case 0xA0: {
        this.Y = this.read(this.PC++);
        this.updateNZ(this.Y);
        break;
      }

      // STA ZeroPage
      case 0x85: {
        const addr = this.read(this.PC++);
        this.write(addr, this.A);
        break;
      }
      // STA Absolute
      case 0x8D: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const addr = (hi << 8) | lo;
        this.write(addr, this.A);
        break;
      }
      // STA Absolute,X
      case 0x9D: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const addr = ((hi << 8) | lo) + this.X;
        this.write(addr, this.A);
        break;
      }

      // STX ZeroPage
      case 0x86: {
        const addr = this.read(this.PC++);
        this.write(addr, this.X);
        break;
      }
      // STX Absolute
      case 0x8E: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const addr = (hi << 8) | lo;
        this.write(addr, this.X);
        break;
      }

      // INX
      case 0xE8: {
        this.X = (this.X + 1) & 0xFF;
        this.updateNZ(this.X);
        break;
      }
      // DEX
      case 0xCA: {
        this.X = (this.X - 1) & 0xFF;
        this.updateNZ(this.X);
        break;
      }
      // INY
      case 0xC8: {
        this.Y = (this.Y + 1) & 0xFF;
        this.updateNZ(this.Y);
        break;
      }
      // DEY
      case 0x88: {
        this.Y = (this.Y - 1) & 0xFF;
        this.updateNZ(this.Y);
        break;
      }

      // INC ZeroPage
      case 0xE6: {
        const addr = this.read(this.PC++);
        const v = (this.read(addr) + 1) & 0xFF;
        this.write(addr, v);
        this.updateNZ(v);
        break;
      }
      // DEC ZeroPage
      case 0xC6: {
        const addr = this.read(this.PC++);
        const v = (this.read(addr) - 1) & 0xFF;
        this.write(addr, v);
        this.updateNZ(v);
        break;
      }

      // ADC Immediate
      case 0x69: {
        const val = this.read(this.PC++);
        const carryIn = this.flags.C ? 1 : 0;
        const sum = this.A + val + carryIn;
        this.flags.C = sum > 0xFF;
        this.flags.V = (!((this.A ^ val) & 0x80) && ((this.A ^ sum) & 0x80)) !== 0;
        this.A = sum & 0xFF;
        this.updateNZ(this.A);
        break;
      }
      // SBC Immediate
      case 0xE9: {
        const val = this.read(this.PC++);
        const borrow = this.flags.C ? 0 : 1;
        const diff = this.A - val - borrow;
        this.flags.C = diff >= 0;
        this.flags.V = (((this.A ^ val) & 0x80) && ((this.A ^ diff) & 0x80)) !== 0;
        this.A = diff & 0xFF;
        this.updateNZ(this.A);
        break;
      }

      // CMP Immediate
      case 0xC9: {
        const val = this.read(this.PC++);
        const diff = this.A - val;
        this.flags.C = this.A >= val;
        this.updateNZ(diff);
        break;
      }

      // Branching: BEQ, BNE, BCC, BCS
      case 0xF0: { // BEQ
        const offset = this.readSignedByte(this.PC++);
        if (this.flags.Z) this.PC += offset;
        break;
      }
      case 0xD0: { // BNE
        const offset = this.readSignedByte(this.PC++);
        if (!this.flags.Z) this.PC += offset;
        break;
      }
      case 0x90: { // BCC
        const offset = this.readSignedByte(this.PC++);
        if (!this.flags.C) this.PC += offset;
        break;
      }
      case 0xB0: { // BCS
        const offset = this.readSignedByte(this.PC++);
        if (this.flags.C) this.PC += offset;
        break;
      }

      // JMP Absolute
      case 0x4C: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        this.PC = (hi << 8) | lo;
        break;
      }

      // JSR Absolute
      case 0x20: {
        const lo = this.read(this.PC++);
        const hi = this.read(this.PC++);
        const returnPC = (this.PC - 1) & 0xFFFF;
        this.push((returnPC >> 8) & 0xFF);
        this.push(returnPC & 0xFF);
        this.PC = (hi << 8) | lo;
        break;
      }

      // RTS
      case 0x60: {
        const lo = this.pop();
        const hi = this.pop();
        this.PC = (((hi << 8) | lo) + 1) & 0xFFFF;
        break;
      }

      default:
        // Unknown opcode, halt
        this.isHalted = true;
        break;
    }
  }

  readSignedByte(addr) {
    const b = this.read(addr);
    return b >= 128 ? b - 256 : b;
  }
}

// Two-Pass 6502 Assembler
class MOS6502Assembler {
  static assemble(source, baseAddr = 0x0600) {
    const lines = source.split('\n');
    const labels = {};
    const instructions = [];

    // Pass 1: Collect labels and calculate instruction offsets
    let currentPC = baseAddr;

    for (let rawLine of lines) {
      let line = rawLine.split(';')[0].trim();
      if (!line) continue;

      if (line.includes(':')) {
        const parts = line.split(':');
        const label = parts[0].trim();
        labels[label] = currentPC;
        line = parts.slice(1).join(':').trim();
        if (!line) continue;
      }

      const tokens = line.split(/\s+/);
      const mnemonic = tokens[0].toUpperCase();
      const operand = tokens.slice(1).join(' ').trim();

      let len = 1;
      if (mnemonic === 'JMP' || mnemonic === 'JSR') len = 3;
      else if (['BNE', 'BEQ', 'BCC', 'BCS'].includes(mnemonic)) len = 2;
      else if (operand.startsWith('#')) len = 2; // Immediate
      else if (operand.includes('$') && operand.replace(/[^0-9A-Fa-f]/g, '').length > 2) len = 3; // Absolute
      else if (operand) len = 2; // ZeroPage or Relative

      instructions.push({ pc: currentPC, mnemonic, operand, len });
      currentPC += len;
    }

    // Pass 2: Generate machine bytecode
    const binary = [];

    for (const inst of instructions) {
      const { pc, mnemonic, operand } = inst;

      const parseNumber = (s) => {
        if (s.startsWith('$')) return parseInt(s.slice(1), 16);
        return parseInt(s, 10);
      };

      switch (mnemonic) {
        case 'BRK': binary.push(0x00); break;
        case 'INX': binary.push(0xE8); break;
        case 'DEX': binary.push(0xCA); break;
        case 'INY': binary.push(0xC8); break;
        case 'DEY': binary.push(0x88); break;
        case 'RTS': binary.push(0x60); break;

        case 'LDA': {
          if (operand.startsWith('#')) {
            binary.push(0xA9, parseNumber(operand.slice(1)) & 0xFF);
          } else if (operand.endsWith(',X')) {
            const addr = parseNumber(operand.replace(',X', '').trim());
            binary.push(0xBD, addr & 0xFF, (addr >> 8) & 0xFF);
          } else {
            const addr = parseNumber(operand);
            if (addr > 0xFF) binary.push(0xAD, addr & 0xFF, (addr >> 8) & 0xFF);
            else binary.push(0xA5, addr & 0xFF);
          }
          break;
        }

        case 'LDX': {
          if (operand.startsWith('#')) {
            binary.push(0xA2, parseNumber(operand.slice(1)) & 0xFF);
          }
          break;
        }

        case 'LDY': {
          if (operand.startsWith('#')) {
            binary.push(0xA0, parseNumber(operand.slice(1)) & 0xFF);
          }
          break;
        }

        case 'STA': {
          if (operand.endsWith(',X')) {
            const addr = parseNumber(operand.replace(',X', '').trim());
            binary.push(0x9D, addr & 0xFF, (addr >> 8) & 0xFF);
          } else {
            const addr = parseNumber(operand);
            if (addr > 0xFF) binary.push(0x8D, addr & 0xFF, (addr >> 8) & 0xFF);
            else binary.push(0x85, addr & 0xFF);
          }
          break;
        }

        case 'ADC': {
          binary.push(0x69, parseNumber(operand.slice(1)) & 0xFF);
          break;
        }

        case 'SBC': {
          binary.push(0xE9, parseNumber(operand.slice(1)) & 0xFF);
          break;
        }

        case 'CMP': {
          binary.push(0xC9, parseNumber(operand.slice(1)) & 0xFF);
          break;
        }

        case 'JMP': {
          let target = labels[operand] !== undefined ? labels[operand] : parseNumber(operand);
          binary.push(0x4C, target & 0xFF, (target >> 8) & 0xFF);
          break;
        }

        case 'JSR': {
          let target = labels[operand] !== undefined ? labels[operand] : parseNumber(operand);
          binary.push(0x20, target & 0xFF, (target >> 8) & 0xFF);
          break;
        }

        case 'BNE':
        case 'BEQ':
        case 'BCC':
        case 'BCS': {
          let target = labels[operand] !== undefined ? labels[operand] : parseNumber(operand);
          // Branch offset relative to byte after branch instruction (pc + 2)
          let offset = target - (pc + 2);
          const opcodeMap = { BNE: 0xD0, BEQ: 0xF0, BCC: 0x90, BCS: 0xB0 };
          binary.push(opcodeMap[mnemonic], offset & 0xFF);
          break;
        }

        default:
          break;
      }
    }

    return {
      bytes: new Uint8Array(binary),
      baseAddr,
      labels
    };
  }
}

class MOS6502Sandbox {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.cpu = new MOS6502CPU();
    this.isRunning = false;
    this.timer = null;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="mos-sandbox-wrapper">
        <header class="mos-header">
          <h2>MOS 6502 Microprocessor Sandbox & 32x32 Display Bus</h2>
          <div class="mos-actions">
            <button id="mos-btn-assemble" class="mos-btn">Assemble & Load</button>
            <button id="mos-btn-step" class="mos-btn">Step</button>
            <button id="mos-btn-run" class="mos-btn">Run</button>
            <button id="mos-btn-reset" class="mos-btn">Reset</button>
          </div>
        </header>

        <div class="mos-grid">
          <!-- Assembly Code Editor -->
          <div class="mos-card">
            <div class="card-title">Assembly Source ($0600)</div>
            <textarea id="mos-asm-input" spellcheck="false">
; Fill 32x32 screen ($0200-$05FF) with color
  LDA #$01       ; Color 1 (white)
  LDX #$00
loop:
  STA $0200,X
  STA $0300,X
  STA $0400,X
  STA $0500,X
  INX
  BNE loop
  BRK
            </textarea>
          </div>

          <!-- 32x32 Screen ($0200 - $05FF) -->
          <div class="mos-card">
            <div class="card-title">Memory-Mapped 32x32 Display ($0200 - $05FF)</div>
            <canvas id="mos-display-canvas" width="256" height="256"></canvas>
            
            <!-- CPU Registers & Flags -->
            <div class="mos-regs" id="mos-regs">
              A: 00 | X: 00 | Y: 00 | SP: FF | PC: 0600
              Flags: [N:0 V:0 B:0 D:0 I:0 Z:0 C:0]
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.render();
  }

  bindEvents() {
    const asmBtn = this.container.querySelector('#mos-btn-assemble');
    asmBtn.addEventListener('click', () => {
      const src = this.container.querySelector('#mos-asm-input').value;
      const res = MOS6502Assembler.assemble(src, 0x0600);
      this.cpu.reset(0x0600);
      for (let i = 0; i < res.bytes.length; i++) {
        this.cpu.memory[0x0600 + i] = res.bytes[i];
      }
      this.render();
    });

    const stepBtn = this.container.querySelector('#mos-btn-step');
    stepBtn.addEventListener('click', () => {
      this.cpu.step();
      this.render();
    });

    const runBtn = this.container.querySelector('#mos-btn-run');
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
            if (this.cpu.isHalted) {
              clearInterval(this.timer);
              this.isRunning = false;
              runBtn.textContent = 'Run';
              break;
            }
            this.cpu.step();
          }
          this.render();
        }, 16);
      }
    });

    const resetBtn = this.container.querySelector('#mos-btn-reset');
    resetBtn.addEventListener('click', () => {
      this.cpu.reset(0x0600);
      this.render();
    });
  }

  render() {
    const canvas = this.container.querySelector('#mos-display-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pixelSize = 8; // 256 / 32 = 8

    // Read $0200 to $05FF (1024 bytes = 32x32 pixels)
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const addr = 0x0200 + y * 32 + x;
        const colorIdx = this.cpu.memory[addr] & 0x0F;
        ctx.fillStyle = RETRO_PALETTE_16[colorIdx];
        ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
      }
    }

    // Update registers display
    const regEl = this.container.querySelector('#mos-regs');
    if (regEl) {
      const hex = (v, len = 2) => v.toString(16).toUpperCase().padStart(len, '0');
      const f = this.cpu.flags;
      regEl.innerHTML = `
        A: ${hex(this.cpu.A)} | X: ${hex(this.cpu.X)} | Y: ${hex(this.cpu.Y)} | SP: ${hex(this.cpu.SP)} | PC: ${hex(this.cpu.PC, 4)}<br>
        Flags: [N:${f.N?1:0} V:${f.V?1:0} B:${f.B?1:0} D:${f.D?1:0} I:${f.I?1:0} Z:${f.Z?1:0} C:${f.C?1:0}]
      `;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RETRO_PALETTE_16,
    MOS6502CPU,
    MOS6502Assembler,
    MOS6502Sandbox
  };
}
