const test = require('node:test');
const assert = require('node:assert');
const { TcpCongestionSimulator, TcpState } = require('../assets/js/tcp-congestion-lab.js');

test('Slow Start exponentially increases cwnd on cumulative ACKs', () => {
  const sim = new TcpCongestionSimulator({ mode: 'RENO', initialCwnd: 1, initialSsthresh: 8, rttTicks: 2 });
  // Step until initial packet traverses and gets ACKed
  for (let i = 0; i < 4; i++) sim.step();
  // With 1 ACK returned, cwnd should have grown from 1 to 2
  assert.strictEqual(sim.cwnd >= 2, true);
});

test('Congestion Avoidance switches to linear AIMD when cwnd >= ssthresh', () => {
  const sim = new TcpCongestionSimulator({ mode: 'RENO', initialCwnd: 8, initialSsthresh: 8, rttTicks: 2 });
  sim.state = TcpState.CONGESTION_AVOIDANCE;

  const startCwnd = sim.cwnd;
  // Step multiple ticks and inject ACKs
  sim.handleAckArrivalAtSender(1);
  // In CA, growth per ACK is 1 / cwnd
  assert.strictEqual(sim.cwnd > startCwnd, true);
  assert.strictEqual(sim.cwnd < startCwnd + 1, true); // Linear increase, not exponential
});

test('TCP Reno vs Tahoe 3-Duplicate ACK handling', () => {
  // Test Reno: cwnd halves to ssthresh + 3 in Fast Recovery
  const reno = new TcpCongestionSimulator({ mode: 'RENO', initialCwnd: 10, rttTicks: 10 });
  reno.sendBase = 0;
  reno.handleAckArrivalAtSender(0); // dup 1
  reno.handleAckArrivalAtSender(0); // dup 2
  reno.handleAckArrivalAtSender(0); // dup 3 -> Fast Retransmit!

  assert.strictEqual(reno.ssthresh, 5); // Math.floor(10 / 2)
  assert.strictEqual(reno.cwnd, 8); // ssthresh + 3 = 8
  assert.strictEqual(reno.state, TcpState.FAST_RECOVERY);

  // Test Tahoe: cwnd collapses to 1 MSS in Slow Start
  const tahoe = new TcpCongestionSimulator({ mode: 'TAHOE', initialCwnd: 10, rttTicks: 10 });
  tahoe.sendBase = 0;
  tahoe.handleAckArrivalAtSender(0); // dup 1
  tahoe.handleAckArrivalAtSender(0); // dup 2
  tahoe.handleAckArrivalAtSender(0); // dup 3 -> Fast Retransmit!

  assert.strictEqual(tahoe.ssthresh, 5);
  assert.strictEqual(tahoe.cwnd, 1);
  assert.strictEqual(tahoe.state, TcpState.SLOW_START);
});

test('Receiver buffers out-of-order packets and advances cumulatively upon hole fill', () => {
  const sim = new TcpCongestionSimulator();
  // Expecting pkt 0. Packets 1, 2 arrive out-of-order.
  sim.handlePacketArrivalAtReceiver({ seq: 1 });
  sim.handlePacketArrivalAtReceiver({ seq: 2 });
  assert.strictEqual(sim.rcvNxt, 0);
  assert.strictEqual(sim.receivedBuffer.has(1), true);
  assert.strictEqual(sim.receivedBuffer.has(2), true);

  // Packet 0 arrives (hole filled) -> advances all the way to 3!
  sim.handlePacketArrivalAtReceiver({ seq: 0 });
  assert.strictEqual(sim.rcvNxt, 3);
  assert.strictEqual(sim.receivedBuffer.size, 0);
});

test('RTO timeout triggers exponential backoff and resets cwnd to 1', () => {
  const sim = new TcpCongestionSimulator({ initialCwnd: 6, rttTicks: 2 });
  sim.nextSeqNum = 1;
  sim.unackedPackets.set(0, {
    packet: { seq: 0 },
    timestamp: 0,
    rto: 4
  });
  sim.tick = 5; // > rto
  sim.checkTimeouts();

  assert.strictEqual(sim.cwnd, 1);
  assert.strictEqual(sim.state, TcpState.SLOW_START);
});
