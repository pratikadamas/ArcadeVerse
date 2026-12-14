(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LtcArealight = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function integrateEdge(v1, v2) {
    const cosTheta = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
    const theta = Math.acos(cosTheta);
    const sinTheta = Math.sin(theta);
    const crossZ = v1[0] * v2[1] - v1[1] * v2[0];
    return sinTheta > 1e-6 ? (theta / sinTheta) * crossZ : crossZ;
  }

  function evaluatePolygonIrradiance(vertices) {
    if (!Array.isArray(vertices) || vertices.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      sum += integrateEdge(a, b);
    }
    return Math.max(0, sum / (2 * Math.PI));
  }

  return { integrateEdge, evaluatePolygonIrradiance };
}));
