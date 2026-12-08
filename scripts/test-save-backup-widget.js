const test = require('node:test');
const assert = require('node:assert/strict');
const { collectBackup, validateBackupJson } = require('../assets/js/save-backup-widget.js');

test('save backup filters allowlisted keys and rejects malformed JSON', () => {
  const entries = [
    ['arcadeverse_favs', '["a"]'],
    ['av_scores', '{"a":10}'],
    ['other_secret', 'ignore'],
  ];
  const mockStorage = {
    length: entries.length,
    key: (i) => entries[i][0],
    getItem: (k) => entries.find((e) => e[0] === k)[1],
  };

  const backup = collectBackup(mockStorage);
  assert.deepEqual(Object.keys(backup.data), ['arcadeverse_favs', 'av_scores']);

  const bad = validateBackupJson('{bad json');
  assert.equal(bad.valid, false);

  const good = validateBackupJson(JSON.stringify(backup));
  assert.equal(good.valid, true);
  assert.equal(good.data.av_scores, '{"a":10}');
});
