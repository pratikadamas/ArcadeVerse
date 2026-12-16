(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHmmViterbiTrellis = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function logSumExp(arr) {
    if (!arr || arr.length === 0) return -Infinity;
    var maxVal = -Infinity;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] > maxVal) maxVal = arr[i];
    }
    if (!Number.isFinite(maxVal)) return maxVal;
    var sum = 0;
    for (var j = 0; j < arr.length; j++) {
      sum += Math.exp(arr[j] - maxVal);
    }
    return maxVal + Math.log(sum);
  }

  function safeLog(x) {
    return x > 1e-300 ? Math.log(x) : -700;
  }

  function viterbi(hmm, obs) {
    var N = hmm.pi.length;
    var T = obs.length;
    if (T === 0) return { path: [], logProb: 0, dp: [] };

    var dp = new Array(T);
    var back = new Array(T);
    for (var t = 0; t < T; t++) {
      dp[t] = new Float64Array(N);
      back[t] = new Int32Array(N);
    }

    for (var i = 0; i < N; i++) {
      dp[0][i] = safeLog(hmm.pi[i]) + safeLog(hmm.B[i][obs[0]]);
      back[0][i] = -1;
    }

    for (var t2 = 1; t2 < T; t2++) {
      for (var j = 0; j < N; j++) {
        var bestVal = -Infinity;
        var bestPrev = 0;
        for (var i2 = 0; i2 < N; i2++) {
          var cand = dp[t2 - 1][i2] + safeLog(hmm.A[i2][j]);
          if (cand > bestVal) {
            bestVal = cand;
            bestPrev = i2;
          }
        }
        dp[t2][j] = bestVal + safeLog(hmm.B[j][obs[t2]]);
        back[t2][j] = bestPrev;
      }
    }

    var bestLast = 0;
    var bestScore = dp[T - 1][0];
    for (var k = 1; k < N; k++) {
      if (dp[T - 1][k] > bestScore) {
        bestScore = dp[T - 1][k];
        bestLast = k;
      }
    }

    var path = new Array(T);
    path[T - 1] = bestLast;
    for (var t3 = T - 2; t3 >= 0; t3--) {
      path[t3] = back[t3 + 1][path[t3 + 1]];
    }

    return { path: path, logProb: bestScore, dp: dp };
  }

  function forwardBackward(hmm, obs) {
    var N = hmm.pi.length;
    var T = obs.length;
    var alpha = new Array(T);
    var beta = new Array(T);
    var scales = new Float64Array(T);

    for (var t = 0; t < T; t++) {
      alpha[t] = new Float64Array(N);
      beta[t] = new Float64Array(N);
    }

    // Forward pass with scaling
    var c0 = 0;
    for (var i = 0; i < N; i++) {
      alpha[0][i] = hmm.pi[i] * hmm.B[i][obs[0]];
      c0 += alpha[0][i];
    }
    scales[0] = c0 > 0 ? 1 / c0 : 1;
    for (var i2 = 0; i2 < N; i2++) alpha[0][i2] *= scales[0];

    for (var t2 = 1; t2 < T; t2++) {
      var ct = 0;
      for (var j = 0; j < N; j++) {
        var sum = 0;
        for (var i3 = 0; i3 < N; i3++) {
          sum += alpha[t2 - 1][i3] * hmm.A[i3][j];
        }
        alpha[t2][j] = sum * hmm.B[j][obs[t2]];
        ct += alpha[t2][j];
      }
      scales[t2] = ct > 0 ? 1 / ct : 1;
      for (var j2 = 0; j2 < N; j2++) alpha[t2][j2] *= scales[t2];
    }

    // Backward pass
    for (var i4 = 0; i4 < N; i4++) beta[T - 1][i4] = scales[T - 1];
    for (var t3 = T - 2; t3 >= 0; t3--) {
      for (var i5 = 0; i5 < N; i5++) {
        var sumB = 0;
        for (var j3 = 0; j3 < N; j3++) {
          sumB += hmm.A[i5][j3] * hmm.B[j3][obs[t3 + 1]] * beta[t3 + 1][j3];
        }
        beta[t3][i5] = sumB * scales[t3];
      }
    }

    // Posteriors gamma[t][i]
    var gamma = new Array(T);
    for (var t4 = 0; t4 < T; t4++) {
      gamma[t4] = new Float64Array(N);
      var gSum = 0;
      for (var i6 = 0; i6 < N; i6++) {
        gamma[t4][i6] = alpha[t4][i6] * beta[t4][i6];
        gSum += gamma[t4][i6];
      }
      if (gSum > 0) {
        for (var i7 = 0; i7 < N; i7++) gamma[t4][i7] /= gSum;
      }
    }

    var logLikelihood = 0;
    for (var t5 = 0; t5 < T; t5++) {
      logLikelihood -= Math.log(scales[t5]);
    }

    return {
      alpha: alpha,
      beta: beta,
      scales: scales,
      gamma: gamma,
      logLikelihood: logLikelihood
    };
  }

  function baumWelchStep(hmm, obs) {
    var N = hmm.pi.length;
    var M = hmm.B[0].length;
    var T = obs.length;
    var fb = forwardBackward(hmm, obs);

    var newPi = new Array(N);
    for (var i = 0; i < N; i++) newPi[i] = fb.gamma[0][i];

    var newA = new Array(N);
    for (var i2 = 0; i2 < N; i2++) {
      newA[i2] = new Array(N).fill(0);
      var denomA = 0;
      for (var t = 0; t < T - 1; t++) denomA += fb.gamma[t][i2];
      for (var j = 0; j < N; j++) {
        var numA = 0;
        for (var t2 = 0; t2 < T - 1; t2++) {
          numA += fb.alpha[t2][i2] * hmm.A[i2][j] * hmm.B[j][obs[t2 + 1]] * fb.beta[t2 + 1][j];
        }
        newA[i2][j] = denomA > 0 ? numA / denomA : hmm.A[i2][j];
      }
      var rowSumA = newA[i2].reduce(function (a, b) { return a + b; }, 0) || 1;
      for (var j2 = 0; j2 < N; j2++) newA[i2][j2] /= rowSumA;
    }

    var newB = new Array(N);
    for (var i3 = 0; i3 < N; i3++) {
      newB[i3] = new Array(M).fill(0);
      var denomB = 0;
      for (var t3 = 0; t3 < T; t3++) denomB += fb.gamma[t3][i3];
      for (var k = 0; k < M; k++) {
        var numB = 0;
        for (var t4 = 0; t4 < T; t4++) {
          if (obs[t4] === k) numB += fb.gamma[t4][i3];
        }
        newB[i3][k] = denomB > 0 ? numB / denomB : hmm.B[i3][k];
      }
    }

    var updated = { pi: newPi, A: newA, B: newB };
    var nextFb = forwardBackward(updated, obs);
    return {
      pi: newPi,
      A: newA,
      B: newB,
      logLikelihood: nextFb.logLikelihood
    };
  }

  var modalEl = null;

  function drawTrellis(canvas, hmm, obs) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, h);

    var vit = viterbi(hmm, obs);
    var fb = forwardBackward(hmm, obs);
    var T = obs.length;
    var N = hmm.pi.length;
    var dx = w / (T + 1);
    var dy = h / (N + 1);

    // Draw Viterbi path
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var t = 0; t < T; t++) {
      var px = (t + 1) * dx;
      var py = (vit.path[t] + 1) * dy;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Draw state nodes sized by posterior gamma
    for (var t2 = 0; t2 < T; t2++) {
      for (var s = 0; s < N; s++) {
        var nx = (t2 + 1) * dx;
        var ny = (s + 1) * dy;
        var prob = fb.gamma[t2][s];
        ctx.fillStyle = vit.path[t2] === s ? '#fbbf24' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(nx, ny, 5 + prob * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'hmm-modal is-open';
    modalEl.innerHTML =
      '<div class="hmm-dialog" role="dialog" aria-modal="true" aria-label="HMM Viterbi and Baum-Welch Lab">' +
      '  <div class="hmm-header">' +
      '    <h2>HMM Viterbi Path &amp; Forward-Backward Baum-Welch Lab</h2>' +
      '    <button type="button" class="hmm-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="hmm-actions">' +
      '    <button type="button" id="hmm-em">Run Baum-Welch EM Step</button>' +
      '    <span id="hmm-ll"></span>' +
      '  </div>' +
      '  <canvas id="hmm-canvas" width="560" height="240"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#hmm-canvas');
    var llEl = modalEl.querySelector('#hmm-ll');
    var hmm = {
      pi: [0.6, 0.4],
      A: [[0.7, 0.3], [0.4, 0.6]],
      B: [[0.5, 0.4, 0.1], [0.1, 0.3, 0.6]]
    };
    var obs = [0, 1, 2, 2, 1, 0, 2, 2];

    function update() {
      var fb = forwardBackward(hmm, obs);
      llEl.textContent = 'Log-Likelihood: ' + fb.logLikelihood.toFixed(4);
      drawTrellis(canvas, hmm, obs);
    }

    modalEl.querySelector('#hmm-em').addEventListener('click', function () {
      hmm = baumWelchStep(hmm, obs);
      update();
    });

    modalEl.querySelector('.hmm-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    logSumExp: logSumExp,
    viterbi: viterbi,
    forwardBackward: forwardBackward,
    baumWelchStep: baumWelchStep,
    openModal: openModal,
    closeModal: closeModal
  };
});
