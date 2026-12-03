/**
 * Sequential Digital Circuit Lab Engine
 * Event-Driven Logic Simulator with Edge-Triggered Flip-Flops and 7-Segment Display
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  const ComponentType = {
    SWITCH: 'SWITCH',
    CLOCK: 'CLOCK',
    AND: 'AND',
    OR: 'OR',
    XOR: 'XOR',
    NAND: 'NAND',
    NOR: 'NOR',
    NOT: 'NOT',
    D_FLIPFLOP: 'D_FLIPFLOP',
    JK_FLIPFLOP: 'JK_FLIPFLOP',
    T_FLIPFLOP: 'T_FLIPFLOP',
    COUNTER_4BIT: 'COUNTER_4BIT',
    DISPLAY_7SEG: 'DISPLAY_7SEG',
    LED_PROBE: 'LED_PROBE'
  };

  class Pin {
    constructor(id, name, isInput, parent) {
      this.id = id;
      this.name = name;
      this.isInput = isInput;
      this.parent = parent;
      this.state = 0; // 0 or 1
      this.connections = []; // list of target Pins or source Pins
    }
  }

  class CircuitComponent {
    constructor(id, type, x = 0, y = 0) {
      this.id = id;
      this.type = type;
      this.x = x;
      this.y = y;
      this.inputs = [];
      this.outputs = [];
      this.state = {};
      this.initPins();
    }

    initPins() {
      switch (this.type) {
        case ComponentType.SWITCH:
          this.outputs.push(new Pin(`${this.id}_out`, 'OUT', false, this));
          this.state.value = 0;
          break;

        case ComponentType.CLOCK:
          this.outputs.push(new Pin(`${this.id}_clk`, 'CLK', false, this));
          this.state.value = 0;
          this.state.prevValue = 0;
          break;

        case ComponentType.NOT:
          this.inputs.push(new Pin(`${this.id}_in`, 'IN', true, this));
          this.outputs.push(new Pin(`${this.id}_out`, 'OUT', false, this));
          break;

        case ComponentType.AND:
        case ComponentType.OR:
        case ComponentType.XOR:
        case ComponentType.NAND:
        case ComponentType.NOR:
          this.inputs.push(new Pin(`${this.id}_in0`, 'A', true, this));
          this.inputs.push(new Pin(`${this.id}_in1`, 'B', true, this));
          this.outputs.push(new Pin(`${this.id}_out`, 'OUT', false, this));
          break;

        case ComponentType.D_FLIPFLOP:
          this.inputs.push(new Pin(`${this.id}_d`, 'D', true, this));
          this.inputs.push(new Pin(`${this.id}_clk`, 'CLK', true, this));
          this.outputs.push(new Pin(`${this.id}_q`, 'Q', false, this));
          this.outputs.push(new Pin(`${this.id}_qn`, '!Q', false, this));
          this.state.q = 0;
          this.state.prevClk = 0;
          break;

        case ComponentType.JK_FLIPFLOP:
          this.inputs.push(new Pin(`${this.id}_j`, 'J', true, this));
          this.inputs.push(new Pin(`${this.id}_clk`, 'CLK', true, this));
          this.inputs.push(new Pin(`${this.id}_k`, 'K', true, this));
          this.outputs.push(new Pin(`${this.id}_q`, 'Q', false, this));
          this.outputs.push(new Pin(`${this.id}_qn`, '!Q', false, this));
          this.state.q = 0;
          this.state.prevClk = 0;
          break;

        case ComponentType.T_FLIPFLOP:
          this.inputs.push(new Pin(`${this.id}_t`, 'T', true, this));
          this.inputs.push(new Pin(`${this.id}_clk`, 'CLK', true, this));
          this.outputs.push(new Pin(`${this.id}_q`, 'Q', false, this));
          this.outputs.push(new Pin(`${this.id}_qn`, '!Q', false, this));
          this.state.q = 0;
          this.state.prevClk = 0;
          break;

        case ComponentType.COUNTER_4BIT:
          this.inputs.push(new Pin(`${this.id}_clk`, 'CLK', true, this));
          this.inputs.push(new Pin(`${this.id}_rst`, 'RST', true, this));
          this.outputs.push(new Pin(`${this.id}_q0`, 'Q0', false, this));
          this.outputs.push(new Pin(`${this.id}_q1`, 'Q1', false, this));
          this.outputs.push(new Pin(`${this.id}_q2`, 'Q2', false, this));
          this.outputs.push(new Pin(`${this.id}_q3`, 'Q3', false, this));
          this.state.count = 0;
          this.state.prevClk = 0;
          break;

        case ComponentType.DISPLAY_7SEG:
          // Inputs: A, B, C, D (BCD bits)
          this.inputs.push(new Pin(`${this.id}_a`, 'A', true, this));
          this.inputs.push(new Pin(`${this.id}_b`, 'B', true, this));
          this.inputs.push(new Pin(`${this.id}_c`, 'C', true, this));
          this.inputs.push(new Pin(`${this.id}_d`, 'D', true, this));
          this.state.segments = [0, 0, 0, 0, 0, 0, 0]; // a, b, c, d, e, f, g
          break;

        case ComponentType.LED_PROBE:
          this.inputs.push(new Pin(`${this.id}_in`, 'IN', true, this));
          this.state.value = 0;
          break;
      }
    }

    evalCombinational() {
      switch (this.type) {
        case ComponentType.SWITCH:
          this.outputs[0].state = this.state.value ? 1 : 0;
          break;

        case ComponentType.CLOCK:
          this.outputs[0].state = this.state.value ? 1 : 0;
          break;

        case ComponentType.NOT:
          this.outputs[0].state = this.inputs[0].state ? 0 : 1;
          break;

        case ComponentType.AND:
          this.outputs[0].state = this.inputs[0].state && this.inputs[1].state ? 1 : 0;
          break;

        case ComponentType.OR:
          this.outputs[0].state = this.inputs[0].state || this.inputs[1].state ? 1 : 0;
          break;

        case ComponentType.XOR:
          this.outputs[0].state = this.inputs[0].state ^ this.inputs[1].state ? 1 : 0;
          break;

        case ComponentType.NAND:
          this.outputs[0].state = !(this.inputs[0].state && this.inputs[1].state) ? 1 : 0;
          break;

        case ComponentType.NOR:
          this.outputs[0].state = !(this.inputs[0].state || this.inputs[1].state) ? 1 : 0;
          break;

        case ComponentType.D_FLIPFLOP:
        case ComponentType.JK_FLIPFLOP:
        case ComponentType.T_FLIPFLOP:
          // Level outputs mirror internal state
          this.outputs[0].state = this.state.q ? 1 : 0;
          this.outputs[1].state = this.state.q ? 0 : 1;
          break;

        case ComponentType.COUNTER_4BIT:
          this.outputs[0].state = (this.state.count & 1) ? 1 : 0;
          this.outputs[1].state = (this.state.count & 2) ? 1 : 0;
          this.outputs[2].state = (this.state.count & 4) ? 1 : 0;
          this.outputs[3].state = (this.state.count & 8) ? 1 : 0;
          break;

        case ComponentType.DISPLAY_7SEG: {
          const val = (this.inputs[0].state ? 1 : 0) |
                      (this.inputs[1].state ? 2 : 0) |
                      (this.inputs[2].state ? 4 : 0) |
                      (this.inputs[3].state ? 8 : 0);
          this.state.segments = this.decodeBCD(val);
          break;
        }

        case ComponentType.LED_PROBE:
          this.state.value = this.inputs[0].state ? 1 : 0;
          break;
      }
    }

    evalClockEdge() {
      switch (this.type) {
        case ComponentType.D_FLIPFLOP: {
          const clk = this.inputs[1].state ? 1 : 0;
          const risingEdge = clk === 1 && this.state.prevClk === 0;
          if (risingEdge) {
            this.state.q = this.inputs[0].state ? 1 : 0;
          }
          this.state.prevClk = clk;
          this.outputs[0].state = this.state.q ? 1 : 0;
          this.outputs[1].state = this.state.q ? 0 : 1;
          break;
        }

        case ComponentType.JK_FLIPFLOP: {
          const clk = this.inputs[1].state ? 1 : 0;
          const risingEdge = clk === 1 && this.state.prevClk === 0;
          if (risingEdge) {
            const j = this.inputs[0].state ? 1 : 0;
            const k = this.inputs[2].state ? 1 : 0;
            if (j === 0 && k === 0) {
              // No change
            } else if (j === 0 && k === 1) {
              this.state.q = 0; // Reset
            } else if (j === 1 && k === 0) {
              this.state.q = 1; // Set
            } else if (j === 1 && k === 1) {
              this.state.q = this.state.q ? 0 : 1; // Toggle
            }
          }
          this.state.prevClk = clk;
          this.outputs[0].state = this.state.q ? 1 : 0;
          this.outputs[1].state = this.state.q ? 0 : 1;
          break;
        }

        case ComponentType.T_FLIPFLOP: {
          const clk = this.inputs[1].state ? 1 : 0;
          const risingEdge = clk === 1 && this.state.prevClk === 0;
          if (risingEdge) {
            const t = this.inputs[0].state ? 1 : 0;
            if (t) {
              this.state.q = this.state.q ? 0 : 1;
            }
          }
          this.state.prevClk = clk;
          this.outputs[0].state = this.state.q ? 1 : 0;
          this.outputs[1].state = this.state.q ? 0 : 1;
          break;
        }

        case ComponentType.COUNTER_4BIT: {
          const rst = this.inputs[1].state ? 1 : 0;
          if (rst) {
            this.state.count = 0;
          } else {
            const clk = this.inputs[0].state ? 1 : 0;
            const risingEdge = clk === 1 && this.state.prevClk === 0;
            if (risingEdge) {
              this.state.count = (this.state.count + 1) % 16;
            }
            this.state.prevClk = clk;
          }
          this.outputs[0].state = (this.state.count & 1) ? 1 : 0;
          this.outputs[1].state = (this.state.count & 2) ? 1 : 0;
          this.outputs[2].state = (this.state.count & 4) ? 1 : 0;
          this.outputs[3].state = (this.state.count & 8) ? 1 : 0;
          break;
        }
      }
    }

    decodeBCD(val) {
      // 7-segment encoding: a, b, c, d, e, f, g
      const map = {
        0: [1, 1, 1, 1, 1, 1, 0],
        1: [0, 1, 1, 0, 0, 0, 0],
        2: [1, 1, 0, 1, 1, 0, 1],
        3: [1, 1, 1, 1, 0, 0, 1],
        4: [0, 1, 1, 0, 0, 1, 1],
        5: [1, 0, 1, 1, 0, 1, 1],
        6: [1, 0, 1, 1, 1, 1, 1],
        7: [1, 1, 1, 0, 0, 0, 0],
        8: [1, 1, 1, 1, 1, 1, 1],
        9: [1, 1, 1, 1, 0, 1, 1],
        10: [1, 1, 1, 0, 1, 1, 1], // A
        11: [0, 0, 1, 1, 1, 1, 1], // b
        12: [1, 0, 0, 1, 1, 1, 0], // C
        13: [0, 1, 1, 1, 1, 0, 1], // d
        14: [1, 0, 0, 1, 1, 1, 1], // E
        15: [1, 0, 0, 0, 1, 1, 1]  // F
      };
      return map[val % 16] || [0, 0, 0, 0, 0, 0, 0];
    }
  }

  class CircuitEngine {
    constructor() {
      this.components = new Map();
      this.wires = []; // { fromPin, toPin }
      this.maxDeltaSteps = 50; // loop guard
      this.tick = 0;
      this.waveformHistory = []; // { tick, signals: { [pinId]: 0|1 } }
    }

    addComponent(id, type, x = 0, y = 0) {
      const comp = new CircuitComponent(id, type, x, y);
      this.components.set(id, comp);
      return comp;
    }

    connect(fromPinId, toPinId) {
      const fromPin = this.findPin(fromPinId);
      const toPin = this.findPin(toPinId);
      if (!fromPin || !toPin) {
        throw new Error(`Invalid connection: ${fromPinId} -> ${toPinId}`);
      }
      this.wires.push({ fromPin, toPin });
      fromPin.connections.push(toPin);
      toPin.connections.push(fromPin);
    }

    findPin(pinId) {
      for (const comp of this.components.values()) {
        for (const p of comp.inputs) {
          if (p.id === pinId) return p;
        }
        for (const p of comp.outputs) {
          if (p.id === pinId) return p;
        }
      }
      return null;
    }

    stepCombinational() {
      // Propagate signals along wires
      let changed = false;
      let stepCount = 0;

      do {
        changed = false;
        stepCount++;

        // Wire propagation
        for (const wire of this.wires) {
          if (wire.toPin.state !== wire.fromPin.state) {
            wire.toPin.state = wire.fromPin.state;
            changed = true;
          }
        }

        // Component evaluation
        for (const comp of this.components.values()) {
          const oldOuts = comp.outputs.map(p => p.state);
          comp.evalCombinational();
          for (let i = 0; i < comp.outputs.length; i++) {
            if (comp.outputs[i].state !== oldOuts[i]) {
              changed = true;
            }
          }
        }
      } while (changed && stepCount < this.maxDeltaSteps);

      return stepCount < this.maxDeltaSteps; // True if settled, False if cyclic loop cap reached
    }

    pulseClock(clockCompId) {
      const clk = this.components.get(clockCompId);
      if (!clk) return;

      this.tick++;

      // 1. Clock goes HIGH
      clk.state.value = 1;
      this.stepCombinational();

      // Trigger sequential clocked elements on rising edge
      for (const comp of this.components.values()) {
        comp.evalClockEdge();
      }
      this.stepCombinational();

      // Record Waveforms at high state
      this.recordWaveforms();

      // 2. Clock goes LOW
      clk.state.value = 0;
      this.stepCombinational();

      for (const comp of this.components.values()) {
        comp.evalClockEdge();
      }
      this.stepCombinational();
    }

    recordWaveforms() {
      const snap = { tick: this.tick, signals: {} };
      for (const comp of this.components.values()) {
        for (const p of comp.outputs) {
          snap.signals[p.id] = p.state;
        }
      }
      this.waveformHistory.push(snap);
      if (this.waveformHistory.length > 50) {
        this.waveformHistory.shift();
      }
    }
  }

  // --- PRESET CIRCUITS ---
  const CircuitPresets = {
    buildRippleCounter(engine) {
      const clk = engine.addComponent('CLK1', ComponentType.CLOCK, 40, 100);
      const ff0 = engine.addComponent('FF0', ComponentType.T_FLIPFLOP, 120, 100);
      const ff1 = engine.addComponent('FF1', ComponentType.T_FLIPFLOP, 220, 100);
      const high = engine.addComponent('SW_HIGH', ComponentType.SWITCH, 40, 40);
      high.state.value = 1;

      engine.connect('SW_HIGH_out', 'FF0_t');
      engine.connect('SW_HIGH_out', 'FF1_t');
      engine.connect('CLK1_clk', 'FF0_clk');
      // In ripple counter, Q0 clocks next flip-flop
      engine.connect('FF0_qn', 'FF1_clk');
    },

    buildBcdDisplayCounter(engine) {
      const clk = engine.addComponent('CLK1', ComponentType.CLOCK, 40, 100);
      const cnt = engine.addComponent('CNT', ComponentType.COUNTER_4BIT, 140, 100);
      const disp = engine.addComponent('DISP', ComponentType.DISPLAY_7SEG, 280, 100);

      engine.connect('CLK1_clk', 'CNT_clk');
      engine.connect('CNT_q0', 'DISP_a');
      engine.connect('CNT_q1', 'DISP_b');
      engine.connect('CNT_q2', 'DISP_c');
      engine.connect('CNT_q3', 'DISP_d');
    }
  };

  const API = {
    ComponentType,
    CircuitComponent,
    CircuitEngine,
    CircuitPresets
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.SequentialCircuitLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
