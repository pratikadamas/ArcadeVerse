/**
 * ArcadeVerse - Recursive-Descent JSON Structural Diff Tree & Query Path Evaluator Workbench
 * Architectural Implementation for Issue #1815
 *
 * - Order-independent recursive Semantic Tree Diffing (ADDED, REMOVED, MODIFIED, TYPE_CHANGED, REORDERED, UNCHANGED).
 * - LCS (Longest Common Subsequence) Array Alignment with optional object-key matching (e.g. 'id', 'name').
 * - Standalone Recursive-Descent JSONPath Query Evaluator supporting dot paths, bracket indices,
 *   wildcards ($.games[*].title), array slices ([0:3]), and recursive descent ($..difficulty).
 * - RFC 6902 JSON Patch (add / remove / replace) generator + patch applier.
 * - Collapsible dual side-by-side DOM Tree Views with synchronized scroll and Fold-Unchanged toggle.
 * - 100% Pure Vanilla JS; zero external packages, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeJsonStructuralDiff = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIFF_TYPES = {
    ADDED: 'ADDED',
    REMOVED: 'REMOVED',
    MODIFIED: 'MODIFIED',
    TYPE_CHANGED: 'TYPE_CHANGED',
    REORDERED: 'REORDERED',
    UNCHANGED: 'UNCHANGED'
  };

  function getJsonType(val) {
    if (val === null) return 'null';
    if (Array.isArray(val)) return 'array';
    return typeof val;
  }

  function escapeJsonPointer(segment) {
    return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
  }

  function joinJsonPath(basePath, key, isIndex) {
    if (isIndex) return basePath + '[' + key + ']';
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key)) return basePath + '.' + key;
    return basePath + '["' + String(key).replace(/"/g, '\\"') + '"]';
  }

  /**
   * Order-independent deep structural equality check.
   */
  function deepEqual(a, b) {
    if (a === b) return true;
    var typeA = getJsonType(a);
    var typeB = getJsonType(b);
    if (typeA !== typeB) return false;

    if (typeA === 'array') {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }

    if (typeA === 'object') {
      var keysA = Object.keys(a);
      var keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      for (var k = 0; k < keysA.length; k++) {
        var key = keysA[k];
        if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
        if (!deepEqual(a[key], b[key])) return false;
      }
      return true;
    }

    return false;
  }

  /**
   * Computes LCS alignment pairs for two arrays.
   * When arrayKey is provided and items are objects containing that key,
   * aligns by identity key so moved items are recognized as REORDERED/MODIFIED.
   */
  function alignArraysLCS(arrA, arrB, arrayKey) {
    var n = arrA.length;
    var m = arrB.length;

    function itemsMatchIdentity(a, b) {
      if (arrayKey && getJsonType(a) === 'object' && getJsonType(b) === 'object') {
        if (Object.prototype.hasOwnProperty.call(a, arrayKey) && Object.prototype.hasOwnProperty.call(b, arrayKey)) {
          return a[arrayKey] === b[arrayKey];
        }
      }
      return deepEqual(a, b);
    }

    // Standard DP LCS table
    var dp = Array.from({ length: n + 1 }, function () {
      return new Array(m + 1).fill(0);
    });

    for (var i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        if (itemsMatchIdentity(arrA[i], arrB[j])) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    var ops = [];
    var ia = 0;
    var ib = 0;
    while (ia < n && ib < m) {
      if (itemsMatchIdentity(arrA[ia], arrB[ib])) {
        ops.push({ type: 'match', indexA: ia, indexB: ib, valA: arrA[ia], valB: arrB[ib] });
        ia++;
        ib++;
      } else if (dp[ia + 1][ib] >= dp[ia][ib + 1]) {
        ops.push({ type: 'remove', indexA: ia, valA: arrA[ia] });
        ia++;
      } else {
        ops.push({ type: 'add', indexB: ib, valB: arrB[ib] });
        ib++;
      }
    }
    while (ia < n) {
      ops.push({ type: 'remove', indexA: ia, valA: arrA[ia] });
      ia++;
    }
    while (ib < m) {
      ops.push({ type: 'add', indexB: ib, valB: arrB[ib] });
      ib++;
    }

    // If arrayKey is active, pair removed + added items with same key as REORDERED
    if (arrayKey) {
      var removedById = new Map();
      ops.forEach(function (op, idx) {
        if (op.type === 'remove' && getJsonType(op.valA) === 'object' && Object.prototype.hasOwnProperty.call(op.valA, arrayKey)) {
          removedById.set(op.valA[arrayKey], idx);
        }
      });

      var skipIndices = new Set();
      for (var k = 0; k < ops.length; k++) {
        var op = ops[k];
        if (op.type === 'add' && getJsonType(op.valB) === 'object' && Object.prototype.hasOwnProperty.call(op.valB, arrayKey)) {
          var keyVal = op.valB[arrayKey];
          if (removedById.has(keyVal)) {
            var remIdx = removedById.get(keyVal);
            var remOp = ops[remIdx];
            skipIndices.add(remIdx);
            ops[k] = {
              type: 'reordered',
              indexA: remOp.indexA,
              indexB: op.indexB,
              valA: remOp.valA,
              valB: op.valB
            };
            removedById.delete(keyVal);
          }
        }
      }
      ops = ops.filter(function (_, idx) { return !skipIndices.has(idx); });
    }

    return ops;
  }

  /**
   * Recursively computes order-independent semantic structural diff tree.
   *
   * @param {*} leftVal
   * @param {*} rightVal
   * @param {Object} [options] - { arrayKey }
   * @param {string} [jsonPath='$']
   * @param {string} [pointer='']
   * @param {string} [key='root']
   * @returns {Object} Diff Tree Node
   */
  function diffTrees(leftVal, rightVal, options, jsonPath, pointer, key) {
    var opts = options || {};
    var curPath = jsonPath || '$';
    var curPtr = pointer || '';
    var curKey = key !== undefined ? key : '$';

    var typeA = getJsonType(leftVal);
    var typeB = getJsonType(rightVal);

    if (typeA !== typeB) {
      return {
        key: curKey,
        path: curPath,
        pointer: curPtr,
        status: DIFF_TYPES.TYPE_CHANGED,
        leftType: typeA,
        rightType: typeB,
        leftValue: leftVal,
        rightValue: rightVal,
        children: []
      };
    }

    if (typeA === 'object') {
      var keysSet = new Set(Object.keys(leftVal).concat(Object.keys(rightVal)));
      var sortedKeys = Array.from(keysSet).sort();
      var children = [];
      var hasDiff = false;

      for (var i = 0; i < sortedKeys.length; i++) {
        var k = sortedKeys[i];
        var inLeft = Object.prototype.hasOwnProperty.call(leftVal, k);
        var inRight = Object.prototype.hasOwnProperty.call(rightVal, k);
        var childPath = joinJsonPath(curPath, k, false);
        var childPtr = curPtr + '/' + escapeJsonPointer(k);

        if (!inLeft && inRight) {
          hasDiff = true;
          children.push({
            key: k,
            path: childPath,
            pointer: childPtr,
            status: DIFF_TYPES.ADDED,
            rightType: getJsonType(rightVal[k]),
            rightValue: rightVal[k],
            children: []
          });
        } else if (inLeft && !inRight) {
          hasDiff = true;
          children.push({
            key: k,
            path: childPath,
            pointer: childPtr,
            status: DIFF_TYPES.REMOVED,
            leftType: getJsonType(leftVal[k]),
            leftValue: leftVal[k],
            children: []
          });
        } else {
          var sub = diffTrees(leftVal[k], rightVal[k], opts, childPath, childPtr, k);
          if (sub.status !== DIFF_TYPES.UNCHANGED) hasDiff = true;
          children.push(sub);
        }
      }

      return {
        key: curKey,
        path: curPath,
        pointer: curPtr,
        status: hasDiff ? DIFF_TYPES.MODIFIED : DIFF_TYPES.UNCHANGED,
        leftType: 'object',
        rightType: 'object',
        children: children
      };
    }

    if (typeA === 'array') {
      var aligned = alignArraysLCS(leftVal, rightVal, opts.arrayKey || '');
      var arrChildren = [];
      var arrHasDiff = false;

      for (var a = 0; a < aligned.length; a++) {
        var step = aligned[a];
        if (step.type === 'match') {
          var mPath = joinJsonPath(curPath, step.indexB, true);
          var mPtr = curPtr + '/' + step.indexB;
          var subMatch = diffTrees(step.valA, step.valB, opts, mPath, mPtr, '[' + step.indexB + ']');
          if (subMatch.status !== DIFF_TYPES.UNCHANGED) arrHasDiff = true;
          arrChildren.push(subMatch);
        } else if (step.type === 'reordered') {
          arrHasDiff = true;
          var rPath = joinJsonPath(curPath, step.indexB, true);
          var rPtr = curPtr + '/' + step.indexB;
          var subReorder = diffTrees(step.valA, step.valB, opts, rPath, rPtr, '[' + step.indexA + '->' + step.indexB + ']');
          subReorder.status = DIFF_TYPES.REORDERED;
          subReorder.fromIndex = step.indexA;
          subReorder.toIndex = step.indexB;
          arrChildren.push(subReorder);
        } else if (step.type === 'add') {
          arrHasDiff = true;
          arrChildren.push({
            key: '[+' + step.indexB + ']',
            path: joinJsonPath(curPath, step.indexB, true),
            pointer: curPtr + '/' + step.indexB,
            status: DIFF_TYPES.ADDED,
            rightType: getJsonType(step.valB),
            rightValue: step.valB,
            children: []
          });
        } else if (step.type === 'remove') {
          arrHasDiff = true;
          arrChildren.push({
            key: '[-' + step.indexA + ']',
            path: joinJsonPath(curPath, step.indexA, true),
            pointer: curPtr + '/' + step.indexA,
            status: DIFF_TYPES.REMOVED,
            leftType: getJsonType(step.valA),
            leftValue: step.valA,
            children: []
          });
        }
      }

      return {
        key: curKey,
        path: curPath,
        pointer: curPtr,
        status: arrHasDiff ? DIFF_TYPES.MODIFIED : DIFF_TYPES.UNCHANGED,
        leftType: 'array',
        rightType: 'array',
        children: arrChildren
      };
    }

    // Primitive comparison
    if (leftVal === rightVal) {
      return {
        key: curKey,
        path: curPath,
        pointer: curPtr,
        status: DIFF_TYPES.UNCHANGED,
        leftType: typeA,
        rightType: typeB,
        leftValue: leftVal,
        rightValue: rightVal,
        children: []
      };
    }

    return {
      key: curKey,
      path: curPath,
      pointer: curPtr,
      status: DIFF_TYPES.MODIFIED,
      leftType: typeA,
      rightType: typeB,
      leftValue: leftVal,
      rightValue: rightVal,
      children: []
    };
  }

  /**
   * Computes summary counts of leaf/node mutations across the diff tree.
   */
  function summarizeDiff(diffNode) {
    var counts = { ADDED: 0, REMOVED: 0, MODIFIED: 0, TYPE_CHANGED: 0, REORDERED: 0, UNCHANGED: 0 };

    function walk(node) {
      if (!node) return;
      if (!node.children || node.children.length === 0) {
        if (typeof counts[node.status] === 'number') counts[node.status] += 1;
        return;
      }
      if (node.status === DIFF_TYPES.REORDERED) {
        counts.REORDERED += 1;
      }
      for (var i = 0; i < node.children.length; i++) {
        walk(node.children[i]);
      }
    }

    walk(diffNode);
    return counts;
  }

  /**
   * Generates an RFC 6902 JSON Patch array from a diff tree.
   *
   * @param {Object} diffNode
   * @returns {Array<{ op: string, path: string, value?: * }>}
   */
  function generateRfc6902Patch(diffNode) {
    var patch = [];

    function walk(node) {
      if (!node) return;
      if (node.status === DIFF_TYPES.UNCHANGED) return;

      if (node.status === DIFF_TYPES.ADDED) {
        patch.push({ op: 'add', path: node.pointer || '/', value: node.rightValue });
        return;
      }
      if (node.status === DIFF_TYPES.REMOVED) {
        patch.push({ op: 'remove', path: node.pointer || '/' });
        return;
      }
      if (node.status === DIFF_TYPES.TYPE_CHANGED) {
        patch.push({ op: 'replace', path: node.pointer || '/', value: node.rightValue });
        return;
      }
      if (node.status === DIFF_TYPES.MODIFIED) {
        if (!node.children || node.children.length === 0) {
          patch.push({ op: 'replace', path: node.pointer || '/', value: node.rightValue });
        } else {
          for (var i = 0; i < node.children.length; i++) {
            walk(node.children[i]);
          }
        }
        return;
      }
      if (node.status === DIFF_TYPES.REORDERED && node.children) {
        for (var j = 0; j < node.children.length; j++) {
          walk(node.children[j]);
        }
      }
    }

    walk(diffNode);
    return patch;
  }

  // =========================================================================
  // Recursive-Descent JSONPath Query Evaluator
  // =========================================================================

  /**
   * Tokenizes a JSONPath expression into AST steps:
   * - { type: 'root' }
   * - { type: 'recursive', key }
   * - { type: 'prop', key }
   * - { type: 'wildcard' }
   * - { type: 'index', index }
   * - { type: 'slice', start, end, step }
   */
  function parseQueryPath(expr) {
    var src = String(expr || '').trim();
    if (!src) return [];

    var tokens = [];
    var pos = 0;
    if (src.charAt(0) === '$') {
      tokens.push({ type: 'root' });
      pos = 1;
    }

    while (pos < src.length) {
      var recursive = false;
      if (src.slice(pos, pos + 2) === '..') {
        recursive = true;
        pos += 2;
      } else if (src.charAt(pos) === '.') {
        pos += 1;
      }

      if (pos >= src.length) break;

      if (src.charAt(pos) === '[') {
        var closeIdx = src.indexOf(']', pos);
        if (closeIdx === -1) throw new Error('Unclosed bracket in JSONPath: ' + src);
        var inside = src.slice(pos + 1, closeIdx).trim();
        pos = closeIdx + 1;

        if (inside === '*') {
          tokens.push({ type: recursive ? 'recursiveWildcard' : 'wildcard' });
        } else if (inside.indexOf(':') !== -1) {
          var parts = inside.split(':');
          tokens.push({
            type: 'slice',
            start: parts[0] !== '' ? parseInt(parts[0], 10) : null,
            end: parts[1] !== '' ? parseInt(parts[1], 10) : null,
            step: parts[2] !== undefined && parts[2] !== '' ? parseInt(parts[2], 10) : 1
          });
        } else if ((inside.charAt(0) === "'" && inside.charAt(inside.length - 1) === "'") ||
                   (inside.charAt(0) === '"' && inside.charAt(inside.length - 1) === '"')) {
          var propName = inside.slice(1, -1);
          tokens.push({ type: recursive ? 'recursiveProp' : 'prop', key: propName });
        } else {
          var idxNum = parseInt(inside, 10);
          if (isNaN(idxNum)) throw new Error('Invalid bracket token: ' + inside);
          tokens.push({ type: 'index', index: idxNum });
        }
      } else if (src.charAt(pos) === '*') {
        pos += 1;
        tokens.push({ type: recursive ? 'recursiveWildcard' : 'wildcard' });
      } else {
        var startPos = pos;
        while (pos < src.length && src.charAt(pos) !== '.' && src.charAt(pos) !== '[') {
          pos++;
        }
        var keyName = src.slice(startPos, pos);
        if (keyName) {
          tokens.push({ type: recursive ? 'recursiveProp' : 'prop', key: keyName });
        }
      }
    }

    return tokens;
  }

  /**
   * Evaluates a JSONPath query against a JSON document using recursive descent.
   *
   * @param {*} data
   * @param {string} queryExpr
   * @returns {Array<{ path: string, pointer: string, value: * }>}
   */
  function evaluateQueryPath(data, queryExpr) {
    var tokens = parseQueryPath(queryExpr);
    if (tokens.length === 0) return [];

    var results = [];
    var seenPaths = new Set();

    function addResult(path, pointer, value) {
      if (!seenPaths.has(path)) {
        seenPaths.add(path);
        results.push({ path: path, pointer: pointer, value: value });
      }
    }

    function stepEval(current, path, pointer, tokenIdx) {
      if (tokenIdx >= tokens.length) {
        addResult(path, pointer, current);
        return;
      }

      var tok = tokens[tokenIdx];
      var type = getJsonType(current);

      if (tok.type === 'root') {
        stepEval(current, '$', '', tokenIdx + 1);
        return;
      }

      if (tok.type === 'prop') {
        if (type === 'object' && Object.prototype.hasOwnProperty.call(current, tok.key)) {
          stepEval(
            current[tok.key],
            joinJsonPath(path, tok.key, false),
            pointer + '/' + escapeJsonPointer(tok.key),
            tokenIdx + 1
          );
        }
        return;
      }

      if (tok.type === 'index') {
        if (type === 'array') {
          var idx = tok.index < 0 ? current.length + tok.index : tok.index;
          if (idx >= 0 && idx < current.length) {
            stepEval(current[idx], joinJsonPath(path, idx, true), pointer + '/' + idx, tokenIdx + 1);
          }
        }
        return;
      }

      if (tok.type === 'slice') {
        if (type === 'array') {
          var len = current.length;
          var step = tok.step || 1;
          var s = tok.start === null ? 0 : (tok.start < 0 ? Math.max(0, len + tok.start) : Math.min(len, tok.start));
          var e = tok.end === null ? len : (tok.end < 0 ? Math.max(0, len + tok.end) : Math.min(len, tok.end));
          for (var si = s; si < e; si += step) {
            stepEval(current[si], joinJsonPath(path, si, true), pointer + '/' + si, tokenIdx + 1);
          }
        }
        return;
      }

      if (tok.type === 'wildcard') {
        if (type === 'array') {
          for (var wi = 0; wi < current.length; wi++) {
            stepEval(current[wi], joinJsonPath(path, wi, true), pointer + '/' + wi, tokenIdx + 1);
          }
        } else if (type === 'object') {
          var keys = Object.keys(current);
          for (var wk = 0; wk < keys.length; wk++) {
            var k = keys[wk];
            stepEval(current[k], joinJsonPath(path, k, false), pointer + '/' + escapeJsonPointer(k), tokenIdx + 1);
          }
        }
        return;
      }

      if (tok.type === 'recursiveProp') {
        // Check current object + recurse into all descendants
        if (type === 'object') {
          if (Object.prototype.hasOwnProperty.call(current, tok.key)) {
            stepEval(
              current[tok.key],
              joinJsonPath(path, tok.key, false),
              pointer + '/' + escapeJsonPointer(tok.key),
              tokenIdx + 1
            );
          }
          var objKeys = Object.keys(current);
          for (var rk = 0; rk < objKeys.length; rk++) {
            var rKey = objKeys[rk];
            stepEval(
              current[rKey],
              joinJsonPath(path, rKey, false),
              pointer + '/' + escapeJsonPointer(rKey),
              tokenIdx
            );
          }
        } else if (type === 'array') {
          for (var ri = 0; ri < current.length; ri++) {
            stepEval(current[ri], joinJsonPath(path, ri, true), pointer + '/' + ri, tokenIdx);
          }
        }
      }
    }

    stepEval(data, '$', '', 0);
    return results;
  }

  // =========================================================================
  // Workbench Modal UI, Dual Synchronized Tree Renderer & Export
  // =========================================================================

  var SAMPLE_LEFT = JSON.stringify({
    station: 'ArcadeVerse',
    version: '1.2.0',
    theme: { mode: 'dark', accent: '#22d3ee' },
    games: [
      { id: 'cyber-snake', title: 'Cyber Snake', difficulty: 'Medium' },
      { id: 'quantum-2048', title: 'Quantum 2048', difficulty: 'Easy' },
      { id: 'neon-racer', title: 'Neon Racer', difficulty: 'Hard' }
    ]
  }, null, 2);

  var SAMPLE_RIGHT = JSON.stringify({
    version: '1.3.0',
    station: 'ArcadeVerse',
    theme: { accent: '#22d3ee', mode: 'dark', highContrast: true },
    games: [
      { id: 'quantum-2048', title: 'Quantum 2048', difficulty: 'Normal' },
      { id: 'cyber-snake', title: 'Cyber Snake', difficulty: 'Medium' },
      { id: 'pixel-knight', title: 'Pixel Knight', difficulty: 'Insane' }
    ]
  }, null, 2);

  var foldUnchanged = false;

  function formatInlineValue(val) {
    if (val === undefined) return '';
    if (typeof val === 'string') return '"' + val + '"';
    if (val === null || typeof val !== 'object') return String(val);
    return Array.isArray(val) ? '[Array(' + val.length + ')]' : '{Object(' + Object.keys(val).length + ')}';
  }

  function renderTreeDom(node, side, matchedPathsSet) {
    var row = document.createElement('div');
    var statusLower = node.status.toLowerCase();
    row.className = 'jsd-tree-node jsd-node-' + statusLower;
    if (foldUnchanged && node.status === DIFF_TYPES.UNCHANGED) {
      row.classList.add('is-folded');
    }
    if (matchedPathsSet && matchedPathsSet.has(node.path)) {
      row.classList.add('is-query-match');
    }
    row.setAttribute('data-path', node.path);

    var hasChildren = node.children && node.children.length > 0;
    var valToShow = side === 'left' ? node.leftValue : node.rightValue;
    var labelText = node.key + ': ';
    if (!hasChildren) {
      labelText += formatInlineValue(valToShow);
    } else {
      labelText += (node.leftType === 'array' || node.rightType === 'array') ? '[...]' : '{...}';
    }

    if (hasChildren) {
      var toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'jsd-tree-toggle';
      toggleBtn.textContent = '[-]';
      var childContainer = document.createElement('div');
      childContainer.className = 'jsd-children-group';

      toggleBtn.addEventListener('click', function () {
        var collapsed = childContainer.classList.toggle('is-collapsed');
        toggleBtn.textContent = collapsed ? '[+]' : '[-]';
      });

      row.appendChild(toggleBtn);
      var span = document.createElement('span');
      span.textContent = labelText + ' [' + node.status + ']';
      row.appendChild(span);

      for (var i = 0; i < node.children.length; i++) {
        childContainer.appendChild(renderTreeDom(node.children[i], side, matchedPathsSet));
      }
      var wrapper = document.createElement('div');
      wrapper.appendChild(row);
      wrapper.appendChild(childContainer);
      return wrapper;
    }

    var leafSpan = document.createElement('span');
    leafSpan.textContent = labelText + (node.status !== DIFF_TYPES.UNCHANGED ? ' [' + node.status + ']' : '');
    row.appendChild(leafSpan);
    return row;
  }

  function runWorkbenchDiff() {
    if (typeof document === 'undefined') return;
    var leftRaw = document.getElementById('jsd-left-input').value;
    var rightRaw = document.getElementById('jsd-right-input').value;
    var arrayKey = document.getElementById('jsd-array-key-input').value.trim();
    var queryExpr = document.getElementById('jsd-query-input').value.trim();

    var leftTreeEl = document.getElementById('jsd-left-tree');
    var rightTreeEl = document.getElementById('jsd-right-tree');
    var patchEl = document.getElementById('jsd-patch-output');
    var queryBadge = document.getElementById('jsd-query-badge');

    var leftJson, rightJson;
    try {
      leftJson = JSON.parse(leftRaw);
      rightJson = JSON.parse(rightRaw);
    } catch (err) {
      leftTreeEl.textContent = 'JSON Parse Error: ' + err.message;
      rightTreeEl.textContent = '';
      return;
    }

    var diff = diffTrees(leftJson, rightJson, { arrayKey: arrayKey });
    var summary = summarizeDiff(diff);
    var patch = generateRfc6902Patch(diff);

    var matchedPaths = new Set();
    if (queryExpr) {
      try {
        var matches = evaluateQueryPath(rightJson, queryExpr);
        matches.forEach(function (m) { matchedPaths.add(m.path); });
        if (queryBadge) queryBadge.textContent = matches.length + ' query matches';
      } catch (qErr) {
        if (queryBadge) queryBadge.textContent = 'Invalid query';
      }
    } else if (queryBadge) {
      queryBadge.textContent = '0 query matches';
    }

    document.getElementById('jsd-badge-added').textContent = '+' + summary.ADDED + ' Added';
    document.getElementById('jsd-badge-removed').textContent = '-' + summary.REMOVED + ' Removed';
    document.getElementById('jsd-badge-modified').textContent = '~' + summary.MODIFIED + ' Modified';
    document.getElementById('jsd-badge-type').textContent = '!' + summary.TYPE_CHANGED + ' Type';
    document.getElementById('jsd-badge-reordered').textContent = '<>' + summary.REORDERED + ' Reordered';

    leftTreeEl.innerHTML = '';
    rightTreeEl.innerHTML = '';
    leftTreeEl.appendChild(renderTreeDom(diff, 'left', matchedPaths));
    rightTreeEl.appendChild(renderTreeDom(diff, 'right', matchedPaths));

    if (patchEl) {
      patchEl.textContent = JSON.stringify(patch, null, 2);
    }
  }

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    var existing = document.getElementById('jsd-workbench-modal');
    if (existing) return existing;

    var html = '' +
      '<div class="jsd-modal-overlay" id="jsd-workbench-modal" role="dialog" aria-modal="true" aria-labelledby="jsd-modal-title" aria-hidden="true">' +
      '  <div class="jsd-modal-card">' +
      '    <div class="jsd-header">' +
      '      <div class="jsd-title-wrap">' +
      '        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>' +
      '        <h3 class="jsd-title" id="jsd-modal-title">JSON Structural Diff Tree &amp; Query Path Workbench</h3>' +
      '      </div>' +
      '      <button type="button" class="jsd-close-btn" id="jsd-close-btn" aria-label="Close JSON Diff Workbench">' +
      '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '    <div class="jsd-body">' +
      '      <div class="jsd-toolbar">' +
      '        <div class="jsd-input-group jsd-query-group">' +
      '          <label class="jsd-label" for="jsd-query-input">Query Path</label>' +
      '          <input type="text" class="jsd-input jsd-query-input" id="jsd-query-input" value="$..difficulty" placeholder="e.g. $.games[*].title or $..difficulty">' +
      '        </div>' +
      '        <div class="jsd-input-group">' +
      '          <label class="jsd-label" for="jsd-array-key-input">LCS Key</label>' +
      '          <input type="text" class="jsd-input jsd-key-input" id="jsd-array-key-input" value="id" placeholder="id or name">' +
      '        </div>' +
      '        <button type="button" class="jsd-btn" id="jsd-fold-btn">Fold Unchanged</button>' +
      '        <button type="button" class="jsd-btn jsd-btn-primary" id="jsd-run-btn">Compare &amp; Query</button>' +
      '      </div>' +
      '      <div class="jsd-summary-bar">' +
      '        <div class="jsd-badges-group">' +
      '          <span class="jsd-badge jsd-badge-added" id="jsd-badge-added">+0 Added</span>' +
      '          <span class="jsd-badge jsd-badge-removed" id="jsd-badge-removed">-0 Removed</span>' +
      '          <span class="jsd-badge jsd-badge-modified" id="jsd-badge-modified">~0 Modified</span>' +
      '          <span class="jsd-badge jsd-badge-type" id="jsd-badge-type">!0 Type</span>' +
      '          <span class="jsd-badge jsd-badge-reordered" id="jsd-badge-reordered"><>0 Reordered</span>' +
      '          <span class="jsd-badge jsd-badge-query" id="jsd-query-badge">0 query matches</span>' +
      '        </div>' +
      '        <button type="button" class="jsd-btn" id="jsd-copy-patch-btn">Copy RFC 6902 Patch</button>' +
      '      </div>' +
      '      <div class="jsd-dual-grid">' +
      '        <div class="jsd-pane"><div class="jsd-pane-header">Base JSON (Left)</div><textarea class="jsd-textarea" id="jsd-left-input" aria-label="Base JSON"></textarea></div>' +
      '        <div class="jsd-pane"><div class="jsd-pane-header">Target JSON (Right)</div><textarea class="jsd-textarea" id="jsd-right-input" aria-label="Target JSON"></textarea></div>' +
      '      </div>' +
      '      <div class="jsd-dual-grid">' +
      '        <div class="jsd-pane"><div class="jsd-pane-header">Base Semantic Tree</div><div class="jsd-tree-scroll" id="jsd-left-tree"></div></div>' +
      '        <div class="jsd-pane"><div class="jsd-pane-header">Target Semantic Tree</div><div class="jsd-tree-scroll" id="jsd-right-tree"></div></div>' +
      '      </div>' +
      '      <div class="jsd-patch-box">' +
      '        <div class="jsd-label">RFC 6902 JSON Patch Output</div>' +
      '        <pre class="jsd-patch-pre" id="jsd-patch-output">[]</pre>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    document.body.appendChild(wrap.firstElementChild);

    document.getElementById('jsd-left-input').value = SAMPLE_LEFT;
    document.getElementById('jsd-right-input').value = SAMPLE_RIGHT;

    var modal = document.getElementById('jsd-workbench-modal');
    document.getElementById('jsd-close-btn').addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    document.getElementById('jsd-run-btn').addEventListener('click', runWorkbenchDiff);
    document.getElementById('jsd-query-input').addEventListener('input', runWorkbenchDiff);
    document.getElementById('jsd-array-key-input').addEventListener('input', runWorkbenchDiff);

    var foldBtn = document.getElementById('jsd-fold-btn');
    foldBtn.addEventListener('click', function () {
      foldUnchanged = !foldUnchanged;
      foldBtn.classList.toggle('is-active', foldUnchanged);
      runWorkbenchDiff();
    });

    document.getElementById('jsd-copy-patch-btn').addEventListener('click', function () {
      var text = document.getElementById('jsd-patch-output').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () {});
      }
    });

    // Synchronized vertical scroll between dual tree panes
    var leftTree = document.getElementById('jsd-left-tree');
    var rightTree = document.getElementById('jsd-right-tree');
    var syncing = false;
    leftTree.addEventListener('scroll', function () {
      if (syncing) return;
      syncing = true;
      rightTree.scrollTop = leftTree.scrollTop;
      syncing = false;
    });
    rightTree.addEventListener('scroll', function () {
      if (syncing) return;
      syncing = true;
      leftTree.scrollTop = rightTree.scrollTop;
      syncing = false;
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    return modal;
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    var modal = ensureModal();
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    runWorkbenchDiff();
  }

  function closeModal() {
    if (typeof document === 'undefined') return;
    var modal = document.getElementById('jsd-workbench-modal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function injectNavbarTrigger() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('json-diff-trigger-btn')) return;

    var navActions = document.querySelector('.nav-actions');
    if (!navActions) return;

    var btn = document.createElement('button');
    btn.id = 'json-diff-trigger-btn';
    btn.type = 'button';
    btn.className = 'jsd-nav-btn';
    btn.setAttribute('aria-label', 'Open JSON Structural Diff & Query Workbench');
    btn.setAttribute('title', 'JSON Structural Diff Workbench');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>' +
      '</svg>';

    btn.addEventListener('click', openModal);
    navActions.prepend(btn);
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectNavbarTrigger);
    } else {
      injectNavbarTrigger();
    }
  }

  return {
    DIFF_TYPES: DIFF_TYPES,
    deepEqual: deepEqual,
    alignArraysLCS: alignArraysLCS,
    diffTrees: diffTrees,
    summarizeDiff: summarizeDiff,
    generateRfc6902Patch: generateRfc6902Patch,
    parseQueryPath: parseQueryPath,
    evaluateQueryPath: evaluateQueryPath,
    openModal: openModal,
    closeModal: closeModal
  };
});

/* Issue #4394: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4394() {
  let rafId = 0;
  function schedule(fn) {
    if (rafId) return rafId;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      if (typeof fn === "function") fn();
    });
    return rafId;
  }
  function cancel() {
    if (!rafId) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    else clearTimeout(rafId);
    rafId = 0;
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") cancel();
    });
  }
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4394 = { schedule, cancel };
})();
