/**
 * Interactive SemVer 2.0.0 Range Resolver & Dependency Graph Conflict Lab
 * Pure Vanilla JS + CSS3 SemVer parser, precedence comparator, and ^/~/>= range matcher.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SemverResolverLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseSemver(str) {
    const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(String(str).trim());
    if (!m) throw new Error('Invalid SemVer: ' + str);
    return {
      major: parseInt(m[1], 10),
      minor: parseInt(m[2], 10),
      patch: parseInt(m[3], 10),
      prerelease: m[4] ? m[4].split('.') : []
    };
  }

  function compareSemver(aStr, bStr) {
    const a = typeof aStr === 'string' ? parseSemver(aStr) : aStr;
    const b = typeof bStr === 'string' ? parseSemver(bStr) : bStr;
    if (a.major !== b.major) return a.major - b.major;
    if (a.minor !== b.minor) return a.minor - b.minor;
    if (a.patch !== b.patch) return a.patch - b.patch;

    const ap = a.prerelease;
    const bp = b.prerelease;
    if (ap.length === 0 && bp.length === 0) return 0;
    if (ap.length === 0) return 1;
    if (bp.length === 0) return -1;

    const len = Math.max(ap.length, bp.length);
    for (let i = 0; i < len; i++) {
      if (i >= ap.length) return -1;
      if (i >= bp.length) return 1;
      const ai = ap[i], bi = bp[i];
      const an = /^\d+$/.test(ai), bn = /^\d+$/.test(bi);
      if (an && bn) {
        const diff = parseInt(ai, 10) - parseInt(bi, 10);
        if (diff !== 0) return diff;
      } else if (an !== bn) {
        return an ? -1 : 1;
      } else if (ai !== bi) {
        return ai < bi ? -1 : 1;
      }
    }
    return 0;
  }

  function satisfiesRange(versionStr, rangeStr) {
    const v = parseSemver(versionStr);
    const r = String(rangeStr).trim();
    if (r.startsWith('^')) {
      const base = parseSemver(r.slice(1));
      if (compareSemver(v, base) < 0) return false;
      if (base.major > 0) return v.major === base.major;
      if (base.minor > 0) return v.major === 0 && v.minor === base.minor;
      return v.major === 0 && v.minor === 0 && v.patch === base.patch;
    }
    if (r.startsWith('~')) {
      const base = parseSemver(r.slice(1));
      return compareSemver(v, base) >= 0 && v.major === base.major && v.minor === base.minor;
    }
    if (r.startsWith('>=')) return compareSemver(v, parseSemver(r.slice(2))) >= 0;
    if (r.startsWith('<')) return compareSemver(v, parseSemver(r.slice(1))) < 0;
    return compareSemver(v, parseSemver(r)) === 0;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'semver-lab-shell';

    const header = document.createElement('div');
    header.className = 'semver-lab-header';
    header.innerHTML = '<h2>SemVer 2.0.0 Range Resolver Lab</h2><p>Precedence Comparator &amp; Caret/Tilde Range Matcher</p>';

    const input = document.createElement('input');
    input.type = 'text';
    input.value = '^0.2.3';
    input.className = 'semver-lab-input';

    const output = document.createElement('pre');
    output.className = 'semver-lab-output';

    root.appendChild(header);
    root.appendChild(input);
    root.appendChild(output);
    container.appendChild(root);

    const candidates = ['0.2.2', '0.2.3', '0.2.9', '0.3.0', '1.0.0-alpha', '1.0.0'];

    function render() {
      const lines = candidates.map(function (c) {
        return c + ' -> ' + (satisfiesRange(c, input.value) ? 'MATCH' : 'REJECT');
      });
      output.textContent = lines.join('\n');
    }

    input.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    parseSemver: parseSemver,
    compareSemver: compareSemver,
    satisfiesRange: satisfiesRange,
    initUI: initUI
  };
}));
