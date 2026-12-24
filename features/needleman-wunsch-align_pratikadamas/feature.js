(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeNeedlemanWunschAlign = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function scoreAlignedPair(alignedA, alignedB, opts) {
    var options = opts || {};
    var match = options.match !== undefined ? options.match : 2;
    var mismatch = options.mismatch !== undefined ? options.mismatch : -1;
    var gapOpen = options.gapOpen !== undefined ? options.gapOpen : -3;
    var gapExtend = options.gapExtend !== undefined ? options.gapExtend : -1;

    var score = 0;
    var inGapA = false;
    var inGapB = false;

    for (var i = 0; i < alignedA.length; i++) {
      var a = alignedA[i];
      var b = alignedB[i];
      if (a === '-') {
        score += inGapA ? gapExtend : gapOpen;
        inGapA = true;
        inGapB = false;
      } else if (b === '-') {
        score += inGapB ? gapExtend : gapOpen;
        inGapB = true;
        inGapA = false;
      } else {
        score += a === b ? match : mismatch;
        inGapA = false;
        inGapB = false;
      }
    }
    return score;
  }

  function alignGotoh(seqA, seqB, opts) {
    var sA = typeof seqA === 'string' ? seqA : '';
    var sB = typeof seqB === 'string' ? seqB : '';
    var options = opts || {};
    var mode = options.mode === 'local' ? 'local' : 'global';
    var match = options.match !== undefined ? options.match : 2;
    var mismatch = options.mismatch !== undefined ? options.mismatch : -1;
    var gapOpen = options.gapOpen !== undefined ? options.gapOpen : -3;
    var gapExtend = options.gapExtend !== undefined ? options.gapExtend : -1;

    var m = sA.length;
    var n = sB.length;
    if (m === 0 && n === 0) {
      return { score: 0, alignedA: '', alignedB: '', mode: mode };
    }

    var NEG_INF = -1e12;
    var M = Array.from({ length: m + 1 }, function () { return new Float64Array(n + 1); });
    var I = Array.from({ length: m + 1 }, function () { return new Float64Array(n + 1); });
    var D = Array.from({ length: m + 1 }, function () { return new Float64Array(n + 1); });

    M[0][0] = 0;
    I[0][0] = NEG_INF;
    D[0][0] = NEG_INF;

    for (var i = 1; i <= m; i++) {
      if (mode === 'local') {
        M[i][0] = 0;
        D[i][0] = 0;
        I[i][0] = NEG_INF;
      } else {
        M[i][0] = NEG_INF;
        I[i][0] = NEG_INF;
        D[i][0] = gapOpen + (i - 1) * gapExtend;
      }
    }

    for (var j = 1; j <= n; j++) {
      if (mode === 'local') {
        M[0][j] = 0;
        I[0][j] = 0;
        D[0][j] = NEG_INF;
      } else {
        M[0][j] = NEG_INF;
        D[0][j] = NEG_INF;
        I[0][j] = gapOpen + (j - 1) * gapExtend;
      }
    }

    var bestLocalScore = 0;
    var bestLocalI = 0;
    var bestLocalJ = 0;

    for (var i2 = 1; i2 <= m; i2++) {
      for (var j2 = 1; j2 <= n; j2++) {
        I[i2][j2] = Math.max(
          M[i2][j2 - 1] + gapOpen,
          I[i2][j2 - 1] + gapExtend,
          D[i2][j2 - 1] + gapOpen
        );
        D[i2][j2] = Math.max(
          M[i2 - 1][j2] + gapOpen,
          D[i2 - 1][j2] + gapExtend,
          I[i2 - 1][j2] + gapOpen
        );
        var sub = sA[i2 - 1] === sB[j2 - 1] ? match : mismatch;
        var mVal = Math.max(M[i2 - 1][j2 - 1], I[i2 - 1][j2 - 1], D[i2 - 1][j2 - 1]) + sub;
        if (mode === 'local') {
          M[i2][j2] = Math.max(0, mVal);
          I[i2][j2] = Math.max(0, I[i2][j2]);
          D[i2][j2] = Math.max(0, D[i2][j2]);
          var cellMax = Math.max(M[i2][j2], I[i2][j2], D[i2][j2]);
          if (cellMax > bestLocalScore) {
            bestLocalScore = cellMax;
            bestLocalI = i2;
            bestLocalJ = j2;
          }
        } else {
          M[i2][j2] = mVal;
        }
      }
    }

    var alignedA = [];
    var alignedB = [];
    var ci = mode === 'local' ? bestLocalI : m;
    var cj = mode === 'local' ? bestLocalJ : n;

    var finalScore = mode === 'local'
      ? bestLocalScore
      : Math.max(M[m][n], I[m][n], D[m][n]);

    var curMat = 'M';
    if (finalScore === I[ci][cj]) curMat = 'I';
    else if (finalScore === D[ci][cj]) curMat = 'D';

    while (ci > 0 || cj > 0) {
      if (mode === 'local' && Math.max(M[ci][cj], I[ci][cj], D[ci][cj]) === 0) break;

      if (curMat === 'M') {
        if (ci === 0 || cj === 0) break;
        var sub2 = sA[ci - 1] === sB[cj - 1] ? match : mismatch;
        var target = M[ci][cj] - sub2;
        alignedA.push(sA[ci - 1]);
        alignedB.push(sB[cj - 1]);
        ci--;
        cj--;
        if (Math.abs(target - M[ci][cj]) < 1e-9) curMat = 'M';
        else if (Math.abs(target - I[ci][cj]) < 1e-9) curMat = 'I';
        else curMat = 'D';
      } else if (curMat === 'I') {
        if (cj === 0) break;
        var valI = I[ci][cj];
        alignedA.push('-');
        alignedB.push(sB[cj - 1]);
        cj--;
        if (Math.abs(valI - (I[ci][cj] + gapExtend)) < 1e-9) curMat = 'I';
        else if (Math.abs(valI - (M[ci][cj] + gapOpen)) < 1e-9) curMat = 'M';
        else curMat = 'D';
      } else {
        if (ci === 0) break;
        var valD = D[ci][cj];
        alignedA.push(sA[ci - 1]);
        alignedB.push('-');
        ci--;
        if (Math.abs(valD - (D[ci][cj] + gapExtend)) < 1e-9) curMat = 'D';
        else if (Math.abs(valD - (M[ci][cj] + gapOpen)) < 1e-9) curMat = 'M';
        else curMat = 'I';
      }
    }

    return {
      score: finalScore,
      alignedA: alignedA.reverse().join(''),
      alignedB: alignedB.reverse().join(''),
      mode: mode
    };
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var res = alignGotoh('GATTACA', 'GCATGCU', { mode: 'global' });
    container.innerHTML =
      '<div class="nwa-panel" role="region" aria-label="Gotoh Sequence Aligner">' +
      '  <h3>Needleman-Wunsch / Smith-Waterman Affine-Gap Aligner</h3>' +
      '  <div class="nwa-score">Optimal Score: <strong>' + res.score + '</strong></div>' +
      '  <pre class="nwa-out">' + res.alignedA + '\n' + res.alignedB + '</pre>' +
      '</div>';
    return res;
  }

  return {
    scoreAlignedPair: scoreAlignedPair,
    alignGotoh: alignGotoh,
    mount: mount
  };
});
