(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGlobGitignoreMatcher = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizePath(p) {
    if (typeof p !== 'string') {
      throw new Error('Path must be a string.');
    }
    var s = p.replace(/\\/g, '/').replace(/\/+/g, '/');
    if (s.startsWith('./')) s = s.slice(2);
    if (s.startsWith('/')) s = s.slice(1);
    return s;
  }

  function tokenizeSegment(pattern) {
    var tokens = [];
    var i = 0;
    while (i < pattern.length) {
      var ch = pattern[i];
      if (ch === '\\' && i + 1 < pattern.length) {
        tokens.push({ type: 'char', value: pattern[i + 1] });
        i += 2;
      } else if (ch === '*') {
        while (i + 1 < pattern.length && pattern[i + 1] === '*') {
          i++;
        }
        tokens.push({ type: 'star' });
        i++;
      } else if (ch === '?') {
        tokens.push({ type: 'qmark' });
        i++;
      } else if (ch === '[') {
        var j = i + 1;
        var negate = false;
        if (j < pattern.length && (pattern[j] === '!' || pattern[j] === '^')) {
          negate = true;
          j++;
        }
        var ranges = [];
        var chars = '';
        var closed = false;
        if (j < pattern.length && pattern[j] === ']') {
          chars += ']';
          j++;
        }
        while (j < pattern.length) {
          if (pattern[j] === ']') {
            closed = true;
            j++;
            break;
          }
          if (j + 2 < pattern.length && pattern[j + 1] === '-' && pattern[j + 2] !== ']') {
            ranges.push([pattern.charCodeAt(j), pattern.charCodeAt(j + 2)]);
            j += 3;
          } else {
            chars += pattern[j];
            j++;
          }
        }
        if (closed) {
          tokens.push({ type: 'class', negate: negate, ranges: ranges, chars: chars });
          i = j;
        } else {
          tokens.push({ type: 'char', value: '[' });
          i++;
        }
      } else {
        tokens.push({ type: 'char', value: ch });
        i++;
      }
    }
    return tokens;
  }

  function matchToken(tok, ch) {
    if (tok.type === 'qmark') return true;
    if (tok.type === 'char') return tok.value === ch;
    if (tok.type === 'class') {
      var code = ch.charCodeAt(0);
      var matched = tok.chars.indexOf(ch) !== -1;
      if (!matched) {
        for (var r = 0; r < tok.ranges.length; r++) {
          if (code >= tok.ranges[r][0] && code <= tok.ranges[r][1]) {
            matched = true;
            break;
          }
        }
      }
      return tok.negate ? !matched : matched;
    }
    return false;
  }

  /**
   * Linear-time iterative two-pointer glob segment matcher (no catastrophic backtracking).
   */
  function matchSegmentTokens(tokens, str) {
    var ti = 0;
    var si = 0;
    var starTi = -1;
    var starSi = -1;

    while (si < str.length) {
      if (ti < tokens.length && tokens[ti].type === 'star') {
        starTi = ti;
        starSi = si;
        ti++;
      } else if (ti < tokens.length && matchToken(tokens[ti], str[si])) {
        ti++;
        si++;
      } else if (starTi !== -1) {
        starSi++;
        si = starSi;
        ti = starTi + 1;
      } else {
        return false;
      }
    }

    while (ti < tokens.length && tokens[ti].type === 'star') {
      ti++;
    }
    return ti === tokens.length;
  }

  /**
   * Linear-time iterative two-pointer segment-array matcher supporting '**'.
   */
  function matchSegments(patternSegs, pathSegs) {
    var pi = 0;
    var si = 0;
    var starPi = -1;
    var starSi = -1;

    while (si < pathSegs.length) {
      if (pi < patternSegs.length && patternSegs[pi].isGlobstar) {
        starPi = pi;
        starSi = si;
        pi++;
      } else if (pi < patternSegs.length && matchSegmentTokens(patternSegs[pi].tokens, pathSegs[si])) {
        pi++;
        si++;
      } else if (starPi !== -1) {
        starSi++;
        si = starSi;
        pi = starPi + 1;
      } else {
        return false;
      }
    }

    while (pi < patternSegs.length && patternSegs[pi].isGlobstar) {
      pi++;
    }
    return pi === patternSegs.length;
  }

  function stripTrailingUnescapedSpaces(line) {
    var end = line.length;
    while (end > 0 && line[end - 1] === ' ') {
      if (end >= 2 && line[end - 2] === '\\') {
        break;
      }
      end--;
    }
    return line.slice(0, end);
  }

  function compileRule(rawLine) {
    var line = rawLine.replace(/\r$/, '');
    if (!line || line.trim() === '') return null;
    if (line[0] === '#') return null;

    line = stripTrailingUnescapedSpaces(line);
    if (!line) return null;

    var negated = false;
    if (line[0] === '!') {
      negated = true;
      line = line.slice(1);
    } else if (line.startsWith('\\!') || line.startsWith('\\#')) {
      line = line.slice(1);
    }

    if (!line) return null;

    var dirOnly = false;
    if (line.endsWith('/') && !line.endsWith('\\/')) {
      dirOnly = true;
      line = line.slice(0, -1);
    }

    if (!line) return null;

    var anchored = line.indexOf('/') !== -1;
    if (line.startsWith('/')) {
      line = line.slice(1);
    }

    var rawSegs = line.split('/').filter(function (s) { return s.length > 0; });
    var patternSegs = rawSegs.map(function (seg) {
      if (seg === '**') {
        return { isGlobstar: true, tokens: [] };
      }
      return { isGlobstar: false, tokens: tokenizeSegment(seg) };
    });

    if (!anchored) {
      patternSegs.unshift({ isGlobstar: true, tokens: [] });
    }

    return {
      raw: rawLine,
      negated: negated,
      dirOnly: dirOnly,
      anchored: anchored,
      segments: patternSegs,
      match: function (filePath, isDir) {
        var norm = normalizePath(filePath);
        var hasTrailingSlash = filePath.replace(/\\/g, '/').endsWith('/');
        var effectiveDir = Boolean(isDir || hasTrailingSlash);
        var clean = norm.endsWith('/') ? norm.slice(0, -1) : norm;
        if (!clean) return false;
        var pathSegs = clean.split('/');

        if (dirOnly) {
          if (effectiveDir && matchSegments(patternSegs, pathSegs)) {
            return true;
          }
          // Also match files inside a matched directory prefix
          for (var k = 1; k < pathSegs.length; k++) {
            if (matchSegments(patternSegs, pathSegs.slice(0, k))) {
              return true;
            }
          }
          return false;
        }

        if (matchSegments(patternSegs, pathSegs)) {
          return true;
        }
        // If a parent directory matches an unnegated rule, files inside it are ignored
        if (!negated) {
          for (var m = 1; m < pathSegs.length; m++) {
            if (matchSegments(patternSegs, pathSegs.slice(0, m))) {
              return true;
            }
          }
        }
        return false;
      }
    };
  }

  function compileGitignore(text) {
    if (typeof text !== 'string') {
      throw new Error('Gitignore content must be a string.');
    }
    var lines = text.split('\n');
    var rules = [];
    for (var i = 0; i < lines.length; i++) {
      var rule = compileRule(lines[i]);
      if (rule) rules.push(rule);
    }
    return rules;
  }

  function evaluatePath(rules, filePath, isDir) {
    var ignored = false;
    var matchedRule = null;
    var trace = [];

    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.match(filePath, isDir)) {
        ignored = !r.negated;
        matchedRule = r.raw;
        trace.push({ rule: r.raw, negated: r.negated, ignored: ignored });
      }
    }

    return {
      path: normalizePath(filePath),
      ignored: ignored,
      matchedRule: matchedRule,
      trace: trace
    };
  }

  function filterPaths(rules, paths) {
    if (!Array.isArray(paths)) {
      throw new Error('Paths must be an array.');
    }
    return paths.filter(function (entry) {
      var p = typeof entry === 'string' ? entry : entry.path;
      var isDir = typeof entry === 'object' && entry !== null ? Boolean(entry.isDir) : false;
      return !evaluatePath(rules, p, isDir).ignored;
    });
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var defaultRules = opts.rules || [
      '# Build & logs',
      '*.log',
      '!important.log',
      'dist/',
      '/root-only.txt',
      'src/**/temp-[0-9].js'
    ].join('\n');

    var defaultPaths = opts.paths || [
      'app.log',
      'important.log',
      'dist/bundle.js',
      'root-only.txt',
      'nested/root-only.txt',
      'src/utils/temp-4.js',
      'src/index.js'
    ].join('\n');

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'ggm-root';

    rootEl.innerHTML =
      '<div class="ggm-header">' +
      '  <div class="ggm-title">Glob & Gitignore Pattern Matcher</div>' +
      '</div>' +
      '<div class="ggm-grid">' +
      '  <div class="ggm-panel">' +
      '    <label class="ggm-label" for="ggm-rules">.gitignore Rules</label>' +
      '    <textarea id="ggm-rules" class="ggm-textarea" rows="8"></textarea>' +
      '  </div>' +
      '  <div class="ggm-panel">' +
      '    <label class="ggm-label" for="ggm-paths">Candidate Paths (one per line)</label>' +
      '    <textarea id="ggm-paths" class="ggm-textarea" rows="8"></textarea>' +
      '  </div>' +
      '</div>' +
      '<div class="ggm-results"></div>';

    container.appendChild(rootEl);

    var rulesEl = rootEl.querySelector('#ggm-rules');
    var pathsEl = rootEl.querySelector('#ggm-paths');
    var resultsEl = rootEl.querySelector('.ggm-results');
    rulesEl.value = defaultRules;
    pathsEl.value = defaultPaths;

    function update() {
      var rules = compileGitignore(rulesEl.value);
      var lines = pathsEl.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      resultsEl.innerHTML = lines.map(function (p) {
        var res = evaluatePath(rules, p, p.endsWith('/'));
        var cls = res.ignored ? 'ggm-ignored' : 'ggm-kept';
        var badge = res.ignored ? 'IGNORED' : 'KEPT';
        var ruleNote = res.matchedRule ? ' (' + res.matchedRule + ')' : '';
        return '<div class="ggm-row ' + cls + '">' +
          '<span class="ggm-badge">' + badge + '</span>' +
          '<span class="ggm-path">' + p + '</span>' +
          '<span class="ggm-rule">' + ruleNote + '</span>' +
          '</div>';
      }).join('');
    }

    rulesEl.addEventListener('input', update);
    pathsEl.addEventListener('input', update);
    update();

    return {
      update: update,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    normalizePath: normalizePath,
    compileGitignore: compileGitignore,
    evaluatePath: evaluatePath,
    filterPaths: filterPaths,
    mount: mount
  };
}));
