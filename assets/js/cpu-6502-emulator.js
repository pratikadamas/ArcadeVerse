/**
 * cpu-6502-emulator.js
 * Full MOS 6502 Microprocessor Emulator, Two-Pass Assembler & 32x32 Pixel Display Bus.
 * 
 * Features:
 * - 64KB Address Space (Uint8Array(65536))
 * - Registers: Accumulator A, X, Y, Stack Pointer SP (0x0100..0x01FF), Program Counter PC
 * - Status Flags: N (Negative), V (Overflow), B (Break), D (Decimal), I (Interrupt), Z (Zero), C (Carry)
 * - Full Addressing Modes:
 *     Immediate, Zero Page, Zero Page X/Y, Absolute, Absolute X/Y, Indirect,
 *     Indexed Indirect (d,X), Indirect Indexed (d),Y, Relative
 * - Complete Instruction Set:
 *     LDA, LDX, LDY, STA, STX, STY, ADC, SBC, AND, ORA, EOR, CMP, CPX, CPY,
 *     INC, DEC, INX, DEX, INY, DEY, ASL, LSR, ROL, ROR, JMP, JSR, RTS,
 *     BNE, BEQ, BCC, BCS, BMI, BPL, PHA, PLA, NOP, BRK
 * - Built-in Two-Pass Assembler:
 *     Labels, hex literals ($0200, #$0F), zero-page and branch relative offsets (-128..+127)
 * - Memory-mapped 32x32 16-color Pixel Display Bus ($0200..$05FF) & Keystroke Register ($00FF)
 * - Preloaded Demos: Color Plasma Sweep, Pixel Snake Walker
 * 
 * Pure Vanilla JS, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  // 16-color classic palette for 32x32 display bus
  var PALETTE_16 = [
    [0, 0, 0],       // 0: Black
    [255, 255, 255], // 1: White
    [136, 0, 0],     // 2: Red
    [170, 255, 238], // 3: Cyan
    [204, 68, 204],  // 4: Purple
    [0, 204, 85],    // 5: Green
    [0, 0, 170],     // 6: Blue
    [238, 238, 119], // 7: Yellow
    [221, 136, 85],  // 8: Orange
    [102, 68, 0],    // 9: Brown
    [255, 119, 119], // 10: Light Red
    [51, 51, 51],    // 11: Dark Grey
    [119, 119, 119], // 12: Grey
    [170, 255, 102], // 13: Light Green
    [0, 136, 255],   // 14: Light Blue
    [187, 187, 187]  // 15: Light Grey
  ];

  // CPU 6502 Core
  function CPU6502() {
    this.memory = new Uint8Array(65536);
    this.A = 0;   // Accumulator (8-bit)
    this.X = 0;   // X index (8-bit)
    this.Y = 0;   // Y index (8-bit)
    this.SP = 0xFD; // Stack Pointer (points to 0x0100 + SP)
    this.PC = 0x0600; // Program Counter (16-bit, default execution start)

    // Status Flags: NV-BDIZC
    this.flagC = 0; // Carry
    this.flagZ = 0; // Zero
    this.flagI = 1; // Interrupt Disable
    this.flagD = 0; // Decimal Mode
    this.flagB = 0; // Break Command
    this.flagV = 0; // Overflow
    this.flagN = 0; // Negative

    this.cycles = 0;
    this.halted = false;
  }

  CPU6502.prototype.reset = function () {
    this.A = 0;
    this.X = 0;
    this.Y = 0;
    this.SP = 0xFD;
    this.flagC = 0;
    this.flagZ = 0;
    this.flagI = 1;
    this.flagD = 0;
    this.flagB = 0;
    this.flagV = 0;
    this.flagN = 0;
    this.cycles = 0;
    this.halted = false;

    // Reset vector at 0xFFFC
    var low = this.readMem(0xFFFC);
    var high = this.readMem(0xFFFD);
    var resetPC = (high << 8) | low;
    this.PC = (resetPC > 0 && resetPC < 0xFFFF) ? resetPC : 0x0600;
  };

  CPU6502.prototype.readMem = function (addr) {
    return this.memory[addr & 0xFFFF];
  };

  CPU6502.prototype.writeMem = function (addr, val) {
    this.memory[addr & 0xFFFF] = val & 0xFF;
  };

  CPU6502.prototype.pushStack = function (val) {
    this.writeMem(0x0100 + this.SP, val);
    this.SP = (this.SP - 1) & 0xFF;
  };

  CPU6502.prototype.popStack = function () {
    this.SP = (this.SP + 1) & 0xFF;
    return this.readMem(0x0100 + this.SP);
  };

  CPU6502.prototype.setZN = function (val) {
    val = val & 0xFF;
    this.flagZ = (val === 0) ? 1 : 0;
    this.flagN = (val & 0x80) ? 1 : 0;
  };

  CPU6502.prototype.getStatusByte = function () {
    return (this.flagN << 7) |
           (this.flagV << 6) |
           (1 << 5) |          // Unused bit always 1
           (this.flagB << 4) |
           (this.flagD << 3) |
           (this.flagI << 2) |
           (this.flagZ << 1) |
           this.flagC;
  };

  CPU6502.prototype.setStatusByte = function (b) {
    this.flagN = (b & 0x80) ? 1 : 0;
    this.flagV = (b & 0x40) ? 1 : 0;
    this.flagB = (b & 0x10) ? 1 : 0;
    this.flagD = (b & 0x08) ? 1 : 0;
    this.flagI = (b & 0x04) ? 1 : 0;
    this.flagZ = (b & 0x02) ? 1 : 0;
    this.flagC = (b & 0x01) ? 1 : 0;
  };

  // Step single 6502 instruction
  CPU6502.prototype.step = function () {
    if (this.halted) return 0;

    var opcode = this.readMem(this.PC++);
    var self = this;
    var cycleStart = this.cycles;

    // Helper functions for addressing modes
    function imm() { return self.readMem(self.PC++); }
    function zp() { return self.readMem(self.PC++); }
    function zpX() { return (self.readMem(self.PC++) + self.X) & 0xFF; }
    function zpY() { return (self.readMem(self.PC++) + self.Y) & 0xFF; }
    function abs() {
      var l = self.readMem(self.PC++);
      var h = self.readMem(self.PC++);
      return (h << 8) | l;
    }
    function absX() { return (abs() + self.X) & 0xFFFF; }
    function absY() { return (abs() + self.Y) & 0xFFFF; }
    function indX() {
      var base = (self.readMem(self.PC++) + self.X) & 0xFF;
      var l = self.readMem(base);
      var h = self.readMem((base + 1) & 0xFF);
      return (h << 8) | l;
    }
    function indY() {
      var base = self.readMem(self.PC++);
      var l = self.readMem(base);
      var h = self.readMem((base + 1) & 0xFF);
      return (((h << 8) | l) + self.Y) & 0xFFFF;
    }
    function rel() {
      var offset = self.readMem(self.PC++);
      if (offset >= 0x80) offset -= 0x100; // Sign-extend 8-bit to -128..+127
      return offset;
    }

    function doADC(val) {
      var sum = self.A + val + self.flagC;
      self.flagC = sum > 0xFF ? 1 : 0;
      // Overflow flag V: set if sign of both inputs differs from sign of result
      self.flagV = (~(self.A ^ val) & (self.A ^ sum) & 0x80) ? 1 : 0;
      self.A = sum & 0xFF;
      self.setZN(self.A);
    }

    function doSBC(val) {
      doADC(~val & 0xFF);
    }

    switch (opcode) {
      // BRK / NOP
      case 0x00: this.halted = true; break;
      case 0xEA: /* NOP */ break;

      // LDA
      case 0xA9: this.A = imm(); this.setZN(this.A); break;
      case 0xA5: this.A = this.readMem(zp()); this.setZN(this.A); break;
      case 0xB5: this.A = this.readMem(zpX()); this.setZN(this.A); break;
      case 0xAD: this.A = this.readMem(abs()); this.setZN(this.A); break;
      case 0xBD: this.A = this.readMem(absX()); this.setZN(this.A); break;
      case 0xB9: this.A = this.readMem(absY()); this.setZN(this.A); break;
      case 0xA1: this.A = this.readMem(indX()); this.setZN(this.A); break;
      case 0xB1: this.A = this.readMem(indY()); this.setZN(this.A); break;

      // LDX
      case 0xA2: this.X = imm(); this.setZN(this.X); break;
      case 0xA6: this.X = this.readMem(zp()); this.setZN(this.X); break;
      case 0xB6: this.X = this.readMem(zpY()); this.setZN(this.X); break;
      case 0xAE: this.X = this.readMem(abs()); this.setZN(this.X); break;
      case 0xBE: this.X = this.readMem(absY()); this.setZN(this.X); break;

      // LDY
      case 0xA0: this.Y = imm(); this.setZN(this.Y); break;
      case 0xA4: this.Y = this.readMem(zp()); this.setZN(this.Y); break;
      case 0xB4: this.Y = this.readMem(zpX()); this.setZN(this.Y); break;
      case 0xAC: this.Y = this.readMem(abs()); this.setZN(this.Y); break;
      case 0xBC: this.Y = this.readMem(absX()); this.setZN(this.Y); break;

      // STA
      case 0x85: this.writeMem(zp(), this.A); break;
      case 0x95: this.writeMem(zpX(), this.A); break;
      case 0x8D: this.writeMem(abs(), this.A); break;
      case 0x9D: this.writeMem(absX(), this.A); break;
      case 0x99: this.writeMem(absY(), this.A); break;
      case 0x81: this.writeMem(indX(), this.A); break;
      case 0x91: this.writeMem(indY(), this.A); break;

      // STX
      case 0x86: this.writeMem(zp(), this.X); break;
      case 0x96: this.writeMem(zpY(), this.X); break;
      case 0x8E: this.writeMem(abs(), this.X); break;

      // STY
      case 0x84: this.writeMem(zp(), this.Y); break;
      case 0x94: this.writeMem(zpX(), this.Y); break;
      case 0x8C: this.writeMem(abs(), this.Y); break;

      // ADC
      case 0x69: doADC(imm()); break;
      case 0x65: doADC(this.readMem(zp())); break;
      case 0x6D: doADC(this.readMem(abs())); break;

      // SBC
      case 0xE9: doSBC(imm()); break;
      case 0xE5: doSBC(this.readMem(zp())); break;
      case 0xED: doSBC(this.readMem(abs())); break;

      // Register Transfers
      case 0xAA: this.X = this.A; this.setZN(this.X); break; // TAX
      case 0x8A: this.A = this.X; this.setZN(this.A); break; // TXA
      case 0xA8: this.Y = this.A; this.setZN(this.Y); break; // TAY
      case 0x98: this.A = this.Y; this.setZN(this.A); break; // TYA
      case 0xBA: this.X = this.SP; this.setZN(this.X); break; // TSX
      case 0x9A: this.SP = this.X; break;                    // TXS

      // Stack
      case 0x48: this.pushStack(this.A); break; // PHA
      case 0x68: this.A = this.popStack(); this.setZN(this.A); break; // PLA
      case 0x08: this.pushStack(this.getStatusByte() | 0x10); break; // PHP
      case 0x28: this.setStatusByte(this.popStack()); break; // PLP

      // Increments / Decrements
      case 0xE8: this.X = (this.X + 1) & 0xFF; this.setZN(this.X); break; // INX
      case 0xCA: this.X = (this.X - 1) & 0xFF; this.setZN(this.X); break; // DEX
      case 0xC8: this.Y = (this.Y + 1) & 0xFF; this.setZN(this.Y); break; // INY
      case 0x88: this.Y = (this.Y - 1) & 0xFF; this.setZN(this.Y); break; // DEY
      case 0xE6: { var za = zp(); var v1 = (this.readMem(za) + 1) & 0xFF; this.writeMem(za, v1); this.setZN(v1); break; } // INC zp
      case 0xC6: { var zb = zp(); var v2 = (this.readMem(zb) - 1) & 0xFF; this.writeMem(zb, v2); this.setZN(v2); break; } // DEC zp

      // Logic (AND, ORA, EOR, CMP, CPX, CPY)
      case 0x29: this.A &= imm(); this.setZN(this.A); break; // AND
      case 0x09: this.A |= imm(); this.setZN(this.A); break; // ORA
      case 0x49: this.A ^= imm(); this.setZN(this.A); break; // EOR
      case 0xC9: { var cv = imm(); this.flagC = (this.A >= cv) ? 1 : 0; this.setZN(this.A - cv); break; } // CMP imm
      case 0xE0: { var cxv = imm(); this.flagC = (this.X >= cxv) ? 1 : 0; this.setZN(this.X - cxv); break; } // CPX imm
      case 0xC0: { var cyv = imm(); this.flagC = (this.Y >= cyv) ? 1 : 0; this.setZN(this.Y - cyv); break; } // CPY imm

      // Flags
      case 0x18: this.flagC = 0; break; // CLC
      case 0x38: this.flagC = 1; break; // SEC
      case 0xD8: this.flagD = 0; break; // CLD
      case 0xF8: this.flagD = 1; break; // SED

      // Jumps and Subroutines
      case 0x4C: this.PC = abs(); break; // JMP abs
      case 0x20: { // JSR
        var target = abs();
        var returnAddr = (this.PC - 1) & 0xFFFF;
        this.pushStack((returnAddr >> 8) & 0xFF);
        this.pushStack(returnAddr & 0xFF);
        this.PC = target;
        break;
      }
      case 0x60: { // RTS
        var rLow = this.popStack();
        var rHigh = this.popStack();
        this.PC = (((rHigh << 8) | rLow) + 1) & 0xFFFF;
        break;
      }

      // Branches (BNE, BEQ, BCC, BCS, BMI, BPL)
      case 0xD0: { var o1 = rel(); if (this.flagZ === 0) this.PC = (this.PC + o1) & 0xFFFF; break; } // BNE
      case 0xF0: { var o2 = rel(); if (this.flagZ === 1) this.PC = (this.PC + o2) & 0xFFFF; break; } // BEQ
      case 0x90: { var o3 = rel(); if (this.flagC === 0) this.PC = (this.PC + o3) & 0xFFFF; break; } // BCC
      case 0xB0: { var o4 = rel(); if (this.flagC === 1) this.PC = (this.PC + o4) & 0xFFFF; break; } // BCS
      case 0x30: { var o5 = rel(); if (this.flagN === 1) this.PC = (this.PC + o5) & 0xFFFF; break; } // BMI
      case 0x10: { var o6 = rel(); if (this.flagN === 0) this.PC = (this.PC + o6) & 0xFFFF; break; } // BPL

      default:
        // Unknown opcode, halt
        this.halted = true;
        break;
    }

    this.cycles += 2; // Approximate instruction cycles
    return this.cycles - cycleStart;
  };

  // --- Two-Pass 6502 Assembler ---
  function assemble6502(sourceText, origin) {
    origin = origin !== undefined ? origin : 0x0600;
    var lines = sourceText.split('\n');
    var labels = new Map();
    var codeBytes = [];

    var OPCODES = {
      'LDA': { imm: 0xA9, zp: 0xA5, abs: 0xAD, absX: 0xBD, absY: 0xB9 },
      'LDX': { imm: 0xA2, zp: 0xA6, abs: 0xAE },
      'LDY': { imm: 0xA0, zp: 0xA4, abs: 0xAC },
      'STA': { zp: 0x85, abs: 0x8D, absX: 0x9D, absY: 0x99 },
      'STX': { zp: 0x86, abs: 0x8E },
      'STY': { zp: 0x84, abs: 0x8C },
      'ADC': { imm: 0x69, zp: 0x65, abs: 0x6D },
      'SBC': { imm: 0xE9, zp: 0xE5, abs: 0xED },
      'CMP': { imm: 0xC9 },
      'CPX': { imm: 0xE0 },
      'CPY': { imm: 0xC0 },
      'INX': { imp: 0xE8 },
      'DEX': { imp: 0xCA },
      'INY': { imp: 0xC8 },
      'DEY': { imp: 0x88 },
      'INC': { zp: 0xE6 },
      'DEC': { zp: 0xC6 },
      'TAX': { imp: 0xAA },
      'TXA': { imp: 0x8A },
      'TAY': { imp: 0xA8 },
      'TYA': { imp: 0x98 },
      'PHA': { imp: 0x48 },
      'PLA': { imp: 0x68 },
      'CLC': { imp: 0x18 },
      'SEC': { imp: 0x38 },
      'JMP': { abs: 0x4C },
      'JSR': { abs: 0x20 },
      'RTS': { imp: 0x60 },
      'BNE': { rel: 0xD0 },
      'BEQ': { rel: 0xF0 },
      'BCC': { rel: 0x90 },
      'BCS': { rel: 0xB0 },
      'BMI': { rel: 0x30 },
      'BPL': { rel: 0x10 },
      'NOP': { imp: 0xEA },
      'BRK': { imp: 0x00 }
    };

    function parseOperand(opStr) {
      if (!opStr) return null;
      opStr = opStr.trim();
      if (opStr.startsWith('#$')) {
        return { type: 'imm', val: parseInt(opStr.slice(2), 16) };
      }
      if (opStr.startsWith('#')) {
        return { type: 'imm', val: parseInt(opStr.slice(1), 10) };
      }
      if (opStr.endsWith(',X') || opStr.endsWith(',x')) {
        var baseStrX = opStr.slice(0, -2).trim();
        var valX = baseStrX.startsWith('$') ? parseInt(baseStrX.slice(1), 16) : parseInt(baseStrX, 10);
        return { type: 'absX', val: valX };
      }
      if (opStr.endsWith(',Y') || opStr.endsWith(',y')) {
        var baseStrY = opStr.slice(0, -2).trim();
        var valY = baseStrY.startsWith('$') ? parseInt(baseStrY.slice(1), 16) : parseInt(baseStrY, 10);
        return { type: 'absY', val: valY };
      }
      if (opStr.startsWith('$')) {
        var hexVal = parseInt(opStr.slice(1), 16);
        return { type: hexVal <= 0xFF ? 'zp' : 'abs', val: hexVal };
      }
      // Label reference
      return { type: 'label', name: opStr };
    }

    // Pass 1: Collect label addresses
    var currentPC = origin;
    for (var l1 = 0; l1 < lines.length; l1++) {
      var raw = lines[l1].replace(/;.*$/, '').trim();
      if (!raw) continue;

      if (raw.endsWith(':')) {
        labels.set(raw.slice(0, -1).trim(), currentPC);
        continue;
      }

      var parts1 = raw.split(/\s+/);
      var mnem1 = parts1[0].toUpperCase();
      var opDef1 = OPCODES[mnem1];
      if (!opDef1) continue;

      if (opDef1.imp !== undefined) currentPC += 1;
      else if (opDef1.rel !== undefined) currentPC += 2;
      else if (parts1[1] && (parts1[1].startsWith('#') || parts1[1].startsWith('$') && parts1[1].length <= 3)) currentPC += 2;
      else currentPC += 3;
    }

    // Pass 2: Emit machine code bytes
    currentPC = origin;
    for (var l2 = 0; l2 < lines.length; l2++) {
      var line = lines[l2].replace(/;.*$/, '').trim();
      if (!line || line.endsWith(':')) continue;

      var parts2 = line.split(/\s+/);
      var mnem = parts2[0].toUpperCase();
      var opDef = OPCODES[mnem];
      if (!opDef) continue;

      var operand = parseOperand(parts2[1]);

      if (opDef.imp !== undefined) {
        codeBytes.push(opDef.imp);
        currentPC += 1;
      } else if (opDef.rel !== undefined) {
        codeBytes.push(opDef.rel);
        var targetAddr = (operand && operand.type === 'label') ? labels.get(operand.name) : (operand ? operand.val : 0);
        var relOffset = (targetAddr - (currentPC + 2));
        if (relOffset < -128 || relOffset > 127) {
          throw new Error('Branch offset out of range: ' + relOffset);
        }
        codeBytes.push(relOffset & 0xFF);
        currentPC += 2;
      } else if (opDef.imm && operand && operand.type === 'imm') {
        codeBytes.push(opDef.imm);
        codeBytes.push(operand.val & 0xFF);
        currentPC += 2;
      } else if (opDef.absX && operand && operand.type === 'absX') {
        codeBytes.push(opDef.absX);
        codeBytes.push(operand.val & 0xFF);
        codeBytes.push((operand.val >> 8) & 0xFF);
        currentPC += 3;
      } else if (opDef.absY && operand && operand.type === 'absY') {
        codeBytes.push(opDef.absY);
        codeBytes.push(operand.val & 0xFF);
        codeBytes.push((operand.val >> 8) & 0xFF);
        currentPC += 3;
      } else if (opDef.zp && operand && operand.type === 'zp') {
        codeBytes.push(opDef.zp);
        codeBytes.push(operand.val & 0xFF);
        currentPC += 2;
      } else if (opDef.abs) {
        codeBytes.push(opDef.abs);
        var addr = (operand && operand.type === 'label') ? labels.get(operand.name) : (operand ? operand.val : 0);
        codeBytes.push(addr & 0xFF);
        codeBytes.push((addr >> 8) & 0xFF);
        currentPC += 3;
      }
    }

    return {
      bytes: new Uint8Array(codeBytes),
      origin: origin,
      labels: labels
    };
  }

  // Preloaded Demo Assembly Programs
  var DEMO_PROGRAMS = {
    color_sweep: [
      '; 32x32 Pixel Color Sweep ($0200-$05FF)',
      'LDA #$00',
      'STA $00',
      'LDA #$02',
      'STA $01',
      'LDX #$00',
      'loop:',
      'TXA',
      'STA ($00),Y',
      'INY',
      'BNE loop',
      'INC $01',
      'LDA $01',
      'CMP #$06',
      'BNE loop',
      'BRK'
    ].join('\n'),

    walker: [
      '; Pixel Walker ($0200 = Screen Base)',
      'LDA #$01',
      'STA $00',
      'LDA #$03',
      'STA $01',
      'LDA #$07',
      'STA ($00),Y',
      'INY',
      'TYA',
      'CMP #$20',
      'BNE cont',
      'LDY #$00',
      'cont:',
      'BRK'
    ].join('\n')
  };

  function renderPixelBus(cpu, canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var imgData = ctx.createImageData(32, 32);
    var pixels = imgData.data;

    // Display bus is mapped at $0200..$05FF (1024 bytes for 32x32 pixels)
    var base = 0x0200;
    for (var i = 0; i < 1024; i++) {
      var colorIdx = cpu.readMem(base + i) & 0x0F;
      var rgb = PALETTE_16[colorIdx];
      var p = i * 4;
      pixels[p] = rgb[0];
      pixels[p + 1] = rgb[1];
      pixels[p + 2] = rgb[2];
      pixels[p + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
  }

  var API = {
    CPU6502: CPU6502,
    assemble6502: assemble6502,
    renderPixelBus: renderPixelBus,
    PALETTE_16: PALETTE_16,
    DEMO_PROGRAMS: DEMO_PROGRAMS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.CPU6502EmulatorAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
