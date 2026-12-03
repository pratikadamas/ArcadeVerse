const test = require('node:test');
const assert = require('node:assert');
const { SchedulerEngine, Presets } = require('../assets/js/os-process-scheduler.js');

test('FCFS runs sequentially and computes correct Convoy Effect turnaround times', () => {
  const engine = new SchedulerEngine({ policy: 'FCFS' });
  engine.loadWorkload(Presets.convoyEffect);
  const metrics = engine.runUntilDone();

  assert.strictEqual(metrics.completed.length, 3);
  // P1: arrives 0, burst 24 -> completion 24, wait 0
  // P2: arrives 1, burst 3  -> completion 27, wait 27 - 1 - 3 = 23
  // P3: arrives 2, burst 3  -> completion 30, wait 30 - 2 - 3 = 25
  const p1 = metrics.completed.find(p => p.pid === 'P1');
  const p2 = metrics.completed.find(p => p.pid === 'P2');
  const p3 = metrics.completed.find(p => p.pid === 'P3');

  assert.strictEqual(p1.completion, 24);
  assert.strictEqual(p1.waiting, 0);
  assert.strictEqual(p2.completion, 27);
  assert.strictEqual(p2.waiting, 23);
  assert.strictEqual(p3.completion, 30);
  assert.strictEqual(p3.waiting, 25);

  assert.strictEqual(metrics.avgWaitingTime, (0 + 23 + 25) / 3);
});

test('SRTF preempts long process when shorter one arrives', () => {
  const engine = new SchedulerEngine({ policy: 'SRTF' });
  // P1 burst 8 arrives at 0. P2 burst 2 arrives at 1. P2 should preempt P1 immediately at tick 1.
  const workload = [
    { pid: 'P1', arrivalTime: 0, burstTime: 8 },
    { pid: 'P2', arrivalTime: 1, burstTime: 2 }
  ];
  engine.loadWorkload(workload);
  const metrics = engine.runUntilDone();

  const p2 = metrics.completed.find(p => p.pid === 'P2');
  const p1 = metrics.completed.find(p => p.pid === 'P1');

  // P2 finishes before P1
  assert.strictEqual(p2.completion, 3);
  assert.strictEqual(p1.completion, 10);
});

test('Round-Robin slices by quantum and rotates fairly', () => {
  const engine = new SchedulerEngine({ policy: 'RR', quantum: 2 });
  const workload = [
    { pid: 'P1', arrivalTime: 0, burstTime: 4 },
    { pid: 'P2', arrivalTime: 0, burstTime: 4 }
  ];
  engine.loadWorkload(workload);
  engine.runUntilDone();

  // Gantt sequence should be P1, P1, P2, P2, P1, P1, P2, P2
  const pids = engine.gantt.map(g => g.pid);
  assert.deepStrictEqual(pids, ['P1', 'P1', 'P2', 'P2', 'P1', 'P1', 'P2', 'P2']);
});

test('MLFQ demotes compute-bound tasks across priority queues and boosts with aging', () => {
  const engine = new SchedulerEngine({ policy: 'MLFQ', agingInterval: 8 });
  const workload = [
    { pid: 'P1', arrivalTime: 0, burstTime: 10 }
  ];
  engine.loadWorkload(workload);

  // Tick 0, 1: Q0 (time slice 2) -> Demotes to Q1
  engine.step();
  engine.step();
  const p1 = engine.processes[0];
  assert.strictEqual(p1.currentQueue, 1);

  // Tick 2..5: Q1 (time slice 4) -> Demotes to Q2 at tick 6
  for (let i = 0; i < 4; i++) engine.step();
  assert.strictEqual(p1.currentQueue, 2);

  // At tick 8, aging boost triggers and restores P1 back to Q0
  engine.step(); // tick 6
  engine.step(); // tick 7
  engine.step(); // tick 8 -> aging trigger
  assert.strictEqual(p1.currentQueue, 0);
});

test('Context switch penalty introduces CS ticks between process switches', () => {
  const engine = new SchedulerEngine({ policy: 'FCFS', contextSwitch: 1 });
  const workload = [
    { pid: 'P1', arrivalTime: 0, burstTime: 2 },
    { pid: 'P2', arrivalTime: 0, burstTime: 2 }
  ];
  engine.loadWorkload(workload);
  engine.runUntilDone();

  const csTicks = engine.gantt.filter(g => g.type === 'CS');
  assert.strictEqual(csTicks.length >= 1, true);
});
