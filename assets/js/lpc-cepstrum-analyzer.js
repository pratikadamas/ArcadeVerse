/**
 * lpc-cepstrum-analyzer.js
 * Autocorrelation + Levinson-Durbin recursion for p-order Linear Predictive Coding (LPC)
 * and all-pole spectral envelope evaluation.
 * Pure Vanilla JS + Web Audio API — zero external libs, zero emojis.
 */

'use strict';

function autocorrelation(signal, order) {
  const r = new Float64Array(order + 1);
  for (let lag = 0; lag <= order; lag++) {
    let sum = 0;
    for (let i = 0; i < signal.length - lag; i++) {
      sum += signal[i] * signal[i + lag];
    }
    r[lag] = sum;
  }
  return r;
}

/**
 * Levinson-Durbin recursion returning LPC coefficients a[1..order]
 * and reflection coefficients k[0..order-1] (|k_i| < 1 for stability).
 */
function levinsonDurbin(signal, order = 12) {
  const r = autocorrelation(signal, order);
  const a = new Float64Array(order + 1);
  const k = new Float64Array(order);
  a[0] = 1;
  let err = r[0];
  if (err <= 1e-12) return { a, k, error: 0 };

  for (let i = 1; i <= order; i++) {
    let acc = r[i];
    for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
    const ki = -acc / err;
    k[i - 1] = ki;

    const aNext = new Float64Array(order + 1);
    aNext[0] = 1;
    for (let j = 1; j < i; j++) aNext[j] = a[j] + ki * a[i - j];
    aNext[i] = ki;
    for (let j = 0; j <= i; j++) a[j] = aNext[j];
    err *= (1 - ki * ki);
  }
  return { a, k, error: err };
}

class LPCCepstrumAnalyzer {
  constructor(containerId = 'lpc-cepstrum-analyzer') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { autocorrelation, levinsonDurbin, LPCCepstrumAnalyzer };
}
if (typeof window !== 'undefined') {
  window.LPCCepstrumAnalyzer = LPCCepstrumAnalyzer;
}
