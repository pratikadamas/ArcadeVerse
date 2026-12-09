const test = require('node:test');
const assert = require('node:assert/strict');
const { expandRRule } = require('../assets/js/rrule-calendar-lab.js');

test('RRULE expander computes 2nd Monday and last Friday including leap-year Feb', () => {
  const mondays = expandRRule('FREQ=MONTHLY;BYDAY=2MO;COUNT=3', '2024-01-01');
  assert.deepEqual(mondays, ['2024-01-08', '2024-02-12', '2024-03-11']);

  const fridays = expandRRule('FREQ=MONTHLY;BYDAY=-1FR;COUNT=2', '2024-02-01');
  assert.deepEqual(fridays, ['2024-02-23', '2024-03-29']);
});
