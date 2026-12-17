const test = require('node:test');
const assert = require('node:assert/strict');
const { solve2SAT } = require('../assets/js/two-sat-implication.js');

test('2-SAT solver finds valid assignment when SAT and detects contradiction when UNSAT', () => {
  const satClauses = [[1, 2], [-1, 3], [-2, -3], [1, 3]];
  const res = solve2SAT(3, satClauses);
  assert.equal(res.satisfiable, true);
  for (const [a, b] of satClauses) {
    const va = a > 0 ? res.assignment[a - 1] : !res.assignment[-a - 1];
    const vb = b > 0 ? res.assignment[b - 1] : !res.assignment[-b - 1];
    assert.ok(va || vb);
  }

  const unsatClauses = [[1, 1], [-1, -1]];
  assert.equal(solve2SAT(1, unsatClauses).satisfiable, false);
});
