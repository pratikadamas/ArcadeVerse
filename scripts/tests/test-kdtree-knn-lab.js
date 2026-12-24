/**
 * Automated Unit Test Suite for ArcadeKDTreeLab
 * Issue #1812 - Interactive 2D K-D Tree Spatial Partitioning and KNN Pruning Lab
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const kdt = require('../../features/kdtree-knn-lab_pratikadamas/feature.js');

function bruteForceKnn(points, target, k) {
  return points
    .map((p) => ({ point: p, distSq: (p.x - target.x) ** 2 + (p.y - target.y) ** 2 }))
    .sort((a, b) => a.distSq - b.distSq)
    .slice(0, k);
}

test('knnSearch matches sorted brute-force Euclidean distances across uniform, clustered, and duplicate datasets for k=1,3,7', () => {
  // Deterministic pseudo-random datasets
  const uniform = Array.from({ length: 60 }, (_, i) => ({
    id: `U${i}`,
    x: (i * 97) % 600,
    y: (i * 53) % 440
  }));

  const clustered = [
    ...Array.from({ length: 20 }, (_, i) => ({ id: `C1-${i}`, x: 100 + (i % 5) * 8, y: 100 + Math.floor(i / 5) * 8 })),
    ...Array.from({ length: 20 }, (_, i) => ({ id: `C2-${i}`, x: 500 + (i % 5) * 8, y: 350 + Math.floor(i / 5) * 8 }))
  ];

  const duplicates = [
    { id: 'D1', x: 200, y: 200 },
    { id: 'D2', x: 200, y: 200 },
    { id: 'D3', x: 200, y: 200 },
    { id: 'D4', x: 300, y: 250 },
    { id: 'D5', x: 120, y: 80 },
    { id: 'D6', x: 420, y: 390 },
    { id: 'D7', x: 250, y: 210 },
    { id: 'D8', x: 190, y: 195 }
  ];

  const target = { x: 205, y: 202 };

  for (const dataset of [uniform, clustered, duplicates]) {
    const root = kdt.buildKDTree(dataset);
    for (const k of [1, 3, 7]) {
      const kdRes = kdt.knnSearch(root, target, k);
      const bfRes = bruteForceKnn(dataset, target, k);

      assert.equal(kdRes.neighbors.length, bfRes.length);
      for (let i = 0; i < bfRes.length; i++) {
        assert.ok(
          Math.abs(kdRes.neighbors[i].distSq - bfRes[i].distSq) < 1e-6,
          `KNN distance mismatch at rank ${i} for k=${k}`
        );
      }
    }
  }
});

test('knnSearch prunes non-overlapping subtrees and records trace events', () => {
  const clustered = [
    ...Array.from({ length: 15 }, (_, i) => ({ id: `L${i}`, x: 50 + i * 3, y: 50 + (i % 4) * 5 })),
    ...Array.from({ length: 15 }, (_, i) => ({ id: `R${i}`, x: 550 + i * 3, y: 400 + (i % 4) * 5 }))
  ];
  const root = kdt.buildKDTree(clustered);
  const res = kdt.knnSearch(root, { x: 52, y: 52 }, 2);

  assert.ok(res.visitedCount < clustered.length, 'K-D Tree must prune distant cluster without visiting all nodes');
  assert.ok(res.prunedNodes.length >= 1, 'Must record pruned subtree nodes');
  assert.ok(res.trace.some((t) => t.type === 'visit-node'));
  assert.ok(res.trace.some((t) => t.type === 'update-best'));
  assert.ok(res.trace.some((t) => t.type === 'prune-branch'));
});

test('rangeQuery returns exact orthogonal rectangle matches matching brute-force ground truth', () => {
  const pts = Array.from({ length: 50 }, (_, i) => ({
    id: `R${i}`,
    x: (i * 73) % 640,
    y: (i * 41) % 460
  }));
  const root = kdt.buildKDTree(pts);
  const rect = { x1: 100, y1: 80, x2: 350, y2: 300 };

  const kdRange = kdt.rangeQuery(root, rect);
  const bfRange = pts.filter((p) => p.x >= 100 && p.x <= 350 && p.y >= 80 && p.y <= 300);

  assert.equal(kdRange.matches.length, bfRange.length);
  const kdIds = new Set(kdRange.matches.map((m) => m.id));
  for (const p of bfRange) {
    assert.equal(kdIds.has(p.id), true);
  }
});

test('insertPoint dynamically adds points and updates subtreeCount', () => {
  let root = kdt.buildKDTree([{ id: 'A', x: 100, y: 100 }]);
  root = kdt.insertPoint(root, { id: 'B', x: 250, y: 200 });
  assert.equal(root.subtreeCount, 2);
});

test('Ensures zero Unicode emojis across all kdtree-knn-lab files', () => {
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;

  const filesToCheck = [
    'features/kdtree-knn-lab_pratikadamas/feature.js',
    'features/kdtree-knn-lab_pratikadamas/feature.css',
    'scripts/tests/test-kdtree-knn-lab.js'
  ];

  for (const relPath of filesToCheck) {
    const fullPath = path.join(__dirname, '../..', relPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Found forbidden Unicode emoji in ${relPath}`);
  }
});
