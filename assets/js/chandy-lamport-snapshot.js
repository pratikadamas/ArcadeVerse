(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeChandyLamportSnapshot = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createCluster(numProcesses, initialBalances) {
    if (!Number.isInteger(numProcesses) || numProcesses < 2) {
      throw new RangeError('numProcesses must be an integer >= 2');
    }

    var balances = new Array(numProcesses);
    for (var i = 0; i < numProcesses; i++) {
      balances[i] = Array.isArray(initialBalances) && Number.isFinite(initialBalances[i])
        ? initialBalances[i]
        : 100;
    }

    var channels = {};
    for (var u = 0; u < numProcesses; u++) {
      for (var v = 0; v < numProcesses; v++) {
        if (u !== v) channels[u + '->' + v] = [];
      }
    }

    var recordedState = new Array(numProcesses).fill(null);
    var recordingChannel = {};
    var channelSnapshot = {};
    var msgSeq = 0;

    function validatePair(from, to) {
      if (from < 0 || from >= numProcesses || to < 0 || to >= numProcesses || from === to) {
        throw new RangeError('Invalid process pair: ' + from + ' -> ' + to);
      }
    }

    function send(from, to, amount) {
      validatePair(from, to);
      var amt = Math.max(0, Number(amount) || 0);
      balances[from] -= amt;
      var msg = { id: ++msgSeq, type: 'APP', from: from, to: to, amount: amt };
      channels[from + '->' + to].push(msg);
      return msg;
    }

    function recordProcess(pid, incomingKey) {
      recordedState[pid] = balances[pid];
      for (var other = 0; other < numProcesses; other++) {
        if (other === pid) continue;
        var inKey = other + '->' + pid;
        if (inKey === incomingKey) {
          recordingChannel[inKey] = false;
          channelSnapshot[inKey] = [];
        } else {
          recordingChannel[inKey] = true;
          channelSnapshot[inKey] = [];
        }
        channels[pid + '->' + other].push({ id: ++msgSeq, type: 'MARKER', from: pid, to: other });
      }
    }

    function initiateSnapshot(initiatorId) {
      if (initiatorId < 0 || initiatorId >= numProcesses) {
        throw new RangeError('Invalid initiatorId');
      }
      if (recordedState[initiatorId] === null) {
        recordProcess(initiatorId, null);
      }
    }

    function deliverNext(from, to) {
      validatePair(from, to);
      var key = from + '->' + to;
      var queue = channels[key];
      if (queue.length === 0) return null;
      var msg = queue.shift();

      if (msg.type === 'MARKER') {
        if (recordedState[to] === null) {
          recordProcess(to, key);
        } else {
          recordingChannel[key] = false;
        }
      } else if (msg.type === 'APP') {
        if (recordedState[to] !== null && recordingChannel[key]) {
          channelSnapshot[key].push(msg);
        }
        balances[to] += msg.amount;
      }
      return msg;
    }

    function deliverAll() {
      var progress = true;
      while (progress) {
        progress = false;
        for (var u = 0; u < numProcesses; u++) {
          for (var v = 0; v < numProcesses; v++) {
            if (u !== v && channels[u + '->' + v].length > 0) {
              deliverNext(u, v);
              progress = true;
            }
          }
        }
      }
    }

    function isSnapshotComplete() {
      for (var i = 0; i < numProcesses; i++) {
        if (recordedState[i] === null) return false;
      }
      var keys = Object.keys(channels);
      for (var k = 0; k < keys.length; k++) {
        if (recordingChannel[keys[k]]) return false;
      }
      return true;
    }

    function getSnapshotSummary() {
      var localSum = 0;
      for (var i = 0; i < numProcesses; i++) {
        localSum += recordedState[i] !== null ? recordedState[i] : 0;
      }
      var transitSum = 0;
      Object.keys(channelSnapshot).forEach(function (k) {
        channelSnapshot[k].forEach(function (m) { transitSum += m.amount; });
      });
      return {
        complete: isSnapshotComplete(),
        recordedState: recordedState.slice(),
        channelSnapshot: channelSnapshot,
        localSum: localSum,
        transitSum: transitSum,
        globalTotal: localSum + transitSum
      };
    }

    return {
      send: send,
      initiateSnapshot: initiateSnapshot,
      deliverNext: deliverNext,
      deliverAll: deliverAll,
      isSnapshotComplete: isSnapshotComplete,
      getSnapshotSummary: getSnapshotSummary
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var cluster = createCluster(3, [100, 100, 100]);
    cluster.send(0, 1, 25);
    cluster.initiateSnapshot(0);
    cluster.send(1, 2, 15);
    cluster.deliverAll();
    var summary = cluster.getSnapshotSummary();

    container.innerHTML =
      '<div class="cls-panel" role="region" aria-label="Chandy-Lamport Global Snapshot">' +
      '  <h3>Chandy-Lamport Distributed Global Snapshot</h3>' +
      '  <div class="cls-stats">Local Sum: <strong>' + summary.localSum + '</strong> | In-Transit Sum: <strong>' + summary.transitSum + '</strong> | Global Total: <strong>' + summary.globalTotal + '</strong></div>' +
      '  <pre class="cls-out">' + JSON.stringify(summary.recordedState) + '</pre>' +
      '</div>';
    return summary;
  }

  return {
    createCluster: createCluster,
    mount: mount
  };
});
