/**
 * dag-cpm-scheduler.js
 * Kahn's Topological Sort, 3-color DFS cycle detection, and Critical Path Method (CPM)
 * computing ES, EF, LS, LF, Slack, and Critical Path edges.
 * Pure Vanilla JS / Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class DAGCPMScheduler {
  /**
   * @param {Array<{id:string, duration:number}>} nodes
   * @param {Array<[string,string]>} edges - [from, to]
   */
  constructor(nodes = [], edges = []) {
    this.nodes = new Map(nodes.map(n => [n.id, { id: n.id, duration: n.duration }]));
    this.edges = edges.map(e => [...e]);
  }

  hasCycle() {
    const color = new Map(); // 0=white, 1=gray, 2=black
    const adj = new Map();
    for (const id of this.nodes.keys()) { color.set(id, 0); adj.set(id, []); }
    for (const [u, v] of this.edges) { if (adj.has(u)) adj.get(u).push(v); }

    const dfs = (u) => {
      color.set(u, 1);
      for (const v of (adj.get(u) || [])) {
        if (color.get(v) === 1) return true;
        if (color.get(v) === 0 && dfs(v)) return true;
      }
      color.set(u, 2);
      return false;
    };

    for (const id of this.nodes.keys()) {
      if (color.get(id) === 0 && dfs(id)) return true;
    }
    return false;
  }

  topologicalSort() {
    const inDeg = new Map();
    const adj = new Map();
    for (const id of this.nodes.keys()) { inDeg.set(id, 0); adj.set(id, []); }
    for (const [u, v] of this.edges) {
      if (adj.has(u) && inDeg.has(v)) {
        adj.get(u).push(v);
        inDeg.set(v, inDeg.get(v) + 1);
      }
    }
    const q = [];
    for (const [id, deg] of inDeg.entries()) if (deg === 0) q.push(id);
    const order = [];
    while (q.length > 0) {
      const u = q.shift();
      order.push(u);
      for (const v of adj.get(u)) {
        inDeg.set(v, inDeg.get(v) - 1);
        if (inDeg.get(v) === 0) q.push(v);
      }
    }
    return order.length === this.nodes.size ? order : null;
  }

  computeCPM() {
    const order = this.topologicalSort();
    if (!order) return { hasCycle: true, schedule: null, criticalPath: [], projectDuration: 0 };

    const preds = new Map();
    const succs = new Map();
    for (const id of this.nodes.keys()) { preds.set(id, []); succs.set(id, []); }
    for (const [u, v] of this.edges) {
      succs.get(u).push(v);
      preds.get(v).push(u);
    }

    const schedule = new Map();
    for (const id of order) {
      const dur = this.nodes.get(id).duration;
      let es = 0;
      for (const p of preds.get(id)) es = Math.max(es, schedule.get(p).ef);
      schedule.set(id, { id, duration: dur, es, ef: es + dur, ls: 0, lf: 0, slack: 0 });
    }

    let projectDuration = 0;
    for (const rec of schedule.values()) projectDuration = Math.max(projectDuration, rec.ef);

    for (let i = order.length - 1; i >= 0; i--) {
      const id = order[i];
      const rec = schedule.get(id);
      const sList = succs.get(id);
      rec.lf = sList.length === 0
        ? projectDuration
        : Math.min(...sList.map(s => schedule.get(s).ls));
      rec.ls = rec.lf - rec.duration;
      rec.slack = rec.ls - rec.es;
    }

    const criticalPath = order.filter(id => Math.abs(schedule.get(id).slack) < 1e-9);
    return { hasCycle: false, order, schedule, criticalPath, projectDuration };
  }
}

class DAGCPMLabUI {
  constructor(containerId = 'dag-cpm-scheduler') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._canvas = document.createElement('canvas');
    this._canvas.width = 720; this._canvas.height = 360;
    this._container.appendChild(this._canvas);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DAGCPMScheduler, DAGCPMLabUI };
}
if (typeof window !== 'undefined') {
  window.DAGCPMScheduler = DAGCPMScheduler;
  window.DAGCPMLabUI = DAGCPMLabUI;
}
