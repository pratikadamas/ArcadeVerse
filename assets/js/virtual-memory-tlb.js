/**
 * Virtual Memory TLB and Page Replacement Simulator
 * FIFO, LRU, Clock (Second Chance), and Optimal (Belady Oracle) Algorithms
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  class MemoryManagementUnit {
    constructor({
      pageSize = 4096, // 4KB default (offset bits: 12)
      numFrames = 3,
      tlbSize = 4,
      algorithm = 'FIFO' // 'FIFO', 'LRU', 'CLOCK', 'OPTIMAL'
    } = {}) {
      this.pageSize = pageSize;
      this.offsetBits = Math.round(Math.log2(pageSize));
      this.numFrames = numFrames;
      this.tlbSize = tlbSize;
      this.algorithm = algorithm;

      this.reset();
    }

    reset() {
      // TLB entries: { vpn, pfn, lastUsed, valid }
      this.tlb = [];

      // Physical Frames: array of { pfn, vpn, rBit, mBit, loadTime, lastUsed }
      this.frames = [];
      for (let i = 0; i < this.numFrames; i++) {
        this.frames.push({
          pfn: i,
          vpn: null,
          rBit: 0,
          mBit: 0,
          loadTime: -1,
          lastUsed: -1
        });
      }

      // Page Table: Map<vpn, { pfn, present, rBit, mBit }>
      this.pageTable = new Map();

      // Clock pointer hand
      this.clockHand = 0;

      // Stats
      this.currentTick = 0;
      this.tlbHits = 0;
      this.tlbMisses = 0;
      this.pageHits = 0;
      this.pageFaults = 0;

      // Execution trace log
      this.traceLog = [];
    }

    // Split virtual address into VPN and Offset
    translateAddress(vaddr) {
      const vpn = Math.floor(vaddr / this.pageSize);
      const offset = vaddr % this.pageSize;
      return { vpn, offset };
    }

    lookupTLB(vpn) {
      const entry = this.tlb.find(e => e.valid && e.vpn === vpn);
      if (entry) {
        entry.lastUsed = this.currentTick;
        return entry.pfn;
      }
      return null;
    }

    updateTLB(vpn, pfn) {
      if (this.tlbSize <= 0) return;
      // If already present, refresh
      const existing = this.tlb.find(e => e.valid && e.vpn === vpn);
      if (existing) {
        existing.pfn = pfn;
        existing.lastUsed = this.currentTick;
        return;
      }

      // If TLB has capacity, append
      if (this.tlb.length < this.tlbSize) {
        this.tlb.push({ vpn, pfn, lastUsed: this.currentTick, valid: true });
        return;
      }

      // Evict LRU from TLB
      let lruIdx = 0;
      let minUsed = Infinity;
      for (let i = 0; i < this.tlb.length; i++) {
        if (this.tlb[i].lastUsed < minUsed) {
          minUsed = this.tlb[i].lastUsed;
          lruIdx = i;
        }
      }
      this.tlb[lruIdx] = { vpn, pfn, lastUsed: this.currentTick, valid: true };
    }

    invalidateTLB(vpn) {
      for (const entry of this.tlb) {
        if (entry.valid && entry.vpn === vpn) {
          entry.valid = false;
        }
      }
    }

    access(vaddr, isWrite = false, futureStream = []) {
      const { vpn, offset } = typeof vaddr === 'number' ? this.translateAddress(vaddr) : { vpn: vaddr, offset: 0 };
      this.currentTick++;

      let tlbHit = false;
      let pageFault = false;
      let evictedVpn = null;

      // 1. TLB Lookup
      let pfn = this.lookupTLB(vpn);
      if (pfn !== null) {
        this.tlbHits++;
        tlbHit = true;
      } else {
        this.tlbMisses++;
      }

      // 2. Page Table / RAM Lookup
      const frame = this.frames.find(f => f.vpn === vpn);
      if (frame) {
        this.pageHits++;
        pfn = frame.pfn;
        frame.rBit = 1;
        if (isWrite) frame.mBit = 1;
        frame.lastUsed = this.currentTick;
      } else {
        // Page Fault!
        this.pageFaults++;
        pageFault = true;

        // Find frame or evict
        const emptyFrame = this.frames.find(f => f.vpn === null);
        let targetFrame;

        if (emptyFrame) {
          targetFrame = emptyFrame;
        } else {
          // Evict based on algorithm
          targetFrame = this.evictFrame(futureStream);
          evictedVpn = targetFrame.vpn;
          // Invalidate TLB entry for evicted page
          this.invalidateTLB(evictedVpn);
          // Invalidate Page Table
          this.pageTable.delete(evictedVpn);
        }

        // Load new page into frame
        targetFrame.vpn = vpn;
        targetFrame.loadTime = this.currentTick;
        targetFrame.lastUsed = this.currentTick;
        targetFrame.rBit = 1;
        targetFrame.mBit = isWrite ? 1 : 0;
        pfn = targetFrame.pfn;

        // Update Page Table
        this.pageTable.set(vpn, {
          pfn: pfn,
          present: true,
          rBit: 1,
          mBit: isWrite ? 1 : 0
        });
      }

      // 3. Update TLB with active mapping
      this.updateTLB(vpn, pfn);

      const paddr = pfn * this.pageSize + offset;
      const logEntry = {
        tick: this.currentTick,
        vaddr,
        vpn,
        offset,
        paddr,
        pfn,
        tlbHit,
        pageFault,
        evictedVpn,
        algorithm: this.algorithm
      };
      this.traceLog.push(logEntry);
      return logEntry;
    }

    evictFrame(futureStream = []) {
      switch (this.algorithm) {
        case 'FIFO': {
          // Frame loaded earliest
          let earliest = this.frames[0];
          for (let i = 1; i < this.frames.length; i++) {
            if (this.frames[i].loadTime < earliest.loadTime) {
              earliest = this.frames[i];
            }
          }
          return earliest;
        }

        case 'LRU': {
          // Frame accessed least recently
          let leastRecent = this.frames[0];
          for (let i = 1; i < this.frames.length; i++) {
            if (this.frames[i].lastUsed < leastRecent.lastUsed) {
              leastRecent = this.frames[i];
            }
          }
          return leastRecent;
        }

        case 'CLOCK': {
          // Second-Chance Circular Clock
          const n = this.frames.length;
          while (true) {
            const frame = this.frames[this.clockHand];
            if (frame.rBit === 0) {
              // Victim found!
              this.clockHand = (this.clockHand + 1) % n;
              return frame;
            }
            // Clear reference bit and advance hand
            frame.rBit = 0;
            this.clockHand = (this.clockHand + 1) % n;
          }
        }

        case 'OPTIMAL': {
          // Lookahead oracle: evict page that will not be used for the longest time
          let victimFrame = null;
          let maxNextUse = -1;

          for (const frame of this.frames) {
            let nextUse = Infinity;
            for (let i = 0; i < futureStream.length; i++) {
              const req = futureStream[i];
              const reqVpn = typeof req === 'number' ? Math.floor(req / this.pageSize) : req;
              if (reqVpn === frame.vpn) {
                nextUse = i;
                break;
              }
            }
            if (nextUse > maxNextUse) {
              maxNextUse = nextUse;
              victimFrame = frame;
            }
          }
          return victimFrame || this.frames[0];
        }

        default:
          return this.frames[0];
      }
    }

    runReferenceString(refString) {
      this.reset();
      for (let i = 0; i < refString.length; i++) {
        const item = refString[i];
        const future = refString.slice(i + 1);
        this.access(item, false, future);
      }
      return {
        totalAccesses: refString.length,
        pageFaults: this.pageFaults,
        pageHits: this.pageHits,
        faultRate: this.pageFaults / refString.length,
        tlbHits: this.tlbHits,
        tlbMisses: this.tlbMisses
      };
    }
  }

  // Helper to test Belady's Anomaly
  function testBeladyAnomaly(refString = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]) {
    const mmu3 = new MemoryManagementUnit({ numFrames: 3, algorithm: 'FIFO', pageSize: 1 });
    const res3 = mmu3.runReferenceString(refString);

    const mmu4 = new MemoryManagementUnit({ numFrames: 4, algorithm: 'FIFO', pageSize: 1 });
    const res4 = mmu4.runReferenceString(refString);

    return {
      frames3Faults: res3.pageFaults,
      frames4Faults: res4.pageFaults,
      hasAnomaly: res4.pageFaults > res3.pageFaults
    };
  }

  // --- CANVAS VISUALIZER ---
  class MMUCanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
    }

    render(mmu) {
      if (!this.ctx || !mmu) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Draw Physical RAM Frames
      const frames = mmu.frames;
      const frameW = 60;
      const frameH = 80;
      const startX = 40;
      const startY = 40;

      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PHYSICAL RAM FRAMES', startX, 26);

      frames.forEach((f, i) => {
        const x = startX + i * (frameW + 16);
        ctx.strokeStyle = f.vpn !== null ? '#38bdf8' : '#334155';
        ctx.lineWidth = 2;
        ctx.fillStyle = f.vpn !== null ? '#1e293b' : '#090d16';
        ctx.fillRect(x, startY, frameW, frameH);
        ctx.strokeRect(x, startY, frameW, frameH);

        // Frame ID
        ctx.fillStyle = '#64748b';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`F${f.pfn}`, x + frameW / 2, startY + 16);

        // VPN inside frame
        ctx.fillStyle = '#38bdf8';
        ctx.font = '14px monospace';
        ctx.fillText(f.vpn !== null ? `P:${f.vpn}` : 'EMPTY', x + frameW / 2, startY + 44);

        // R/M bits
        if (f.vpn !== null) {
          ctx.fillStyle = '#10b981';
          ctx.font = '9px monospace';
          ctx.fillText(`R:${f.rBit} M:${f.mBit}`, x + frameW / 2, startY + 68);
        }

        // Clock Hand indicator
        if (mmu.algorithm === 'CLOCK' && mmu.clockHand === i) {
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(x + frameW / 2, startY + frameH + 6);
          ctx.lineTo(x + frameW / 2 - 6, startY + frameH + 16);
          ctx.lineTo(x + frameW / 2 + 6, startY + frameH + 16);
          ctx.fill();
        }
      });
    }
  }

  const API = {
    MemoryManagementUnit,
    testBeladyAnomaly,
    MMUCanvasRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.VirtualMemoryTLB = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
