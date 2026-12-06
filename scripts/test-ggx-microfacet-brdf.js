const test = require('node:test');
const assert = require('node:assert/strict');
const GGX = require('../assets/js/ggx-microfacet-brdf.js');

test('Schlick Fresnel equals F0 at normal incidence and 1.0 at grazing angle', () => {
  assert.ok(Math.abs(GGX.fresnelSchlick(1.0, 0.04) - 0.04) < 1e-12);
  assert.ok(Math.abs(GGX.fresnelSchlick(0.0, 0.04) - 1.0) < 1e-12);
  assert.ok(GGX.cookTorranceSpecular(0.8, 0.8, 1.0, 0.8, 0.3, 0.04) > 0);
});
