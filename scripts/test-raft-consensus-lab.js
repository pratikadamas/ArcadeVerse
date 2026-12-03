const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Raft consensus lab CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'raft-consensus-lab.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'raft-consensus-lab.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.raft-lab-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#raft-canvas'), 'Contains canvas reference');
});

test('Raft election invariants: at most one leader elected per term', () => {
  const { RaftCluster, RAFT_STATES } = require('../assets/js/raft-consensus-lab.js');
  const cluster = new RaftCluster(5);

  // Trigger election on node 1
  cluster.nodes[0].startElection();

  // Step 20 ticks to deliver RequestVote and RequestVoteResponse
  for (let t = 0; t < 20; t++) {
    cluster.tick();
  }

  // Count leaders
  const leaders = cluster.nodes.filter(n => n.state === RAFT_STATES.LEADER);
  assert.ok(leaders.length <= 1, 'At most one leader may be elected per term');
  assert.strictEqual(leaders.length, 1, 'A leader should be elected by majority quorum');
  assert.strictEqual(leaders[0].id, 1, 'Node 1 should have achieved quorum');
});

test('Majority quorum rule: partitioned minority cannot elect a leader', () => {
  const { RaftCluster, RAFT_STATES } = require('../assets/js/raft-consensus-lab.js');
  const cluster = new RaftCluster(5);

  // Partition cluster into {1, 2} (minority: 2) and {3, 4, 5} (majority: 3)
  for (const a of [1, 2]) {
    for (const b of [3, 4, 5]) {
      cluster.setPartition(a, b, true);
    }
  }

  // Node 1 attempts election in minority partition
  cluster.nodes[0].startElection();

  for (let t = 0; t < 25; t++) {
    cluster.tick();
  }

  // Node 1 cannot become leader because it only has 2 votes out of 5 (majority requires 3)
  assert.notStrictEqual(cluster.nodes[0].state, RAFT_STATES.LEADER, 'Minority partition node cannot become leader');
});

test('Log replication and commitment convergence', () => {
  const { RaftCluster, RAFT_STATES } = require('../assets/js/raft-consensus-lab.js');
  const cluster = new RaftCluster(5);

  // Elect Node 1 as leader
  cluster.nodes[0].startElection();
  for (let t = 0; t < 15; t++) cluster.tick();

  const leader = cluster.getLeader();
  assert.ok(leader !== null, 'Cluster must have an active leader');

  // Client appends command
  leader.appendCommand('x = 42');

  // Run ticks to replicate AppendEntries and gather responses
  for (let t = 0; t < 25; t++) {
    cluster.tick();
  }

  // Check commitment
  assert.strictEqual(leader.commitIndex, 1, 'Leader must commit entry after majority acknowledgment');

  // Followers should have replicated entry
  const followersWithEntry = cluster.nodes.filter(n => n.log.length >= 1 && n.log[0].command === 'x = 42');
  assert.ok(followersWithEntry.length >= 3, 'At least majority of nodes must replicate entry');
});
