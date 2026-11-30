const test = require('node:test');
const assert = require('node:assert');
const { MemoryManagementUnit, testBeladyAnomaly } = require('../assets/js/virtual-memory-tlb.js');

test('Virtual Address translates correctly into VPN and Offset for 4KB pages', () => {
  const mmu = new MemoryManagementUnit({ pageSize: 4096 });
  const { vpn, offset } = mmu.translateAddress(0x2345);
  // 0x2345 = 9029. 9029 / 4096 = 2, offset = 9029 - 8192 = 837 (0x345)
  assert.strictEqual(vpn, 2);
  assert.strictEqual(offset, 0x345);
});

test('FIFO page replacement tracks fault counts correctly on standard reference string', () => {
  const mmu = new MemoryManagementUnit({ numFrames: 3, algorithm: 'FIFO', pageSize: 1 });
  // Ref: 7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1
  // Canonical textbook string with 3 frames gives 15 page faults
  const ref = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
  const stats = mmu.runReferenceString(ref);
  assert.strictEqual(stats.pageFaults, 15);
});

test('LRU page replacement tracks fault counts correctly on canonical string', () => {
  const mmu = new MemoryManagementUnit({ numFrames: 3, algorithm: 'LRU', pageSize: 1 });
  // Ref: 7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1
  // Canonical textbook string with 3 frames under LRU gives 12 page faults
  const ref = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
  const stats = mmu.runReferenceString(ref);
  assert.strictEqual(stats.pageFaults, 12);
});

test('Optimal algorithm achieves minimum page faults', () => {
  const mmu = new MemoryManagementUnit({ numFrames: 3, algorithm: 'OPTIMAL', pageSize: 1 });
  const ref = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
  const stats = mmu.runReferenceString(ref);
  // Optimal yields 9 page faults on this sequence
  assert.strictEqual(stats.pageFaults, 9);
});

test('Second-Chance Clock replacement inspects R-bit and advances hand', () => {
  const mmu = new MemoryManagementUnit({ numFrames: 3, algorithm: 'CLOCK', pageSize: 1 });
  const ref = [1, 2, 3, 1, 4];
  // 1: frame 0, R=1, hand=0
  // 2: frame 1, R=1, hand=0
  // 3: frame 2, R=1, hand=0
  // 1: Hit! frame 0 R=1
  // 4: Fault! Hand at 0: R was 1 -> R=0, hand->1: R was 1 -> R=0, hand->2: R was 1 -> R=0, hand->0: R is now 0 -> victim!
  mmu.runReferenceString(ref);
  assert.strictEqual(mmu.frames[0].vpn, 4);
});

test('Belady Anomaly Explorer confirms increased FIFO faults when adding frames (9 vs 10 faults)', () => {
  const result = testBeladyAnomaly([1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]);
  assert.strictEqual(result.frames3Faults, 9);
  assert.strictEqual(result.frames4Faults, 10);
  assert.strictEqual(result.hasAnomaly, true);
});

test('TLB invalidates cache on frame eviction maintaining coherence', () => {
  const mmu = new MemoryManagementUnit({ numFrames: 2, tlbSize: 2, algorithm: 'FIFO', pageSize: 1 });
  mmu.access(1);
  mmu.access(2);
  assert.strictEqual(mmu.lookupTLB(1) !== null, true);

  // Evicts page 1
  mmu.access(3);
  assert.strictEqual(mmu.lookupTLB(1), null);
});
