/**
 * OS Process Scheduler Simulator
 * FCFS, SRTF, Round-Robin, and 3-Tier MLFQ with Context Switching & Gantt Chart
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  const ProcessState = {
    NEW: 'NEW',
    READY: 'READY',
    RUNNING: 'RUNNING',
    BLOCKED: 'BLOCKED',
    TERMINATED: 'TERMINATED'
  };

  class Process {
    constructor({ pid, arrivalTime, burstTime, priority = 0, ioStart = -1, ioDuration = 0 }) {
      this.pid = pid;
      this.arrivalTime = arrivalTime;
      this.burstTime = burstTime;
      this.remainingTime = burstTime;
      this.priority = priority;
      this.ioStart = ioStart; // relative to CPU execution time
      this.ioDuration = ioDuration;
      this.ioRemaining = ioDuration;

      this.state = ProcessState.NEW;
      this.startTime = -1;
      this.completionTime = -1;
      this.waitingTime = 0;
      this.turnaroundTime = 0;
      this.responseTime = -1;

      // MLFQ tracking
      this.currentQueue = 0; // 0 (highest, Q=2), 1 (medium, Q=4), 2 (FCFS)
      this.timeInCurrentSlice = 0;
      this.lastActiveTime = arrivalTime;
    }

    clone() {
      return new Process({
        pid: this.pid,
        arrivalTime: this.arrivalTime,
        burstTime: this.burstTime,
        priority: this.priority,
        ioStart: this.ioStart,
        ioDuration: this.ioDuration
      });
    }
  }

  class SchedulerEngine {
    constructor({ policy = 'FCFS', quantum = 2, contextSwitch = 0, agingInterval = 10 } = {}) {
      this.policy = policy; // 'FCFS', 'SRTF', 'RR', 'MLFQ'
      this.quantum = quantum;
      this.contextSwitch = contextSwitch;
      this.agingInterval = agingInterval;

      this.currentTime = 0;
      this.processes = [];
      this.readyQueue = [];
      this.blockedQueue = [];
      this.mlfqQueues = [[], [], []]; // Priority 0, 1, 2
      this.runningProcess = null;
      this.gantt = []; // { time, pid, type: 'RUN' | 'CS' | 'IDLE' }
      this.csRemaining = 0;
      this.nextProcessToRun = null;
      this.completed = [];
    }

    loadWorkload(workload) {
      this.processes = workload.map(p => (p instanceof Process ? p.clone() : new Process(p)));
      this.currentTime = 0;
      this.readyQueue = [];
      this.blockedQueue = [];
      this.mlfqQueues = [[], [], []];
      this.runningProcess = null;
      this.gantt = [];
      this.csRemaining = 0;
      this.nextProcessToRun = null;
      this.completed = [];
    }

    step() {
      if (this.isDone()) return false;

      // 1. Move newly arrived processes to READY
      for (const p of this.processes) {
        if (p.state === ProcessState.NEW && p.arrivalTime <= this.currentTime) {
          p.state = ProcessState.READY;
          if (this.policy === 'MLFQ') {
            p.currentQueue = 0;
            p.timeInCurrentSlice = 0;
            this.mlfqQueues[0].push(p);
          } else {
            this.readyQueue.push(p);
          }
        }
      }

      // 2. Handle I/O in Blocked Queue
      const unblocked = [];
      for (let i = this.blockedQueue.length - 1; i >= 0; i--) {
        const bp = this.blockedQueue[i];
        bp.ioRemaining--;
        if (bp.ioRemaining <= 0) {
          bp.state = ProcessState.READY;
          this.blockedQueue.splice(i, 1);
          unblocked.push(bp);
        }
      }
      for (const bp of unblocked) {
        if (this.policy === 'MLFQ') {
          this.mlfqQueues[bp.currentQueue].push(bp);
        } else {
          this.readyQueue.push(bp);
        }
      }

      // 3. Handle MLFQ Anti-Starvation Aging
      if (this.policy === 'MLFQ' && this.agingInterval > 0 && this.currentTime > 0 && this.currentTime % this.agingInterval === 0) {
        // Boost running process as well if it was demoted
        if (this.runningProcess && this.runningProcess.currentQueue > 0) {
          this.runningProcess.currentQueue = 0;
          this.runningProcess.timeInCurrentSlice = 0;
        }
        // Boost from Q2 to Q0 and Q1 to Q0
        for (let q = 1; q <= 2; q++) {
          while (this.mlfqQueues[q].length > 0) {
            const p = this.mlfqQueues[q].shift();
            p.currentQueue = 0;
            p.timeInCurrentSlice = 0;
            this.mlfqQueues[0].push(p);
          }
        }
      }

      // 4. Handle Context Switch latency
      if (this.csRemaining > 0) {
        this.gantt.push({ time: this.currentTime, pid: 'CS', type: 'CS' });
        this.csRemaining--;
        if (this.csRemaining === 0) {
          this.runningProcess = this.nextProcessToRun;
          this.nextProcessToRun = null;
          if (this.runningProcess) {
            this.runningProcess.state = ProcessState.RUNNING;
            if (this.runningProcess.responseTime === -1) {
              this.runningProcess.responseTime = this.currentTime - this.runningProcess.arrivalTime;
            }
          }
        }
        this.accumulateWaitTime();
        this.currentTime++;
        return true;
      }

      // 5. Select Next Process based on policy
      const selected = this.selectNextProcess();

      // Check if context switch needed
      if (selected !== this.runningProcess) {
        if (this.runningProcess && this.runningProcess.state === ProcessState.RUNNING) {
          this.runningProcess.state = ProcessState.READY;
          this.requeuePreempted(this.runningProcess);
          this.runningProcess = null;
        }

        if (this.contextSwitch > 0 && selected) {
          this.nextProcessToRun = selected;
          this.csRemaining = this.contextSwitch;
          this.gantt.push({ time: this.currentTime, pid: 'CS', type: 'CS' });
          this.csRemaining--;
          if (this.csRemaining === 0) {
            this.runningProcess = this.nextProcessToRun;
            this.nextProcessToRun = null;
            if (this.runningProcess) {
              this.runningProcess.state = ProcessState.RUNNING;
              if (this.runningProcess.responseTime === -1) {
                this.runningProcess.responseTime = this.currentTime - this.runningProcess.arrivalTime;
              }
            }
          }
          this.accumulateWaitTime();
          this.currentTime++;
          return true;
        } else {
          this.runningProcess = selected;
          if (this.runningProcess) {
            this.runningProcess.state = ProcessState.RUNNING;
            if (this.runningProcess.responseTime === -1) {
              this.runningProcess.responseTime = this.currentTime - this.runningProcess.arrivalTime;
            }
          }
        }
      }

      // 6. Execute 1 tick of CPU on Running Process
      if (this.runningProcess) {
        const rp = this.runningProcess;
        if (rp.startTime === -1) rp.startTime = this.currentTime;

        this.gantt.push({ time: this.currentTime, pid: rp.pid, type: 'RUN' });
        rp.remainingTime--;
        rp.timeInCurrentSlice++;

        const executedCpu = rp.burstTime - rp.remainingTime;

        // Check if process needs I/O
        if (rp.ioStart > 0 && executedCpu === rp.ioStart && rp.ioRemaining > 0) {
          rp.state = ProcessState.BLOCKED;
          this.blockedQueue.push(rp);
          this.runningProcess = null;
        } else if (rp.remainingTime <= 0) {
          // Process Complete
          rp.state = ProcessState.TERMINATED;
          rp.completionTime = this.currentTime + 1;
          rp.turnaroundTime = rp.completionTime - rp.arrivalTime;
          rp.waitingTime = rp.turnaroundTime - rp.burstTime;
          this.completed.push(rp);
          this.runningProcess = null;
        } else {
          // Check Quantum Expiration
          if (this.policy === 'RR') {
            if (rp.timeInCurrentSlice >= this.quantum) {
              rp.state = ProcessState.READY;
              rp.timeInCurrentSlice = 0;
              this.readyQueue.push(rp);
              this.runningProcess = null;
            }
          } else if (this.policy === 'MLFQ') {
            const qLimit = rp.currentQueue === 0 ? 2 : rp.currentQueue === 1 ? 4 : Infinity;
            if (rp.timeInCurrentSlice >= qLimit) {
              rp.state = ProcessState.READY;
              rp.timeInCurrentSlice = 0;
              if (rp.currentQueue < 2) {
                rp.currentQueue++; // Demote
              }
              this.mlfqQueues[rp.currentQueue].push(rp);
              this.runningProcess = null;
            }
          }
        }
      } else {
        this.gantt.push({ time: this.currentTime, pid: 'IDLE', type: 'IDLE' });
      }

      this.accumulateWaitTime();
      this.currentTime++;
      return true;
    }

    accumulateWaitTime() {
      // Any process in READY state waits 1 tick
      if (this.policy === 'MLFQ') {
        for (let q = 0; q <= 2; q++) {
          for (const p of this.mlfqQueues[q]) {
            if (p !== this.runningProcess && p.state === ProcessState.READY) {
              p.waitingTime++;
            }
          }
        }
      } else {
        for (const p of this.readyQueue) {
          if (p !== this.runningProcess && p.state === ProcessState.READY) {
            p.waitingTime++;
          }
        }
      }
    }

    selectNextProcess() {
      if (this.policy === 'FCFS') {
        if (this.runningProcess && this.runningProcess.state === ProcessState.RUNNING) {
          return this.runningProcess;
        }
        return this.readyQueue.shift() || null;
      }

      if (this.policy === 'SRTF') {
        // Preemptive Shortest Remaining Time First
        let candidates = [...this.readyQueue];
        if (this.runningProcess && this.runningProcess.state === ProcessState.RUNNING) {
          candidates.push(this.runningProcess);
        }
        if (candidates.length === 0) return null;

        candidates.sort((a, b) => {
          if (a.remainingTime !== b.remainingTime) return a.remainingTime - b.remainingTime;
          return a.arrivalTime - b.arrivalTime;
        });

        const best = candidates[0];
        // Remove best from ready queue if it was in it
        const idx = this.readyQueue.indexOf(best);
        if (idx !== -1) {
          this.readyQueue.splice(idx, 1);
        }
        return best;
      }

      if (this.policy === 'RR') {
        if (this.runningProcess && this.runningProcess.state === ProcessState.RUNNING) {
          return this.runningProcess;
        }
        return this.readyQueue.shift() || null;
      }

      if (this.policy === 'MLFQ') {
        if (this.runningProcess && this.runningProcess.state === ProcessState.RUNNING) {
          // Check if higher priority queue has pending processes
          let higherExists = false;
          for (let q = 0; q < this.runningProcess.currentQueue; q++) {
            if (this.mlfqQueues[q].length > 0) {
              higherExists = true;
              break;
            }
          }
          if (!higherExists) return this.runningProcess;
        }

        // Pick from highest priority non-empty queue
        for (let q = 0; q <= 2; q++) {
          if (this.mlfqQueues[q].length > 0) {
            return this.mlfqQueues[q].shift();
          }
        }
        return this.runningProcess;
      }

      return null;
    }

    requeuePreempted(p) {
      if (this.policy === 'MLFQ') {
        this.mlfqQueues[p.currentQueue].unshift(p);
      } else {
        this.readyQueue.unshift(p);
      }
    }

    isDone() {
      return this.completed.length === this.processes.length && this.csRemaining === 0 && !this.runningProcess;
    }

    runUntilDone(maxTicks = 1000) {
      let ticks = 0;
      while (!this.isDone() && ticks < maxTicks) {
        this.step();
        ticks++;
      }
      return this.getMetrics();
    }

    getMetrics() {
      const n = this.completed.length;
      if (n === 0) return null;

      const totalWait = this.completed.reduce((acc, p) => acc + p.waitingTime, 0);
      const totalTurnaround = this.completed.reduce((acc, p) => acc + p.turnaroundTime, 0);
      const totalResponse = this.completed.reduce((acc, p) => acc + p.responseTime, 0);
      const busyTicks = this.gantt.filter(g => g.type === 'RUN').length;
      const totalTime = this.currentTime;

      return {
        policy: this.policy,
        totalTime,
        cpuUtilization: totalTime > 0 ? (busyTicks / totalTime) * 100 : 0,
        throughput: totalTime > 0 ? n / totalTime : 0,
        avgWaitingTime: totalWait / n,
        avgTurnaroundTime: totalTurnaround / n,
        avgResponseTime: totalResponse / n,
        completed: this.completed.map(p => ({
          pid: p.pid,
          arrival: p.arrivalTime,
          burst: p.burstTime,
          completion: p.completionTime,
          waiting: p.waitingTime,
          turnaround: p.turnaroundTime,
          response: p.responseTime
        }))
      };
    }
  }

  // --- CANVAS GANTT CHART VISUALIZER ---
  class GanttRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.pidColors = {
        P1: '#38bdf8',
        P2: '#f43f5e',
        P3: '#10b981',
        P4: '#eab308',
        P5: '#a855f7',
        CS: '#64748b',
        IDLE: '#1e293b'
      };
    }

    getColor(pid) {
      return this.pidColors[pid] || '#94a3b8';
    }

    render(gantt) {
      if (!this.ctx || !gantt || gantt.length === 0) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      const cellWidth = Math.max(14, Math.floor((w - 60) / Math.max(gantt.length, 30)));
      const startX = 40;
      const startY = 40;
      const barHeight = 40;

      // Draw baseline timeline
      gantt.forEach((g, idx) => {
        const x = startX + idx * cellWidth;
        ctx.fillStyle = this.getColor(g.pid);
        ctx.fillRect(x, startY, cellWidth - 1, barHeight);

        // Label
        if (cellWidth >= 16) {
          ctx.fillStyle = g.pid === 'IDLE' ? '#475569' : '#ffffff';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(g.pid, x + cellWidth / 2, startY + barHeight / 2);
        }

        // Ticks
        if (idx % 5 === 0 || idx === gantt.length - 1) {
          ctx.fillStyle = '#64748b';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(g.time), x + cellWidth / 2, startY + barHeight + 14);
        }
      });
    }
  }

  // --- PRESET SCENARIOS ---
  const Presets = {
    convoyEffect: [
      { pid: 'P1', arrivalTime: 0, burstTime: 24, priority: 1 },
      { pid: 'P2', arrivalTime: 1, burstTime: 3, priority: 2 },
      { pid: 'P3', arrivalTime: 2, burstTime: 3, priority: 3 }
    ],
    mixedIoCpu: [
      { pid: 'P1', arrivalTime: 0, burstTime: 8, ioStart: 3, ioDuration: 4, priority: 1 },
      { pid: 'P2', arrivalTime: 2, burstTime: 6, ioStart: -1, ioDuration: 0, priority: 2 },
      { pid: 'P3', arrivalTime: 4, burstTime: 4, ioStart: 1, ioDuration: 2, priority: 3 }
    ],
    starvationRisk: [
      { pid: 'P_Long', arrivalTime: 0, burstTime: 20, priority: 3 },
      { pid: 'P_Short1', arrivalTime: 2, burstTime: 2, priority: 1 },
      { pid: 'P_Short2', arrivalTime: 4, burstTime: 2, priority: 1 },
      { pid: 'P_Short3', arrivalTime: 6, burstTime: 2, priority: 1 }
    ]
  };

  const API = {
    ProcessState,
    Process,
    SchedulerEngine,
    GanttRenderer,
    Presets
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.OsProcessScheduler = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
