(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CardThumbFallbackBanner = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getInitials(title) {
    const words = String(title || 'AV').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'AV';
  }

  function buildPlaceholderSvg(title, category) {
    const safeInitials = escapeXml(getInitials(title));
    const safeCat = escapeXml(category || 'arcade');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#0f172a"/><text x="160" y="96" text-anchor="middle" fill="#38bdf8" font-family="system-ui,sans-serif" font-size="42" font-weight="700">${safeInitials}</text><text x="160" y="130" text-anchor="middle" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="14">${safeCat}</text></svg>`;
  }

  return { escapeXml, getInitials, buildPlaceholderSvg };
}));
