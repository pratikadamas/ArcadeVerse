/**
 * Physically-Based GGX Microfacet BRDF & Fresnel Reflectance Curve Lab
 * Pure Vanilla JS + 2D Canvas Trowbridge-Reitz GGX NDF, Smith-Schlick G, Schlick F.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GGXMicrofacetBRDF = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function distributionGGX(NdotH, roughness) {
    const a = roughness * roughness;
    const a2 = a * a;
    const denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
    return a2 / (Math.PI * denom * denom);
  }

  function geometrySchlickGGX(NdotV, roughness) {
    const r = roughness + 1.0;
    const k = (r * r) / 8.0;
    return NdotV / (NdotV * (1.0 - k) + k);
  }

  function geometrySmith(NdotV, NdotL, roughness) {
    return geometrySchlickGGX(NdotV, roughness) * geometrySchlickGGX(NdotL, roughness);
  }

  function fresnelSchlick(cosTheta, F0) {
    return F0 + (1.0 - F0) * Math.pow(1.0 - Math.max(0, Math.min(1, cosTheta)), 5.0);
  }

  function cookTorranceSpecular(NdotV, NdotL, NdotH, VdotH, roughness, F0) {
    if (NdotV <= 0 || NdotL <= 0) return 0;
    const D = distributionGGX(NdotH, roughness);
    const G = geometrySmith(NdotV, NdotL, roughness);
    const F = fresnelSchlick(VdotH, F0);
    return (D * G * F) / (4.0 * NdotV * NdotL);
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'ggx-lab-shell';
    root.innerHTML = '<h2>GGX Microfacet BRDF &amp; Fresnel Lab</h2><p>Trowbridge-Reitz NDF, Smith-GGX &amp; Schlick Fresnel</p>';
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    canvas.className = 'ggx-lab-canvas';
    root.appendChild(canvas);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    distributionGGX: distributionGGX,
    geometrySmith: geometrySmith,
    fresnelSchlick: fresnelSchlick,
    cookTorranceSpecular: cookTorranceSpecular,
    initUI: initUI
  };
}));
