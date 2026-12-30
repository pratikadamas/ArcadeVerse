'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  createSafeStorage,
  createTagAutocomplete
} = require('./feature.js');

describe('Tag Autocomplete - localStorage error fallback', () => {
  it('persists and restores preferences when localStorage works normally', () => {
    const backing = new Map();
    const mockStorage = {
      getItem: (k) => (backing.has(k) ? backing.get(k) : null),
      setItem: (k, v) => backing.set(k, String(v)),
      removeItem: (k) => backing.delete(k)
    };

    const ac1 = createTagAutocomplete({
      storage: mockStorage,
      availableTags: ['puzzle', 'arcade', 'retro', 'co-op']
    });
    assert.equal(ac1.selectTag('puzzle'), true);
    assert.equal(ac1.selectTag('retro'), true);

    const ac2 = createTagAutocomplete({
      storage: mockStorage,
      availableTags: ['puzzle', 'arcade', 'retro', 'co-op']
    });
    assert.deepEqual(ac2.getState().selectedTags, ['puzzle', 'retro']);
    assert.deepEqual(ac2.getState().recentTags, ['retro', 'puzzle']);
    assert.equal(ac2.getState().storage.degraded, false);
  });

  it('never throws on SecurityError (denied storage / private mode) and preserves in-memory state', () => {
    const deniedStorage = {
      getItem() {
        const err = new Error('Access is denied for this document.');
        err.name = 'SecurityError';
        throw err;
      },
      setItem() {
        const err = new Error('Access is denied for this document.');
        err.name = 'SecurityError';
        throw err;
      },
      removeItem() {
        const err = new Error('Access is denied for this document.');
        err.name = 'SecurityError';
        throw err;
      }
    };

    const ac = createTagAutocomplete({
      storage: deniedStorage,
      availableTags: ['puzzle', 'arcade', 'stealth']
    });

    assert.equal(ac.selectTag('arcade'), true);
    assert.equal(ac.selectTag('puzzle'), true);
    assert.deepEqual(ac.getState().selectedTags, ['arcade', 'puzzle']);
    assert.deepEqual(ac.filterTags('ste'), ['stealth']);
    assert.equal(ac.removeTag('arcade'), true);
    assert.deepEqual(ac.getState().selectedTags, ['puzzle']);
    assert.equal(ac.getState().storage.degraded, true);
    assert.equal(ac.getState().storage.lastError, 'SecurityError');
  });

  it('never throws on QuotaExceededError and keeps controls interactive', () => {
    const quotaStorage = {
      getItem: () => null,
      setItem() {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => {}
    };

    const ac = createTagAutocomplete({
      storage: quotaStorage,
      availableTags: ['action', 'strategy', 'rhythm']
    });

    assert.equal(ac.selectTag('action'), true);
    assert.equal(ac.selectTag('rhythm'), true);
    assert.deepEqual(ac.getState().selectedTags, ['action', 'rhythm']);
    assert.deepEqual(ac.getState().recentTags, ['rhythm', 'action']);

    ac.clearTags();
    assert.deepEqual(ac.getState().selectedTags, []);
    assert.equal(ac.getState().storage.degraded, true);
    assert.equal(ac.getState().storage.lastError, 'QuotaExceededError');
  });

  it('falls back cleanly when storage is null or contains corrupted JSON', () => {
    const safeNull = createSafeStorage(null);
    assert.equal(safeNull.setItem('k', 'v'), false);
    assert.equal(safeNull.getItem('k'), 'v');
    assert.equal(safeNull.removeItem('k'), false);
    assert.equal(safeNull.getItem('k'), null);

    const corruptStorage = {
      getItem: () => '{not-valid-json',
      setItem: () => {},
      removeItem: () => {}
    };
    const ac = createTagAutocomplete({
      storage: corruptStorage,
      availableTags: ['puzzle']
    });
    assert.deepEqual(ac.getState().selectedTags, []);
    assert.equal(ac.selectTag('puzzle'), true);
    assert.deepEqual(ac.getState().selectedTags, ['puzzle']);
  });
});
