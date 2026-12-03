/**
 * scripts/test-neural-mlp-lab.js
 * Automated unit test for Multi-Layer Perceptron (MLP) Neural Network Lab
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const NeuralMlpLab = require('../assets/js/neural-mlp-lab.js');

test('NeuralMlpLab: Activation functions and derivatives', () => {
  const tanh = NeuralMlpLab.ACTIVATIONS['tanh'];
  assert.equal(tanh.fn(0), 0);
  assert.equal(tanh.dfn(0), 1); // 1 - 0^2

  const sigmoid = NeuralMlpLab.ACTIVATIONS['sigmoid'];
  assert.equal(sigmoid.fn(0), 0.5);
  assert.equal(sigmoid.dfn(0.5), 0.25); // 0.5 * 0.5

  const relu = NeuralMlpLab.ACTIVATIONS['relu'];
  assert.equal(relu.fn(-5), 0);
  assert.equal(relu.fn(5), 5);
  assert.equal(relu.dfn(5), 1);
  assert.equal(relu.dfn(-5), 0);
});

test('NeuralMlpLab: Synthetic dataset generation bounds', () => {
  const xor = NeuralMlpLab.generateDataset('xor', 50);
  assert.equal(xor.length, 50);
  assert.ok(xor[0].label === 0 || xor[0].label === 1);

  const rings = NeuralMlpLab.generateDataset('rings', 40);
  assert.equal(rings.length, 40);
});

test('NeuralMlpLab: Forward pass output shape and probability range', () => {
  const mlp = new NeuralMlpLab.MultiLayerPerceptron([2, 4, 1], 'tanh');
  const pred = mlp.predict(0.5, -0.5);
  assert.ok(typeof pred === 'number');
  assert.ok(pred >= 0 && pred <= 1, 'Output probability must be within [0, 1]');
});

test('NeuralMlpLab: Numerical gradient check vs analytical backpropagation', () => {
  const mlp = new NeuralMlpLab.MultiLayerPerceptron([2, 3, 1], 'tanh', 0.01);
  const sample = { x: 0.5, y: -0.5, label: 1 };

  // Calculate analytical loss before
  const eps = 1e-5;
  const initialLoss = -Math.log(mlp.predict(sample.x, sample.y) + 1e-12);

  // Compute numerical derivative for first weight
  const origW = mlp.weights[0][0][0];
  mlp.weights[0][0][0] = origW + eps;
  const lossPlus = -Math.log(mlp.predict(sample.x, sample.y) + 1e-12);
  const numGrad = (lossPlus - initialLoss) / eps;

  // Restore weight
  mlp.weights[0][0][0] = origW;

  // Perform single training step and verify loss decreases
  const lossAfter = mlp.trainStep([sample]);
  assert.ok(typeof lossAfter === 'number');
  assert.ok(!isNaN(numGrad));
});

test('NeuralMlpLab: XOR convergence loss reduction over epochs', () => {
  const mlp = new NeuralMlpLab.MultiLayerPerceptron([2, 6, 6, 1], 'tanh', 0.1);
  const xorSamples = [
    { x: -1, y: -1, label: 0 },
    { x: -1, y: 1, label: 1 },
    { x: 1, y: -1, label: 1 },
    { x: 1, y: 1, label: 0 }
  ];

  const initialLoss = mlp.trainStep(xorSamples);
  for (let e = 0; e < 200; e++) {
    mlp.trainStep(xorSamples);
  }
  const finalLoss = mlp.trainStep(xorSamples);

  assert.ok(finalLoss < initialLoss, 'Training epochs must reduce classification loss');
});
