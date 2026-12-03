const test = require('node:test');
const assert = require('node:assert');
const { CircuitEngine, ComponentType, CircuitPresets } = require('../assets/js/sequential-circuit-lab.js');

test('D flip-flop samples D on rising clock edge and ignores level changes', () => {
  const engine = new CircuitEngine();
  const clk = engine.addComponent('CLK', ComponentType.CLOCK);
  const sw = engine.addComponent('SW_D', ComponentType.SWITCH);
  const dff = engine.addComponent('DFF', ComponentType.D_FLIPFLOP);

  engine.connect('CLK_clk', 'DFF_clk');
  engine.connect('SW_D_out', 'DFF_d');

  sw.state.value = 1;
  engine.stepCombinational();
  // Before clock pulse, Q is still 0
  assert.strictEqual(dff.state.q, 0);

  // Pulse clock -> rising edge latches D=1
  engine.pulseClock('CLK');
  assert.strictEqual(dff.state.q, 1);
  assert.strictEqual(dff.outputs[0].state, 1);
  assert.strictEqual(dff.outputs[1].state, 0); // !Q is 0

  // Change D to 0 without clock -> Q remains 1
  sw.state.value = 0;
  engine.stepCombinational();
  assert.strictEqual(dff.state.q, 1);

  // Pulse clock again -> Q becomes 0
  engine.pulseClock('CLK');
  assert.strictEqual(dff.state.q, 0);
});

test('JK flip-flop toggles output when J=1 and K=1 on clock pulse', () => {
  const engine = new CircuitEngine();
  const clk = engine.addComponent('CLK', ComponentType.CLOCK);
  const swJ = engine.addComponent('SW_J', ComponentType.SWITCH);
  const swK = engine.addComponent('SW_K', ComponentType.SWITCH);
  const jk = engine.addComponent('JK', ComponentType.JK_FLIPFLOP);

  engine.connect('CLK_clk', 'JK_clk');
  engine.connect('SW_J_out', 'JK_j');
  engine.connect('SW_K_out', 'JK_k');

  swJ.state.value = 1;
  swK.state.value = 1;
  engine.stepCombinational();

  assert.strictEqual(jk.state.q, 0);

  // Pulse 1: toggles 0 -> 1
  engine.pulseClock('CLK');
  assert.strictEqual(jk.state.q, 1);

  // Pulse 2: toggles 1 -> 0
  engine.pulseClock('CLK');
  assert.strictEqual(jk.state.q, 0);
});

test('4-bit binary counter counts up and rolls over from 15 to 0', () => {
  const engine = new CircuitEngine();
  const clk = engine.addComponent('CLK', ComponentType.CLOCK);
  const cnt = engine.addComponent('CNT', ComponentType.COUNTER_4BIT);

  engine.connect('CLK_clk', 'CNT_clk');

  for (let i = 1; i <= 16; i++) {
    engine.pulseClock('CLK');
    assert.strictEqual(cnt.state.count, i % 16);
  }
});

test('BCD to 7-Segment display decoder outputs correct segment masks', () => {
  const engine = new CircuitEngine();
  CircuitPresets.buildBcdDisplayCounter(engine);

  const disp = engine.components.get('DISP');

  // At count 0: segments a,b,c,d,e,f on, g off
  engine.stepCombinational();
  assert.deepStrictEqual(disp.state.segments, [1, 1, 1, 1, 1, 1, 0]);

  // Pulse clock to 1: count is 1 -> segments b, c on
  engine.pulseClock('CLK1');
  assert.deepStrictEqual(disp.state.segments, [0, 1, 1, 0, 0, 0, 0]);
});

test('Cyclic combinational loop terminates safely with cycle guard', () => {
  const engine = new CircuitEngine();
  const not1 = engine.addComponent('NOT1', ComponentType.NOT);
  const not2 = engine.addComponent('NOT2', ComponentType.NOT);

  // Inverter ring oscillator creates infinite combinational loop
  engine.connect('NOT1_out', 'NOT2_in');
  engine.connect('NOT2_out', 'NOT1_in');

  const settled = engine.stepCombinational();
  // Guard terminates iteration without hanging
  assert.strictEqual(settled, false);
});
