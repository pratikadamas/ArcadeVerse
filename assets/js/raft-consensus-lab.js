/**
 * Raft Consensus State-Machine Cluster Simulator Engine
 * Pure Vanilla JS, HTML5 Canvas. Zero external libs. Zero emojis.
 */

const RAFT_STATES = {
  FOLLOWER: 'Follower',
  CANDIDATE: 'Candidate',
  LEADER: 'Leader'
};

class RaftNode {
  constructor(id, cluster) {
    this.id = id;
    this.cluster = cluster;
    this.state = RAFT_STATES.FOLLOWER;
    this.currentTerm = 0;
    this.votedFor = null;
    this.log = []; // Entries: [{ term, index, command }]
    this.commitIndex = 0;
    this.lastApplied = 0;

    // Leader state
    this.nextIndex = {};
    this.matchIndex = {};

    // Heartbeat / Election Timers
    this.electionTimeout = this.randomTimeout();
    this.timer = 0;
    this.votesReceived = 0;
    this.isAlive = true;
  }

  randomTimeout() {
    // 150 - 300 ms (or discrete ticks: 15 - 30 ticks)
    return 15 + Math.floor(Math.random() * 15);
  }

  resetElectionTimer() {
    this.timer = 0;
    this.electionTimeout = this.randomTimeout();
  }

  tick() {
    if (!this.isAlive) return;

    if (this.state === RAFT_STATES.LEADER) {
      this.timer++;
      if (this.timer >= 5) { // Leader heartbeat every 5 ticks
        this.timer = 0;
        this.broadcastHeartbeat();
      }
    } else {
      this.timer++;
      if (this.timer >= this.electionTimeout) {
        this.startElection();
      }
    }
  }

  startElection() {
    this.state = RAFT_STATES.CANDIDATE;
    this.currentTerm++;
    this.votedFor = this.id;
    this.votesReceived = 1; // Vote for self
    this.resetElectionTimer();

    const lastLogIndex = this.log.length;
    const lastLogTerm = lastLogIndex > 0 ? this.log[lastLogIndex - 1].term : 0;

    // Send RequestVote RPC to all other nodes
    for (const node of this.cluster.nodes) {
      if (node.id === this.id || !node.isAlive) continue;
      this.cluster.sendRPC({
        from: this.id,
        to: node.id,
        type: 'RequestVote',
        term: this.currentTerm,
        candidateId: this.id,
        lastLogIndex,
        lastLogTerm
      });
    }
  }

  handleRequestVote(rpc) {
    if (!this.isAlive) return;

    if (rpc.term > this.currentTerm) {
      this.currentTerm = rpc.term;
      this.state = RAFT_STATES.FOLLOWER;
      this.votedFor = null;
    }

    let voteGranted = false;
    const lastLogIndex = this.log.length;
    const lastLogTerm = lastLogIndex > 0 ? this.log[lastLogIndex - 1].term : 0;

    // Candidate log must be at least as up-to-date as receiver log
    const logOk =
      rpc.lastLogTerm > lastLogTerm ||
      (rpc.lastLogTerm === lastLogTerm && rpc.lastLogIndex >= lastLogIndex);

    if (
      rpc.term === this.currentTerm &&
      (this.votedFor === null || this.votedFor === rpc.candidateId) &&
      logOk
    ) {
      voteGranted = true;
      this.votedFor = rpc.candidateId;
      this.resetElectionTimer();
    }

    this.cluster.sendRPC({
      from: this.id,
      to: rpc.from,
      type: 'RequestVoteResponse',
      term: this.currentTerm,
      voteGranted
    });
  }

  handleRequestVoteResponse(rpc) {
    if (!this.isAlive || this.state !== RAFT_STATES.CANDIDATE) return;

    if (rpc.term > this.currentTerm) {
      this.currentTerm = rpc.term;
      this.state = RAFT_STATES.FOLLOWER;
      this.votedFor = null;
      this.resetElectionTimer();
      return;
    }

    if (rpc.term === this.currentTerm && rpc.voteGranted) {
      this.votesReceived++;
      // Check majority quorum: > N/2
      const majority = Math.floor(this.cluster.nodes.length / 2) + 1;
      if (this.votesReceived >= majority) {
        this.becomeLeader();
      }
    }
  }

  becomeLeader() {
    this.state = RAFT_STATES.LEADER;
    this.resetElectionTimer();

    for (const node of this.cluster.nodes) {
      this.nextIndex[node.id] = this.log.length + 1;
      this.matchIndex[node.id] = 0;
    }

    this.broadcastHeartbeat();
  }

  broadcastHeartbeat() {
    for (const node of this.cluster.nodes) {
      if (node.id === this.id || !node.isAlive) continue;
      this.sendAppendEntriesTo(node.id);
    }
  }

