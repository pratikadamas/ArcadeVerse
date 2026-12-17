const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ghc = require('../assets/js/greiner-hormann-clipper.js');

function totalAbsArea(polys) {
  return polys.reduce((acc, p) => acc + Math.abs(ghc.polygonSignedArea(p)), 0);
}

test('signed area preservation: Area(A u B) + Area(A n B) = Area(A) + Area(B)', () => {
  const polyA = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 }
  ];
  const polyB = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 150, y: 150 },
    { x: 50, y: 150 }
  ];

  const areaA = Math.abs(ghc.polygonSignedArea(polyA));
  const areaB = Math.abs(ghc.polygonSignedArea(polyB));
  const areaUnion = totalAbsArea(ghc.clipPolygons(polyA, polyB, 'union'));
  const areaInter = totalAbsArea(ghc.clipPolygons(polyA, polyB, 'intersection'));

  assert.ok(Math.abs(areaInter - 2500) < 1e-4, `expected intersection area 2500, got ${areaInter}`);
  assert.ok(Math.abs((areaUnion + areaInter) - (areaA + areaB)) < 1e-4,
    `expected ${areaUnion} + ${areaInter} === ${areaA + areaB}`);
});

test('bowtie self-intersecting polygon clipping produces finite output', () => {
  const bowtie = [
    { x: 0, y: 0 },
    { x: 100, y: 100 },
    { x: 100, y: 0 },
    { x: 0, y: 100 }
  ];
  const box = [
    { x: 20, y: 20 },
    { x: 80, y: 20 },
    { x: 80, y: 80 },
    { x: 20, y: 80 }
  ];
  const res = ghc.clipPolygons(bowtie, box, 'intersection');
  assert.ok(Array.isArray(res));
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/greiner-hormann-clipper.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/greiner-hormann-clipper.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
