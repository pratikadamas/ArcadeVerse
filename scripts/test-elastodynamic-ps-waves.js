const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createElasticGrid,
  getWaveVelocities,
  triggerFaultSlip,
  stepElasticGrid,
  computeDivergenceAndCurl
} = require("../assets/js/elastodynamic-ps-waves.js");

test("v_p > sqrt(2) * v_s and P-wave arrives before S-wave at virtual seismometer", () => {
  const grid = createElasticGrid(80, 80, { lambda: 2.0, mu: 1.0, rho: 1.0 });
  const { vp, vs } = getWaveVelocities(grid);
  assert.ok(vp > Math.SQRT2 * vs, `Expected vp (${vp}) > sqrt(2)*vs (${Math.SQRT2 * vs})`);

  triggerFaultSlip(grid, 20, 40, 2.0);
  const seisX = 50;
  const seisZ = 40;
  const seisIdx = seisZ * grid.nx + seisX;

  let pArrivalStep = -1;
  let sArrivalStep = -1;
  const threshold = 1e-4;

  for (let step = 1; step <= 150; step++) {
    stepElasticGrid(grid, 0.25);
    const { div, curl } = computeDivergenceAndCurl(grid);
    if (pArrivalStep === -1 && Math.abs(div[seisIdx]) > threshold) {
      pArrivalStep = step;
    }
    if (sArrivalStep === -1 && Math.abs(curl[seisIdx]) > threshold) {
      sArrivalStep = step;
    }
  }

  assert.ok(pArrivalStep > 0, "P-wave did not arrive at seismometer");
  assert.ok(sArrivalStep > 0, "S-wave did not arrive at seismometer");
  assert.ok(
    pArrivalStep < sArrivalStep,
    `Expected P-wave (${pArrivalStep}) to arrive before S-wave (${sArrivalStep})`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/elastodynamic-ps-waves.js"),
    path.join(__dirname, "../assets/css/elastodynamic-ps-waves.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
