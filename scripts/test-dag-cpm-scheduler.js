'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DAGCPMScheduler } = require('../assets/js/dag-cpm-scheduler.js');

describe('DAGCPMScheduler — cycle detection & CPM', () => {
  it('detects dependency cycles', () => {
    const dag = new DAGCPMScheduler(
      [{ id: 'A', duration: 2 }, { id: 'B', duration: 3 }],
      [['A', 'B'], ['B', 'A']]
    );
    assert.strictEqual(dag.hasCycle(), true);
    assert.strictEqual(dag.topologicalSort(), null);
  });

  it('computes valid topological order and zero-slack critical path', () => {
    const dag = new DAGCPMScheduler(
      [
        { id: 'A', duration: 3 },
        { id: 'B', duration: 2 },
        { id: 'C', duration: 5 },
        { id: 'D', duration: 2 }
      ],
      [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D']]
    );
    const res = dag.computeCPM();
    assert.strictEqual(res.hasCycle, false);
    assert.strictEqual(res.projectDuration, 10);
    assert.deepStrictEqual(res.criticalPath, ['A', 'C', 'D']);
    assert.strictEqual(res.schedule.get('B').slack, 3);
  });
});
