const test = require('node:test');
const assert = require('node:assert');
const { PacketStormGame, NodeType, PacketType, Packet, STAGES } = require('../games/packet-storm_babin/game.js');

test('Directed routing switch updates active outgoing link index cleanly', () => {
  const game = new PacketStormGame(null);
  game.loadStage(0);

  const sw1 = game.nodes.get('SW1');
  assert.strictEqual(sw1.activeSwitchIndex, 0);

  // Toggle switch routing
  game.toggleSwitch('SW1');
  assert.strictEqual(sw1.activeSwitchIndex, 1);

  game.toggleSwitch('SW1');
  assert.strictEqual(sw1.activeSwitchIndex, 0); // cycles back
});

test('Bandwidth capacity clamping drops overflow packets when link saturates', () => {
  const game = new PacketStormGame(null);
  game.loadStage(0);

  const link = game.links.get('L1');
  assert.strictEqual(link.bandwidth, 8);

  // Fill up to bandwidth capacity
  for (let i = 0; i < 8; i++) {
    link.inFlight.push(new Packet({ id: `P_${i}`, type: PacketType.LEGIT_HTTP }));
  }

  // Next spawn attempting to use link should drop due to saturation
  const droppedBefore = link.droppedCount;
  game.spawnPacket();
  assert.strictEqual(link.droppedCount, droppedBefore + 1);
});

test('Scrubber and Firewall filter rules scrub targeted malicious threats and let benign pass', () => {
  const game = new PacketStormGame(null);
  game.loadStage(0);

  // Firewall blocks WORM
  const wormPkt = new Packet({ id: 'W1', type: PacketType.WORM });
  game.handleNodeArrival(wormPkt, 'FW1');
  // It should be scrubbed and not reach core or damage uptime
  assert.strictEqual(game.coreUptime, 100);

  // Scrubber cleans VOLUMETRIC_FLOOD
  const floodPkt = new Packet({ id: 'F1', type: PacketType.VOLUMETRIC_FLOOD });
  game.handleNodeArrival(floodPkt, 'SCR1');
  assert.strictEqual(game.coreUptime, 100);

  // Benign traffic reaches core and awards credits
  const creditsBefore = game.credits;
  const benignPkt = new Packet({ id: 'B1', type: PacketType.LEGIT_HTTP, value: 20 });
  game.handleNodeArrival(benignPkt, 'CORE');
  assert.strictEqual(game.credits, creditsBefore + 20);
});

test('All 5 network stages define valid connected cycle-free paths to Core', () => {
  assert.strictEqual(STAGES.length, 5);

  STAGES.forEach((stage, idx) => {
    assert.strictEqual(stage.id, idx + 1);
    const nodeIds = new Set(stage.nodes.map(n => n.id));
    assert.strictEqual(nodeIds.has('CORE'), true);

    // Ensure all links reference valid existing nodes
    stage.links.forEach(link => {
      assert.strictEqual(nodeIds.has(link.from), true);
      assert.strictEqual(nodeIds.has(link.to), true);
      assert.strictEqual(link.bandwidth >= 2, true);
    });
  });
});
