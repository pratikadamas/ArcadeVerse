/**
 * Garbage Collector Heap Graph & Compaction Lab
 * Tri-Color Mark-and-Sweep, Lisp-2 Sliding Compaction, and Cyclic Island Detection
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  const Color = {
    WHITE: 'WHITE', // Unvisited / Candidate for collection
    GREY: 'GREY',   // Reachable, but children uninspected (Worklist)
    BLACK: 'BLACK'  // Reachable and all children inspected
  };

  class HeapObject {
    constructor(id, size, address) {
      this.id = id;
      this.size = size;
      this.address = address; // starting cell index in contiguous heap
      this.pointers = []; // array of target object IDs
      this.color = Color.WHITE;
      this.refCount = 0; // naive reference counting
      this.forwardingAddress = null; // for sliding compaction
    }
  }

  class ArenaHeap {
    constructor(totalCells = 64) {
      this.totalCells = totalCells;
      this.objects = new Map(); // id -> HeapObject
      this.roots = new Set();   // set of root object IDs
      this.nextObjId = 1;

      // Tri-Color GC Phase State
      this.gcPhase = 'IDLE'; // 'IDLE', 'MARK', 'SWEEP', 'COMPACT'
      this.greyWorklist = [];
      this.freeList = [{ start: 0, size: totalCells }];
    }

    allocate(size, isRoot = false) {
      // First-fit allocation
      let allocStart = -1;
      let freeBlockIdx = -1;

      for (let i = 0; i < this.freeList.length; i++) {
        const block = this.freeList[i];
        if (block.size >= size) {
          allocStart = block.start;
          freeBlockIdx = i;
          break;
        }
      }

      if (allocStart === -1) {
        // Out of memory! Try GC first or fail
        return null;
      }

      const id = `Obj_${this.nextObjId++}`;
      const obj = new HeapObject(id, size, allocStart);
      this.objects.set(id, obj);

      // Adjust free list
      const block = this.freeList[freeBlockIdx];
      if (block.size === size) {
        this.freeList.splice(freeBlockIdx, 1);
      } else {
        block.start += size;
        block.size -= size;
      }

      if (isRoot) {
        this.addRoot(id);
      }

      return obj;
    }

    addRoot(id) {
      if (this.objects.has(id)) {
        this.roots.add(id);
        this.recalcRefCounts();
      }
    }

    removeRoot(id) {
      this.roots.delete(id);
      this.recalcRefCounts();
    }

    link(fromId, toId) {
      const from = this.objects.get(fromId);
      const to = this.objects.get(toId);
      if (from && to && !from.pointers.includes(toId)) {
        from.pointers.push(toId);
        this.recalcRefCounts();
      }
    }

    unlink(fromId, toId) {
      const from = this.objects.get(fromId);
      if (from) {
        from.pointers = from.pointers.filter(p => p !== toId);
        this.recalcRefCounts();
      }
    }

    recalcRefCounts() {
      // Recalculate naive reference counts (roots count as 1 ref)
      for (const obj of this.objects.values()) {
        obj.refCount = 0;
      }
      for (const rootId of this.roots) {
        const root = this.objects.get(rootId);
        if (root) root.refCount++;
      }
      for (const obj of this.objects.values()) {
        for (const targetId of obj.pointers) {
          const target = this.objects.get(targetId);
          if (target) target.refCount++;
        }
      }
    }

    // --- TRI-COLOR MARK & SWEEP ---
    startMarkSweep() {
      // 1. Reset all objects to WHITE
      for (const obj of this.objects.values()) {
        obj.color = Color.WHITE;
      }
      this.greyWorklist = [];

      // 2. Roots are colored GREY and pushed to worklist
      for (const rootId of this.roots) {
        const rootObj = this.objects.get(rootId);
        if (rootObj) {
          rootObj.color = Color.GREY;
          this.greyWorklist.push(rootObj);
        }
      }

      this.gcPhase = 'MARK';
    }

    stepMark() {
      if (this.greyWorklist.length === 0) {
        this.gcPhase = 'SWEEP';
        return false;
      }

      // Pop one object from grey worklist
      const obj = this.greyWorklist.shift();

      // Scan all children
      for (const childId of obj.pointers) {
        const child = this.objects.get(childId);
        if (child && child.color === Color.WHITE) {
          child.color = Color.GREY;
          this.greyWorklist.push(child);
        }
      }

      // Object is now BLACK
      obj.color = Color.BLACK;
      return true;
    }

    sweep() {
      const reclaimed = [];
      for (const [id, obj] of this.objects) {
        if (obj.color === Color.WHITE) {
          // Unreachable! Sweep and reclaim memory
          reclaimed.push(id);
          this.objects.delete(id);
        } else {
          // Reset surviving black objects back to white for next cycle
          obj.color = Color.WHITE;
        }
      }

      this.rebuildFreeList();
      this.recalcRefCounts();
      this.gcPhase = 'IDLE';
      return reclaimed;
    }

    runFullMarkSweep() {
      this.startMarkSweep();
      while (this.stepMark()) {
        // drain worklist
      }
      return this.sweep();
    }

    // --- LISP-2 SLIDING COMPACTION ---
    compact() {
      // Sort surviving live objects by physical address
      const liveObjects = Array.from(this.objects.values()).sort((a, b) => a.address - b.address);

      // Pass 1: Compute forwarding addresses
      let scanAddress = 0;
      for (const obj of liveObjects) {
        obj.forwardingAddress = scanAddress;
        scanAddress += obj.size;
      }

      // Pass 2: Update pointers
      for (const obj of liveObjects) {
        obj.pointers = obj.pointers.map(targetId => {
          // target remains same object ID, but target will slide
          return targetId;
        });
      }

      // Pass 3: Slide objects to forwarding addresses
      for (const obj of liveObjects) {
        obj.address = obj.forwardingAddress;
        obj.forwardingAddress = null;
      }

      this.rebuildFreeList();
      this.gcPhase = 'IDLE';
    }

    rebuildFreeList() {
      const liveIntervals = Array.from(this.objects.values())
        .map(o => ({ start: o.address, end: o.address + o.size }))
        .sort((a, b) => a.start - b.start);

      this.freeList = [];
      let cursor = 0;

      for (const interval of liveIntervals) {
        if (interval.start > cursor) {
          this.freeList.push({ start: cursor, size: interval.start - cursor });
        }
        cursor = Math.max(cursor, interval.end);
      }

      if (cursor < this.totalCells) {
        this.freeList.push({ start: cursor, size: this.totalCells - cursor });
      }
    }

    getStats() {
      const liveBytes = Array.from(this.objects.values()).reduce((acc, o) => acc + o.size, 0);
      const freeBytes = this.totalCells - liveBytes;
      const numHoles = this.freeList.length;
      const largestFreeBlock = this.freeList.reduce((max, b) => Math.max(max, b.size), 0);
      // Fragmentation index: 1 - (largest free block / total free bytes)
      const fragmentation = freeBytes > 0 ? (1 - largestFreeBlock / freeBytes) * 100 : 0;

      return {
        totalCells: this.totalCells,
        liveBytes,
        freeBytes,
        numObjects: this.objects.size,
        numHoles,
        largestFreeBlock,
        fragmentation: Math.max(0, fragmentation)
      };
    }
  }

  // --- PRESET TOPOLOGIES ---
  const Presets = {
    cyclicIsland(heap) {
      // Root -> A -> B -> C -> B (B and C form a cycle)
      // When Root drops A, B and C stay RefCount=1 (leaked in RefCount), but swept by Mark&Sweep!
      const a = heap.allocate(4, true);
      const b = heap.allocate(4, false);
      const c = heap.allocate(4, false);

      heap.link(a.id, b.id);
      heap.link(b.id, c.id);
      heap.link(c.id, b.id); // Cycle!
    },

    fragmentationStress(heap) {
      // Allocate 6 interleaved objects, then drop alternate ones to fragment free list
      const o1 = heap.allocate(4, true);
      const o2 = heap.allocate(4, true);
      const o3 = heap.allocate(4, true);
      const o4 = heap.allocate(4, true);
      const o5 = heap.allocate(4, true);
      const o6 = heap.allocate(4, true);

      // Unroot 2, 4, 6
      heap.removeRoot(o2.id);
      heap.removeRoot(o4.id);
      heap.removeRoot(o6.id);

      // Sweep to leave Swiss-cheese holes
      heap.runFullMarkSweep();
    }
  };

  const API = {
    Color,
    HeapObject,
    ArenaHeap,
    Presets
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.GarbageCollectorLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
