(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HeaderScrollShadow = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function nextElevationState(currentlyElevated, scrollY, enterThreshold, exitThreshold) {
    const enter = enterThreshold ?? 24;
    const exit = exitThreshold ?? 8;
    if (!currentlyElevated && scrollY >= enter) return true;
    if (currentlyElevated && scrollY <= exit) return false;
    return currentlyElevated;
  }

  function attach(navbar) {
    if (!navbar || typeof window === 'undefined') return;
    let elevated = false;
    const onScroll = () => {
      const next = nextElevationState(elevated, window.scrollY || 0, 24, 8);
      if (next !== elevated) {
        elevated = next;
        navbar.classList.toggle('av-navbar-elevated', elevated);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  return { nextElevationState, attach };
}));
