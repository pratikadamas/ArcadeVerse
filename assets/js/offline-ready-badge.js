(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OfflineReadyBadge = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STATES = {
    unsupported: { label: 'Offline Unavailable', tone: 'muted' },
    caching: { label: 'Caching Shell...', tone: 'warn' },
    ready: { label: 'Offline Ready', tone: 'ok' },
    update: { label: 'Update Available', tone: 'accent' }
  };

  function formatStatus(stateKey) {
    return STATES[stateKey] || STATES.unsupported;
  }

  return { STATES, formatStatus };
}));
