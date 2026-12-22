/**
 * assets/js/chip8-emulator.js
 * Retro 1977 CHIP-8 Virtual Machine Interpreter & Debugger
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Chip8Emulator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Standard Hexadecimal Fontset (0-F, 5 bytes each, loaded at 0x050)
  const CHIP8_FONTSET = new Uint8Array([
    0xF0, 0x90, 0x90, 0x90, 0xF0, // 0
    0x20, 0x60, 0x20, 0x20, 0x70, // 1
    0xF0, 0x10, 0xF0, 0x80, 0xF0, // 2
    0xF0, 0x10, 0xF0, 0x10, 0xF0, // 3
    0x90, 0x90, 0xF0, 0x10, 0x10, // 4
    0xF0, 0x80, 0xF0, 0x10, 0xF0, // 5
    0xF0, 0x80, 0xF0, 0x90, 0xF0, // 6
    0xF0, 0x10, 0x20, 0x40, 0x40, // 7
    0xF0, 0x90, 0xF0, 0x90, 0xF0, // 8
    0xF0, 0x90, 0xF0, 0x10, 0xF0, // 9
    0xF0, 0x90, 0xF0, 0x90, 0x90, // A
    0xE0, 0x90, 0xE0, 0x90, 0xE0, // B
    0xF0, 0x80, 0x80, 0x80, 0xF0, // C
    0xE0, 0x90, 0x90, 0x90, 0xE0, // D
    0xF0, 0x80, 0xF0, 0x80, 0xF0, // E
    0xF0, 0x80, 0xF0, 0x80, 0x80  // F
  ]);

  // Built-in Demo ROMs in hex
  const BUILTIN_ROMS = {
    'logo': [
      // Simple Logo / IBM-style test pattern
      0x00, 0xE0, 0xA2, 0x20, 0x60, 0x00, 0x61, 0x00,
      0xD0, 0x15, 0x70, 0x08, 0x30, 0x40, 0x12, 0x08,
      0x12, 0x10, 0xFF, 0x81, 0x81, 0x81, 0xFF
    ],
    'counter': [
      // Counts 0..F in the center of the display
      0x00, 0xE0, 0x60, 0x00, 0x61, 0x1C, 0x62, 0x0E,
      0xF0, 0x29, 0xD1, 0x25, 0x63, 0x3C, 0xF3, 0x15,
      0xF3, 0x07, 0x33, 0x00, 0x12, 0x14, 0x00, 0xE0,
      0x70, 0x01, 0x40, 0x10, 0x12, 0x08, 0x60, 0x00,
      0x12, 0x08
    ],
    'keypad_test': [
      // Waits for any key press and draws its hex digit
      0x00, 0xE0, 0xF0, 0x0A, 0x00, 0xE0, 0x61, 0x1C,
      0x62, 0x0E, 0xF0, 0x29, 0xD1, 0x25, 0x12, 0x02
    ]
  };

  function disassembleOpcode(opcode) {
    const hex = opcode.toString(16).padStart(4, '0').toUpperCase();
    const n1 = (opcode & 0xF000) >> 12;
    const x = (opcode & 0x0F00) >> 8;
    const y = (opcode & 0x00F0) >> 4;
    const n = opcode & 0x000F;
    const nn = opcode & 0x00FF;
    const nnn = opcode & 0x0FFF;

    switch (n1) {
      case 0x0:
        if (opcode === 0x00E0) return `CLS`;
        if (opcode === 0x00EE) return `RET`;
        return `SYS 0x${nnn.toString(16)}`;
      case 0x1: return `JP 0x${nnn.toString(16)}`;
      case 0x2: return `CALL 0x${nnn.toString(16)}`;
      case 0x3: return `SE V${x.toString(16)}, 0x${nn.toString(16)}`;
      case 0x4: return `SNE V${x.toString(16)}, 0x${nn.toString(16)}`;
      case 0x5: return `SE V${x.toString(16)}, V${y.toString(16)}`;
      case 0x6: return `LD V${x.toString(16)}, 0x${nn.toString(16)}`;
      case 0x7: return `ADD V${x.toString(16)}, 0x${nn.toString(16)}`;
      case 0x8:
        switch (n) {
          case 0x0: return `LD V${x.toString(16)}, V${y.toString(16)}`;
          case 0x1: return `OR V${x.toString(16)}, V${y.toString(16)}`;
          case 0x2: return `AND V${x.toString(16)}, V${y.toString(16)}`;
          case 0x3: return `XOR V${x.toString(16)}, V${y.toString(16)}`;
          case 0x4: return `ADD V${x.toString(16)}, V${y.toString(16)}`;
          case 0x5: return `SUB V${x.toString(16)}, V${y.toString(16)}`;
          case 0x6: return `SHR V${x.toString(16)}`;
          case 0x7: return `SUBN V${x.toString(16)}, V${y.toString(16)}`;
          case 0xE: return `SHL V${x.toString(16)}`;
        }
        break;
      case 0x9: return `SNE V${x.toString(16)}, V${y.toString(16)}`;
      case 0xA: return `LD I, 0x${nnn.toString(16)}`;
      case 0xB: return `JP V0, 0x${nnn.toString(16)}`;
      case 0xC: return `RND V${x.toString(16)}, 0x${nn.toString(16)}`;
      case 0xD: return `DRW V${x.toString(16)}, V${y.toString(16)}, ${n}`;
      case 0xE:
        if (nn === 0x9E) return `SKP V${x.toString(16)}`;
        if (nn === 0xA1) return `SKNP V${x.toString(16)}`;
        break;
      case 0xF:
        switch (nn) {
          case 0x07: return `LD V${x.toString(16)}, DT`;
          case 0x0A: return `LD V${x.toString(16)}, K`;
          case 0x15: return `LD DT, V${x.toString(16)}`;
          case 0x18: return `LD ST, V${x.toString(16)}`;
          case 0x1E: return `ADD I, V${x.toString(16)}`;
          case 0x29: return `LD F, V${x.toString(16)}`;
          case 0x33: return `LD B, V${x.toString(16)}`;
          case 0x55: return `LD [I], V${x.toString(16)}`;
          case 0x65: return `LD V${x.toString(16)}, [I]`;
        }
        break;
    }
    return `UNKNOWN (${hex})`;
  }

  class Chip8VM {
    constructor() {
      this.memory = new Uint8Array(4096);
      this.v = new Uint8Array(16);
      this.i = 0;
      this.pc = 0x200;
      this.stack = new Uint16Array(16);
      this.sp = 0;
      this.delayTimer = 0;
      this.soundTimer = 0;
      this.display = new Uint8Array(64 * 32);
      this.keys = new Uint8Array(16);
      this.waitingForKeyReg = -1;
      this.drawFlag = false;

      this.reset();
    }

    reset() {
      this.memory.fill(0);
      this.v.fill(0);
      this.i = 0;
      this.pc = 0x200;
      this.stack.fill(0);
      this.sp = 0;
      this.delayTimer = 0;
      this.soundTimer = 0;
      this.display.fill(0);
      this.keys.fill(0);
      this.waitingForKeyReg = -1;
      this.drawFlag = true;

      // Load fontset at 0x050
      for (let k = 0; k < CHIP8_FONTSET.length; k++) {
        this.memory[0x050 + k] = CHIP8_FONTSET[k];
      }
    }

    loadROM(romArray) {
      this.reset();
      for (let k = 0; k < romArray.length && (0x200 + k) < 4096; k++) {
        this.memory[0x200 + k] = romArray[k];
      }
    }

    tickTimers() {
      if (this.delayTimer > 0) this.delayTimer--;
      if (this.soundTimer > 0) this.soundTimer--;
    }

    setKey(keyIndex, pressed) {
      if (keyIndex >= 0 && keyIndex < 16) {
        this.keys[keyIndex] = pressed ? 1 : 0;
        if (pressed && this.waitingForKeyReg !== -1) {
          this.v[this.waitingForKeyReg] = keyIndex;
          this.waitingForKeyReg = -1;
        }
      }
    }

    step() {
      if (this.waitingForKeyReg !== -1) return; // blocked waiting for key press
      if (this.pc >= 4094) return;

      const opcode = (this.memory[this.pc] << 8) | this.memory[this.pc + 1];
      this.pc += 2;

      const n1 = (opcode & 0xF000) >> 12;
      const x = (opcode & 0x0F00) >> 8;
      const y = (opcode & 0x00F0) >> 4;
      const n = opcode & 0x000F;
      const nn = opcode & 0x00FF;
      const nnn = opcode & 0x0FFF;

      switch (n1) {
        case 0x0:
          if (opcode === 0x00E0) {
            this.display.fill(0);
            this.drawFlag = true;
          } else if (opcode === 0x00EE) {
            if (this.sp > 0) {
              this.sp--;
              this.pc = this.stack[this.sp];
            }
          }
          break;
        case 0x1:
          this.pc = nnn;
          break;
        case 0x2:
          if (this.sp < 16) {
            this.stack[this.sp] = this.pc;
            this.sp++;
            this.pc = nnn;
          }
          break;
        case 0x3:
          if (this.v[x] === nn) this.pc += 2;
          break;
        case 0x4:
          if (this.v[x] !== nn) this.pc += 2;
          break;
        case 0x5:
          if (this.v[x] === this.v[y]) this.pc += 2;
          break;
        case 0x6:
          this.v[x] = nn;
          break;
        case 0x7:
          this.v[x] = (this.v[x] + nn) & 0xFF;
          break;
        case 0x8:
          switch (n) {
            case 0x0: this.v[x] = this.v[y]; break;
            case 0x1: this.v[x] |= this.v[y]; break;
            case 0x2: this.v[x] &= this.v[y]; break;
            case 0x3: this.v[x] ^= this.v[y]; break;
            case 0x4: {
              const sum = this.v[x] + this.v[y];
              this.v[0xF] = sum > 0xFF ? 1 : 0;
              this.v[x] = sum & 0xFF;
              break;
            }
            case 0x5: {
              const notBorrow = this.v[x] >= this.v[y] ? 1 : 0;
              this.v[x] = (this.v[x] - this.v[y]) & 0xFF;
              this.v[0xF] = notBorrow;
              break;
            }
            case 0x6: {
              const lsb = this.v[x] & 0x1;
              this.v[x] >>= 1;
              this.v[0xF] = lsb;
              break;
            }
            case 0x7: {
              const notBorrow = this.v[y] >= this.v[x] ? 1 : 0;
              this.v[x] = (this.v[y] - this.v[x]) & 0xFF;
              this.v[0xF] = notBorrow;
              break;
            }
            case 0xE: {
              const msb = (this.v[x] & 0x80) >> 7;
              this.v[x] = (this.v[x] << 1) & 0xFF;
              this.v[0xF] = msb;
              break;
            }
          }
          break;
        case 0x9:
          if (this.v[x] !== this.v[y]) this.pc += 2;
          break;
        case 0xA:
          this.i = nnn;
          break;
        case 0xB:
          this.pc = (nnn + this.v[0]) & 0xFFF;
          break;
        case 0xC:
          this.v[x] = Math.floor(Math.random() * 256) & nn;
          break;
        case 0xD: {
          // DRW Vx, Vy, nibble
          const startX = this.v[x] % 64;
          const startY = this.v[y] % 32;
          this.v[0xF] = 0;

          for (let row = 0; row < n; row++) {
            const pixelByte = this.memory[this.i + row];
            const targetY = (startY + row) % 32;

            for (let col = 0; col < 8; col++) {
              if ((pixelByte & (0x80 >> col)) !== 0) {
                const targetX = (startX + col) % 64;
                const idx = targetY * 64 + targetX;
                if (this.display[idx] === 1) {
                  this.v[0xF] = 1; // Collision detected
                }
                this.display[idx] ^= 1;
              }
            }
          }
          this.drawFlag = true;
          break;
        }
        case 0xE:
          if (nn === 0x9E) {
            if (this.keys[this.v[x] & 0xF] === 1) this.pc += 2;
          } else if (nn === 0xA1) {
            if (this.keys[this.v[x] & 0xF] === 0) this.pc += 2;
          }
          break;
        case 0xF:
          switch (nn) {
            case 0x07: this.v[x] = this.delayTimer; break;
            case 0x0A: this.waitingForKeyReg = x; break;
            case 0x15: this.delayTimer = this.v[x]; break;
            case 0x18: this.soundTimer = this.v[x]; break;
            case 0x1E: this.i = (this.i + this.v[x]) & 0xFFF; break;
            case 0x29: this.i = 0x050 + (this.v[x] & 0xF) * 5; break;
            case 0x33: {
              // BCD
              const val = this.v[x];
              this.memory[this.i] = Math.floor(val / 100);
              this.memory[this.i + 1] = Math.floor((val % 100) / 10);
              this.memory[this.i + 2] = val % 10;
              break;
            }
            case 0x55:
              for (let k = 0; k <= x; k++) {
                this.memory[this.i + k] = this.v[k];
              }
              break;
            case 0x65:
              for (let k = 0; k <= x; k++) {
                this.v[k] = this.memory[this.i + k];
              }
              break;
          }
          break;
      }
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="chip8-workbench">
        <div class="c8-header">
          <div class="c8-title">CHIP-8 Virtual Machine & Debugger</div>
        </div>
        <div class="c8-layout-grid">
          <div class="c8-screen-container">
            <div class="c8-crt-frame">
              <canvas id="c8-screen-canvas" width="64" height="32" class="c8-screen"></canvas>
            </div>
            <div class="c8-controls-bar">
              <button class="c8-btn c8-btn-primary" id="c8-btn-run">Run / Pause</button>
              <button class="c8-btn" id="c8-btn-step">Step</button>
              <button class="c8-btn" id="c8-btn-reset">Reset</button>
              <select id="c8-rom-select" class="c8-btn">
                <option value="logo">Demo: Bouncing Logo</option>
                <option value="counter">Demo: Hex Counter</option>
                <option value="keypad_test">Demo: Keypad Tester</option>
              </select>
            </div>
            <div class="c8-keypad-panel">
              <div class="c8-panel-heading">16-Key Hex Keypad (1-4, Q-R, A-F, Z-V)</div>
              <div class="c8-keypad-grid" id="c8-keypad">
                ${['1','2','3','C','4','5','6','D','7','8','9','E','A','0','B','F'].map((k, idx) => {
                  const keyVal = parseInt(k, 16);
                  return `<button class="c8-key" data-key="${keyVal}">${k}</button>`;
                }).join('')}
              </div>
            </div>
          </div>
          <div class="c8-debugger-panel">
            <div class="c8-debug-card">
              <div class="c8-panel-heading">Instruction Disassembler</div>
              <div class="c8-disasm-view" id="c8-disasm">PC: 0x200 | CLS</div>
            </div>
            <div class="c8-debug-card">
              <div class="c8-panel-heading">Registers & Pointers</div>
              <div class="c8-registers-grid" id="c8-registers"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const vm = new Chip8VM();
    vm.loadROM(BUILTIN_ROMS['logo']);

    const canvas = container.querySelector('#c8-screen-canvas');
    const ctx = canvas.getContext('2d');
    const disasmEl = container.querySelector('#c8-disasm');
    const regGrid = container.querySelector('#c8-registers');
    const runBtn = container.querySelector('#c8-btn-run');
    const stepBtn = container.querySelector('#c8-btn-step');
    const resetBtn = container.querySelector('#c8-btn-reset');
    const romSelect = container.querySelector('#c8-rom-select');

    let isRunning = false;
    let animId = null;

    function renderScreen() {
      const imgData = ctx.createImageData(64, 32);
      for (let i = 0; i < 64 * 32; i++) {
        const val = vm.display[i];
        const pIdx = i * 4;
        if (val === 1) {
          imgData.data[pIdx] = 63;     // R
          imgData.data[pIdx + 1] = 185;// G
          imgData.data[pIdx + 2] = 80; // B
          imgData.data[pIdx + 3] = 255;
        } else {
          imgData.data[pIdx] = 4;
          imgData.data[pIdx + 1] = 13;
          imgData.data[pIdx + 2] = 6;
          imgData.data[pIdx + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    function updateDebugger() {
      const currentOpcode = (vm.memory[vm.pc] << 8) | vm.memory[vm.pc + 1];
      const disText = disassembleOpcode(currentOpcode);
      disasmEl.textContent = `[0x${vm.pc.toString(16).toUpperCase().padStart(3, '0')}] 0x${currentOpcode.toString(16).toUpperCase().padStart(4, '0')} -> ${disText}`;

      let regHtml = '';
      for (let k = 0; k < 16; k++) {
        regHtml += `<div class="c8-reg-item"><span>V${k.toString(16).toUpperCase()}:</span><span>0x${vm.v[k].toString(16).padStart(2, '0').toUpperCase()}</span></div>`;
      }
      regHtml += `<div class="c8-reg-item"><span>I:</span><span>0x${vm.i.toString(16).padStart(3, '0').toUpperCase()}</span></div>`;
      regHtml += `<div class="c8-reg-item"><span>SP:</span><span>${vm.sp}</span></div>`;
      regHtml += `<div class="c8-reg-item"><span>DT:</span><span>${vm.delayTimer}</span></div>`;
      regHtml += `<div class="c8-reg-item"><span>ST:</span><span>${vm.soundTimer}</span></div>`;
      regGrid.innerHTML = regHtml;
    }

    function loop() {
      if (isRunning) {
        // Execute 10 CPU cycles per 60Hz frame
        for (let c = 0; c < 10; c++) {
          vm.step();
        }
        vm.tickTimers();
        if (vm.drawFlag) {
          renderScreen();
          vm.drawFlag = false;
        }
        updateDebugger();
      }
      animId = requestAnimationFrame(loop);
    }

    runBtn.addEventListener('click', () => {
      isRunning = !isRunning;
      runBtn.textContent = isRunning ? 'Pause' : 'Run';
    });

    stepBtn.addEventListener('click', () => {
      vm.step();
      renderScreen();
      updateDebugger();
    });

    resetBtn.addEventListener('click', () => {
      vm.loadROM(BUILTIN_ROMS[romSelect.value]);
      renderScreen();
      updateDebugger();
    });

    romSelect.addEventListener('change', (e) => {
      vm.loadROM(BUILTIN_ROMS[e.target.value]);
      renderScreen();
      updateDebugger();
    });

    // Keypad binding
    container.querySelectorAll('.c8-key').forEach(btn => {
      const k = parseInt(btn.getAttribute('data-key'), 10);
      btn.addEventListener('mousedown', () => vm.setKey(k, true));
      btn.addEventListener('mouseup', () => vm.setKey(k, false));
    });

    renderScreen();
    updateDebugger();
    animId = requestAnimationFrame(loop);

    return {
      vm,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    CHIP8_FONTSET,
    BUILTIN_ROMS,
    disassembleOpcode,
    Chip8VM,
    initWorkbench
  };
});

/* Issue #4367: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4367() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4367 = escapeHtml;
})();
