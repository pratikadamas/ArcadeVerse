'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var fdtd = require('../assets/js/fdtd-maxwell-lab.js');

test('Courant-Friedrichs-Lewy (CFL) 2D stability check', function () {
  assert.equal(fdtd.isCourantStable(0.5), true);
  assert.equal(fdtd.isCourantStable(Math.SQRT1_2), true);
  assert.equal(fdtd.isCourantStable(0.95), false);
  assert.equal(fdtd.isCourantStable(0), false);
});

test('Zero-field quiescent invariant with no sources', function () {
  var grid = fdtd.createFdtdGrid(60, 48, 0.5);
  assert.equal(fdtd.computeTotalFieldEnergy(grid), 0);

  for (var i = 0; i < 40; i++) {
    fdtd.stepFdtd(grid, []);
  }
  assert.equal(fdtd.computeTotalFieldEnergy(grid), 0);
});

test('Dipole source propagates finite waves and PEC walls enforce Ez = 0', function () {
  var grid = fdtd.createFdtdGrid(80, 60, 0.5);
  var sources = fdtd.applyPresetGeometry(grid, 'double-slit');

  for (var step = 0; step < 60; step++) {
    fdtd.stepFdtd(grid, sources);
  }

  var energy = fdtd.computeTotalFieldEnergy(grid);
  assert.ok(Number.isFinite(energy) && energy > 0.1, 'Expected finite wave energy');

  for (var idx = 0; idx < grid.pec.length; idx++) {
    if (grid.pec[idx]) {
      assert.equal(grid.Ez[idx], 0, 'PEC cell must enforce Ez = 0');
    }
  }
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '..', 'assets', 'js', 'fdtd-maxwell-lab.js'),
    path.join(__dirname, '..', 'assets', 'css', 'fdtd-maxwell-lab.css'),
    path.join(__dirname, 'test-fdtd-maxwell-lab.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
