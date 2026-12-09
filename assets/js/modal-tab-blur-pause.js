(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalTabBlurPause = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function nextPauseState(modalOpen, visibilityState, currentlyPaused) {
    if (!modalOpen) return false;
    if (visibilityState === 'hidden') return true;
    return Boolean(currentlyPaused);
  }

  return { nextPauseState };
}));
