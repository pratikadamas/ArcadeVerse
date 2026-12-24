const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cls = require('../assets/js/chandy-lamport-snapshot.js');

test('global balance conservation across local states and in-transit channel buffers', () => {
  const cluster = cls.createCluster(3, [100, 100, 100]);

  // P0 sends 25 to P1, then initiates snapshot
  cluster.send(0, 1, 25);
  cluster.initiateSnapshot(0);

  // Concurrent send from P1 -> P2 before P1 receives marker
  cluster.send(1, 2, 15);
  // Concurrent send from P2 -> P0 before P2 receives marker
  cluster.send(2, 0, 30);

  cluster.deliverAll();

  const summary = cluster.getSnapshotSummary();
  assert.equal(summary.complete, true);
  assert.equal(summary.globalTotal, 300);
});

test('boundary and invalid input guards', () => {
  assert.throws(() => cls.createCluster(1), RangeError);
  const cluster = cls.createCluster(2, [50, 50]);
  assert.throws(() => cluster.send(0, 0, 10), RangeError);
  assert.throws(() => cluster.initiateSnapshot(5), RangeError);
  assert.equal(cluster.deliverNext(0, 1), null);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/chandy-lamport-snapshot.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/chandy-lamport-snapshot.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
