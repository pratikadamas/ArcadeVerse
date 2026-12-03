const test = require('node:test');
const assert = require('node:assert');
const { ArenaHeap, Color, Presets } = require('../assets/js/garbage-collector-lab.js');

test('Tri-Color Mark & Sweep traverses transitive root graph', () => {
  const heap = new ArenaHeap(64);
  const r = heap.allocate(4, true);
  const a = heap.allocate(4, false);
  const b = heap.allocate(4, false);
  const unreachable = heap.allocate(4, false);

  heap.link(r.id, a.id);
  heap.link(a.id, b.id);

  heap.startMarkSweep();
  assert.strictEqual(heap.objects.get(r.id).color, Color.GREY);
  assert.strictEqual(heap.objects.get(a.id).color, Color.WHITE);

  while (heap.stepMark()) {
    // step through mark phases
  }

  // After marking completes, r, a, and b should be BLACK
  assert.strictEqual(heap.objects.get(r.id).color, Color.BLACK);
  assert.strictEqual(heap.objects.get(a.id).color, Color.BLACK);
  assert.strictEqual(heap.objects.get(b.id).color, Color.BLACK);
  assert.strictEqual(heap.objects.get(unreachable.id).color, Color.WHITE);

  const swept = heap.sweep();
  assert.deepStrictEqual(swept, [unreachable.id]);
  assert.strictEqual(heap.objects.has(unreachable.id), false);
});

test('Cyclic unreachable island is collected by Mark & Sweep but leaked by naive RefCount', () => {
  const heap = new ArenaHeap(64);
  Presets.cyclicIsland(heap);

  // Obj_1 is Root. Obj_2 and Obj_3 form a cycle linked from Obj_1.
  assert.strictEqual(heap.objects.get('Obj_2').refCount, 2); // from Obj_1 and Obj_3
  assert.strictEqual(heap.objects.get('Obj_3').refCount, 1); // from Obj_2

  // Cut root link to Obj_1
  heap.removeRoot('Obj_1');

  // Naive RefCounts for Obj_2 and Obj_3 remain >= 1 due to cyclic loop!
  assert.strictEqual(heap.objects.get('Obj_2').refCount, 2);
  assert.strictEqual(heap.objects.get('Obj_3').refCount, 1);

  // But Tri-Color Mark & Sweep collects ALL of them cleanly!
  const swept = heap.runFullMarkSweep();
  assert.strictEqual(swept.includes('Obj_1'), true);
  assert.strictEqual(swept.includes('Obj_2'), true);
  assert.strictEqual(swept.includes('Obj_3'), true);
  assert.strictEqual(heap.objects.size, 0);
});

test('Lisp-2 sliding compaction defragments holes and updates addresses', () => {
  const heap = new ArenaHeap(64);
  Presets.fragmentationStress(heap);

  // After stress preset, alternate objects were swept, creating fragmented holes
  const statsBefore = heap.getStats();
  assert.strictEqual(statsBefore.numHoles > 1, true);
  assert.strictEqual(statsBefore.fragmentation > 0, true);

  // Perform sliding compaction
  heap.compact();

  const statsAfter = heap.getStats();
  // All surviving objects packed contiguously from address 0
  const objs = Array.from(heap.objects.values()).sort((a, b) => a.address - b.address);
  assert.strictEqual(objs[0].address, 0);
  assert.strictEqual(objs[1].address, 4);
  assert.strictEqual(objs[2].address, 8);

  // Free list should now have exactly 1 consolidated block at end
  assert.strictEqual(statsAfter.numHoles, 1);
  assert.strictEqual(statsAfter.fragmentation, 0);
});
