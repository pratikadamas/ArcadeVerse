(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UrlFilterPermalink = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function sanitizeToken(val) {
    return String(val || '').replace(/[<>"'`]/g, '').trim().slice(0, 64);
  }

  function encodeState(state) {
    const params = new URLSearchParams();
    ['category', 'sort', 'q', 'tag'].forEach((k) => {
      const v = sanitizeToken(state && state[k]);
      if (v) params.set(k, v);
    });
    const str = params.toString();
    return str ? `#${str}` : '';
  }

  function decodeState(hashStr) {
    const clean = String(hashStr || '').replace(/^#/, '');
    const params = new URLSearchParams(clean);
    return {
      category: sanitizeToken(params.get('category')),
      sort: sanitizeToken(params.get('sort')),
      q: sanitizeToken(params.get('q')),
      tag: sanitizeToken(params.get('tag'))
    };
  }

  return { sanitizeToken, encodeState, decodeState };
}));
