(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PerGameScratchpad = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_LEN = 4096;

  function storageKey(gameId) {
    return `av_scratchpad_${String(gameId || 'default').replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }

  function saveNote(storage, gameId, text) {
    const clamped = String(text || '').slice(0, MAX_LEN);
    try {
      storage.setItem(storageKey(gameId), clamped);
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadNote(storage, gameId) {
    try {
      return storage.getItem(storageKey(gameId)) || '';
    } catch (_) {
      return '';
    }
  }

  return { MAX_LEN, storageKey, saveNote, loadNote };
}));