  sendAppendEntriesTo(targetId) {
    const prevIndex = (this.nextIndex[targetId] || 1) - 1;
    const prevTerm = prevIndex > 0 && prevIndex <= this.log.length ? this.log[prevIndex - 1].term : 0;
    const entries = this.log.slice(prevIndex);

    this.cluster.sendRPC({
      from: this.id,
      to: targetId,
      type: 'AppendEntries',
      term: this.currentTerm,
      leaderId: this.id,
      prevLogIndex: prevIndex,
      prevLogTerm: prevTerm,
      entries,
      leaderCommit: this.commitIndex
    });
  }

  handleAppendEntries(rpc) {
    if (!this.isAlive) return;

    if (rpc.term > this.currentTerm) {
      this.currentTerm = rpc.term;
      this.state = RAFT_STATES.FOLLOWER;
      this.votedFor = null;
    }

    let success = false;
    if (rpc.term === this.currentTerm) {
      this.state = RAFT_STATES.FOLLOWER;
      this.resetElectionTimer();

      // Check log consistency at prevLogIndex
      if (rpc.prevLogIndex === 0 || (rpc.prevLogIndex <= this.log.length && this.log[rpc.prevLogIndex - 1].term === rpc.prevLogTerm)) {
        success = true;
        // Append any new entries not already in the log
        let insertIndex = rpc.prevLogIndex;
        for (const entry of rpc.entries) {
          if (insertIndex < this.log.length) {
            if (this.log[insertIndex].term !== entry.term) {
              this.log = this.log.slice(0, insertIndex);
              this.log.push(entry);
            }
          } else {
            this.log.push(entry);
          }
          insertIndex++;
        }

        if (rpc.leaderCommit > this.commitIndex) {
          this.commitIndex = Math.min(rpc.leaderCommit, this.log.length);
        }
      }
    }

    this.cluster.sendRPC({
      from: this.id,
      to: rpc.from,
      type: 'AppendEntriesResponse',
      term: this.currentTerm,
      success,
      matchIndex: this.log.length
    });
  }

  handleAppendEntriesResponse(rpc) {
    if (!this.isAlive || this.state !== RAFT_STATES.LEADER) return;

    if (rpc.term > this.currentTerm) {
      this.currentTerm = rpc.term;
      this.state = RAFT_STATES.FOLLOWER;
      this.votedFor = null;
      this.resetElectionTimer();
      return;
    }

    if (rpc.success) {
      this.matchIndex[rpc.from] = rpc.matchIndex;
      this.nextIndex[rpc.from] = rpc.matchIndex + 1;
      this.updateCommitIndex();
    } else {
      // Step back nextIndex on failure
      this.nextIndex[rpc.from] = Math.max(1, (this.nextIndex[rpc.from] || 2) - 1);
    }
  }

  updateCommitIndex() {
    const matchArray = [this.log.length];
    for (const node of this.cluster.nodes) {
      if (node.id !== this.id) {
        matchArray.push(this.matchIndex[node.id] || 0);
      }
    }
    matchArray.sort((a, b) => b - a);
    const majorityIndex = Math.floor(this.cluster.nodes.length / 2);
    const medianCommit = matchArray[majorityIndex];

    if (medianCommit > this.commitIndex && this.log[medianCommit - 1].term === this.currentTerm) {
      this.commitIndex = medianCommit;
    }
  }

  // Client writes command
  appendCommand(command) {
    if (this.state !== RAFT_STATES.LEADER) return false;
    this.log.push({
      term: this.currentTerm,
      index: this.log.length + 1,
      command
    });
    this.broadcastHeartbeat();
    return true;
  }
}

class RaftCluster {
  constructor(nodeCount = 5) {
    this.nodes = [];
    for (let i = 0; i < nodeCount; i++) {
      this.nodes.push(new RaftNode(i + 1, this));
    }
    this.inFlightRPCs = [];
    this.partitions = new Set(); // Set of "A-B" string pairs disconnected
  }

  setPartition(nodeA, nodeB, disconnected = true) {
    const key = nodeA < nodeB ? `${nodeA}-${nodeB}` : `${nodeB}-${nodeA}`;
    if (disconnected) this.partitions.add(key);
    else this.partitions.delete(key);
  }

  isPartitioned(nodeA, nodeB) {
    const key = nodeA < nodeB ? `${nodeA}-${nodeB}` : `${nodeB}-${nodeA}`;
    return this.partitions.has(key);
  }

  healPartitions() {
    this.partitions.clear();
  }

  sendRPC(rpc) {
    if (this.isPartitioned(rpc.from, rpc.to)) return; // Dropped by partition
    this.inFlightRPCs.push({
      ...rpc,
      progress: 0.0 // from 0 to 1
    });
  }

  tick() {
    // Tick all nodes
    for (const node of this.nodes) {
      node.tick();
    }

    // Advance in-flight packets
    const remaining = [];
    for (const rpc of this.inFlightRPCs) {
      rpc.progress += 0.35;
      if (rpc.progress >= 1.0) {
        this.deliverRPC(rpc);
      } else {
        remaining.push(rpc);
      }
    }
    this.inFlightRPCs = remaining;
  }

