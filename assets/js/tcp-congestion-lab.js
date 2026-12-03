/**
 * Interactive TCP Congestion Lab Engine
 * Sliding Window, AIMD Sawtooth, Tahoe vs Reno, and Packet Loss Simulation
 * ArcadeVerse - Pure Vanilla JavaScript
 */

(function (global) {
  'use strict';

  const TcpState = {
    SLOW_START: 'SLOW_START',
    CONGESTION_AVOIDANCE: 'CONGESTION_AVOIDANCE',
    FAST_RECOVERY: 'FAST_RECOVERY'
  };

  class Packet {
    constructor({ seq, ack, type = 'DATA', sendTime = 0, size = 1 }) {
      this.seq = seq;
      this.ack = ack;
      this.type = type; // 'DATA' | 'ACK'
      this.sendTime = sendTime;
      this.size = size;
      this.progress = 0; // 0.0 to 1.0 along the channel
      this.dropped = false;
    }
  }

  class TcpCongestionSimulator {
    constructor({
      mode = 'RENO', // 'TAHOE' | 'RENO'
      mss = 1, // Maximum Segment Size (in packets/segments)
      initialCwnd = 1,
      initialSsthresh = 16,
      rttTicks = 10,
      bottleneckCapacity = 30,
      dropRate = 0
    } = {}) {
      this.mode = mode;
      this.mss = mss;
      this.initialCwnd = initialCwnd;
      this.initialSsthresh = initialSsthresh;
      this.rttTicks = rttTicks;
      this.bottleneckCapacity = bottleneckCapacity;
      this.dropRate = dropRate;

      this.reset();
    }

    reset() {
      this.tick = 0;
      this.cwnd = this.initialCwnd;
      this.ssthresh = this.initialSsthresh;
      this.state = TcpState.SLOW_START;

      // Sender State
      this.sendBase = 0;
      this.nextSeqNum = 0;
      this.flightSize = 0;
      this.dupAckCount = 0;
      this.lastAck = -1;
      this.unackedPackets = new Map(); // seq -> { packet, timestamp, rto }
      this.rtoTicks = this.rttTicks * 2;

      // Receiver State
      this.rcvNxt = 0;
      this.receivedBuffer = new Set();

      // Channel Queues
      this.dataChannel = []; // array of Packet
      this.ackChannel = [];  // array of Packet

      // Stats & History
      this.totalPacketsSent = 0;
      this.totalPacketsAcked = 0;
      this.totalRetransmissions = 0;
      this.totalDropped = 0;
      this.history = []; // { tick, cwnd, ssthresh, state }

      // Manual sabotage hooks
      this.dropNextData = false;
      this.dropNextAck = false;
    }

    step() {
      this.tick++;

      // 1. Check for Retransmission Timeouts (RTO)
      this.checkTimeouts();

      // 2. Transmit available packets up to cwnd
      this.transmitPackets();

      // 3. Move packets along Data Channel
      this.processDataChannel();

      // 4. Move ACKs along ACK Channel
      this.processAckChannel();

      // 5. Record telemetry snapshot
      this.history.push({
        tick: this.tick,
        cwnd: this.cwnd,
        ssthresh: this.ssthresh,
        state: this.state,
        inFlight: this.dataChannel.length
      });
      if (this.history.length > 300) {
        this.history.shift();
      }
    }

    transmitPackets() {
      // Maximum segments allowed in flight is min(cwnd, rwnd)
      const allowedInFlight = Math.floor(this.cwnd);

      while (this.nextSeqNum < this.sendBase + allowedInFlight) {
        // Bottleneck queue check
        if (this.dataChannel.length >= this.bottleneckCapacity) {
          break;
        }

        const pkt = new Packet({
          seq: this.nextSeqNum,
          type: 'DATA',
          sendTime: this.tick
        });

        // Intentional sabotage or random drop
        if (this.dropNextData || Math.random() < this.dropRate) {
          pkt.dropped = true;
          this.dropNextData = false;
          this.totalDropped++;
        }

        this.dataChannel.push(pkt);
        this.unackedPackets.set(this.nextSeqNum, {
          packet: pkt,
          timestamp: this.tick,
          rto: this.rtoTicks
        });

        this.totalPacketsSent++;
        this.nextSeqNum++;
      }
    }

    processDataChannel() {
      const stepProg = 2 / this.rttTicks;
      for (let i = this.dataChannel.length - 1; i >= 0; i--) {
        const pkt = this.dataChannel[i];
        pkt.progress += stepProg;

        if (pkt.progress >= 1.0) {
          this.dataChannel.splice(i, 1);
          if (!pkt.dropped) {
            this.handlePacketArrivalAtReceiver(pkt);
          }
        }
      }
    }

    handlePacketArrivalAtReceiver(pkt) {
      if (pkt.seq === this.rcvNxt) {
        this.rcvNxt++;
        // Check if previously buffered out-of-order packets can now be consumed
        while (this.receivedBuffer.has(this.rcvNxt)) {
          this.receivedBuffer.delete(this.rcvNxt);
          this.rcvNxt++;
        }
      } else if (pkt.seq > this.rcvNxt) {
        // Out of order packet, buffer it
        this.receivedBuffer.add(pkt.seq);
      }

      // Generate Cumulative ACK
      const ackPkt = new Packet({
        ack: this.rcvNxt,
        type: 'ACK',
        sendTime: this.tick
      });

      if (this.dropNextAck) {
        ackPkt.dropped = true;
        this.dropNextAck = false;
        this.totalDropped++;
      }

      this.ackChannel.push(ackPkt);
    }

    processAckChannel() {
      const stepProg = 2 / this.rttTicks;
      for (let i = this.ackChannel.length - 1; i >= 0; i--) {
        const ackPkt = this.ackChannel[i];
        ackPkt.progress += stepProg;

        if (ackPkt.progress >= 1.0) {
          this.ackChannel.splice(i, 1);
          if (!ackPkt.dropped) {
            this.handleAckArrivalAtSender(ackPkt.ack);
          }
        }
      }
    }

    handleAckArrivalAtSender(ackNum) {
      if (ackNum > this.sendBase) {
        // New ACK received
        const newlyAcked = ackNum - this.sendBase;
        this.sendBase = ackNum;
        this.totalPacketsAcked += newlyAcked;

        // Clean up unacked packet records
        for (const [seq] of this.unackedPackets) {
          if (seq < this.sendBase) {
            this.unackedPackets.delete(seq);
          }
        }

        this.dupAckCount = 0;

        if (this.state === TcpState.FAST_RECOVERY) {
          // Deflate window on recovery
          this.cwnd = this.ssthresh;
          this.state = TcpState.CONGESTION_AVOIDANCE;
        } else if (this.state === TcpState.SLOW_START) {
          // Exponential growth: +1 MSS per ACK
          this.cwnd += newlyAcked * this.mss;
          if (this.cwnd >= this.ssthresh) {
            this.state = TcpState.CONGESTION_AVOIDANCE;
          }
        } else if (this.state === TcpState.CONGESTION_AVOIDANCE) {
          // Additive Increase (AIMD): +1 MSS per RTT (~ 1 / cwnd per ACK)
          this.cwnd += (newlyAcked * this.mss) / Math.max(1, Math.floor(this.cwnd));
        }
      } else if (ackNum === this.sendBase) {
        // Duplicate ACK received
        this.dupAckCount++;

        if (this.dupAckCount === 3) {
          // 3 Duplicate ACKs -> Fast Retransmit!
          this.triggerFastRetransmit(this.sendBase);
        } else if (this.state === TcpState.FAST_RECOVERY) {
          // Artificial inflation in Reno Fast Recovery
          this.cwnd += this.mss;
        }
      }
    }

    triggerFastRetransmit(lostSeq) {
      this.totalRetransmissions++;
      this.ssthresh = Math.max(2, Math.floor(this.cwnd / 2));

      if (this.mode === 'TAHOE') {
        // Tahoe collapses to 1 MSS on 3-dup ACKs
        this.cwnd = 1;
        this.state = TcpState.SLOW_START;
      } else {
        // Reno enters Fast Recovery: cwnd = ssthresh + 3
        this.cwnd = this.ssthresh + 3;
        this.state = TcpState.FAST_RECOVERY;
      }

      // Immediately retransmit the missing segment
      const retransPkt = new Packet({
        seq: lostSeq,
        type: 'DATA',
        sendTime: this.tick
      });
      this.dataChannel.unshift(retransPkt);
      this.unackedPackets.set(lostSeq, {
        packet: retransPkt,
        timestamp: this.tick,
        rto: this.rtoTicks
      });
    }

    checkTimeouts() {
      for (const [seq, info] of this.unackedPackets) {
        if (this.tick - info.timestamp >= info.rto) {
          // RTO Timeout expired!
          this.totalRetransmissions++;
          this.ssthresh = Math.max(2, Math.floor(this.cwnd / 2));
          this.cwnd = 1; // Both Tahoe and Reno reset cwnd to 1 on RTO
          this.state = TcpState.SLOW_START;
          this.dupAckCount = 0;

          // Retransmit packet
          const retransPkt = new Packet({
            seq: seq,
            type: 'DATA',
            sendTime: this.tick
          });
          this.dataChannel.unshift(retransPkt);
          info.timestamp = this.tick;
          info.rto *= 2; // Exponential backoff
          break; // Avoid retransmitting entire window simultaneously
        }
      }
    }

    dropPacket() {
      this.dropNextData = true;
    }

    dropAck() {
      this.dropNextAck = true;
    }
  }

  // --- CANVAS RENDERERS ---
  class TcpSawtoothRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
    }

    render(history) {
      if (!this.ctx || !history || history.length === 0) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Grid
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 25) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const maxVal = Math.max(30, ...history.map(d => Math.max(d.cwnd, d.ssthresh)));
      const stepX = w / Math.max(history.length, 50);

      // Draw ssthresh line
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      history.forEach((d, i) => {
        const x = i * stepX;
        const y = h - (d.ssthresh / maxVal) * (h - 20) - 10;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw cwnd line (AIMD Sawtooth)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      history.forEach((d, i) => {
        const x = i * stepX;
        const y = h - (d.cwnd / maxVal) * (h - 20) - 10;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Legend
      ctx.fillStyle = '#38bdf8';
      ctx.font = '11px monospace';
      ctx.fillText('cwnd', 16, 20);
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('ssthresh', 70, 20);
    }
  }

  const API = {
    TcpState,
    Packet,
    TcpCongestionSimulator,
    TcpSawtoothRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof window !== 'undefined') {
    window.TcpCongestionLab = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