  deliverRPC(rpc) {
    if (this.isPartitioned(rpc.from, rpc.to)) return;
    const target = this.nodes.find(n => n.id === rpc.to);
    if (!target || !target.isAlive) return;

    switch (rpc.type) {
      case 'RequestVote':
        target.handleRequestVote(rpc);
        break;
      case 'RequestVoteResponse':
        target.handleRequestVoteResponse(rpc);
        break;
      case 'AppendEntries':
        target.handleAppendEntries(rpc);
        break;
      case 'AppendEntriesResponse':
        target.handleAppendEntriesResponse(rpc);
        break;
    }
  }

  getLeader() {
    return this.nodes.find(n => n.state === RAFT_STATES.LEADER && n.isAlive) || null;
  }
}

class RaftConsensusLab {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.cluster = new RaftCluster(5);
    this.isRunning = true;
    this.cmdCounter = 1;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="raft-lab-wrapper">
        <header class="raft-header">
          <h2>Raft Consensus State-Machine Cluster Simulator</h2>
          <div class="raft-actions">
            <button id="raft-btn-cmd" class="raft-btn">Send Client Write</button>
            <button id="raft-btn-partition" class="raft-btn">Partition (1,2) vs (3,4,5)</button>
            <button id="raft-btn-heal" class="raft-btn">Heal Partitions</button>
          </div>
        </header>

        <div class="raft-canvas-card">
          <canvas id="raft-canvas" width="560" height="340"></canvas>
        </div>

        <div class="raft-nodes-display" id="raft-nodes-display"></div>
      </div>
    `;

    this.bindEvents();
    this.startLoop();
  }

  bindEvents() {
    const cmdBtn = this.container.querySelector('#raft-btn-cmd');
    cmdBtn.addEventListener('click', () => {
      const leader = this.cluster.getLeader();
      if (leader) {
        leader.appendCommand(`SET x=${this.cmdCounter++}`);
      }
    });

    const partBtn = this.container.querySelector('#raft-btn-partition');
    partBtn.addEventListener('click', () => {
      // Isolate {1, 2} from {3, 4, 5}
      const groupA = [1, 2];
      const groupB = [3, 4, 5];
      for (const a of groupA) {
        for (const b of groupB) {
          this.cluster.setPartition(a, b, true);
        }
      }
    });

    const healBtn = this.container.querySelector('#raft-btn-heal');
    healBtn.addEventListener('click', () => {
      this.cluster.healPartitions();
    });
  }

  startLoop() {
    const canvas = this.container.querySelector('#raft-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const nodesDisplay = this.container.querySelector('#raft-nodes-display');

    let tickTimer = 0;
    const render = () => {
      requestAnimationFrame(render);
      tickTimer++;
      if (tickTimer % 4 === 0) {
        this.cluster.tick();
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const radius = 110;
      const nodeCount = this.cluster.nodes.length;

      // Draw connection lines between nodes
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      for (let i = 0; i < nodeCount; i++) {
        const a1 = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
        const x1 = cx + Math.cos(a1) * radius;
        const y1 = cy + Math.sin(a1) * radius;
        for (let j = i + 1; j < nodeCount; j++) {
          const a2 = (j / nodeCount) * Math.PI * 2 - Math.PI / 2;
          const x2 = cx + Math.cos(a2) * radius;
          const y2 = cy + Math.sin(a2) * radius;

          const partitioned = this.cluster.isPartitioned(i + 1, j + 1);
          ctx.strokeStyle = partitioned ? '#ef4444' : '#334155';
          ctx.setLineDash(partitioned ? [4, 4] : []);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Draw nodes
      this.cluster.nodes.forEach((node, i) => {
        const angle = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
        const nx = cx + Math.cos(angle) * radius;
        const ny = cy + Math.sin(angle) * radius;

        ctx.fillStyle = node.state === RAFT_STATES.LEADER ? '#10b981' : node.state === RAFT_STATES.CANDIDATE ? '#fbbf24' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(nx, ny, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`N${node.id}`, nx, ny);
      });

      // Update Node Log Cards below
      if (nodesDisplay) {
        nodesDisplay.innerHTML = this.cluster.nodes.map(n => `
          <div class="raft-node-card ${n.state.toLowerCase()}">
            <div class="node-id">Node ${n.id} [${n.state}]</div>
            <div class="node-meta">Term: ${n.currentTerm} | Commit: ${n.commitIndex}</div>
            <div class="node-log">Log: [${n.log.map(e => `T${e.term}:C${e.index}`).join(', ')}]</div>
          </div>
        `).join('');
      }
    };
    render();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RAFT_STATES,
    RaftNode,
    RaftCluster,
    RaftConsensusLab
  };
}
