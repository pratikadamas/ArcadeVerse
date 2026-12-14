(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CuckooHashingTables = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createCuckooTable(initialCap = 16, stashCap = 4) {
    let cap = initialCap;
    let t1 = new Array(cap).fill(null);
    let t2 = new Array(cap).fill(null);
    let stash = [];
    let rehashes = 0;

    function h1(k) { return ((Math.imul(k ^ 0x9e3779b1, 0x85ebca6b) >>> 0) % cap); }
    function h2(k) { return ((Math.imul(k ^ 0xc2b2ae35, 0x27d4eb2f) >>> 0) % cap); }

    function has(k) {
      return t1[h1(k)] === k || t2[h2(k)] === k || stash.includes(k);
    }

    function rehash(extraKey) {
      const all = [];
      for (const x of t1) if (x !== null) all.push(x);
      for (const x of t2) if (x !== null) all.push(x);
      for (const x of stash) all.push(x);
      if (extraKey !== undefined) all.push(extraKey);
      cap *= 2;
      rehashes += 1;
      t1 = new Array(cap).fill(null);
      t2 = new Array(cap).fill(null);
      stash = [];
      for (const k of all) insert(k);
    }

    function insert(k) {
      if (has(k)) return { inserted: true, kicks: 0, rehashes };
      let cur = k;
      const maxKicks = Math.max(8, cap);
      for (let step = 0; step < maxKicks; step++) {
        const i1 = h1(cur);
        if (t1[i1] === null) { t1[i1] = cur; return { inserted: true, kicks: step, rehashes }; }
        const tmp1 = t1[i1]; t1[i1] = cur; cur = tmp1;

        const i2 = h2(cur);
        if (t2[i2] === null) { t2[i2] = cur; return { inserted: true, kicks: step + 1, rehashes }; }
        const tmp2 = t2[i2]; t2[i2] = cur; cur = tmp2;
      }
      if (stash.length < stashCap) {
        stash.push(cur);
        return { inserted: true, kicks: maxKicks, stashed: true, rehashes };
      }
      rehash(cur);
      return { inserted: true, kicks: maxKicks, rehashed: true, rehashes };
    }

    function remove(k) {
      const i1 = h1(k);
      if (t1[i1] === k) { t1[i1] = null; return true; }
      const i2 = h2(k);
      if (t2[i2] === k) { t2[i2] = null; return true; }
      const si = stash.indexOf(k);
      if (si !== -1) { stash.splice(si, 1); return true; }
      return false;
    }

    return { insert, remove, has, stats: () => ({ cap, rehashes, stashSize: stash.length }) };
  }

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    var tbl = createCuckooTable(16, 4);
    for (var i = 0; i < 18; i++) tbl.insert(i * 17 + 3);
    _modal = document.createElement('div');
    _modal.className = 'av-cuckoo-lab-modal';
    _modal.innerHTML = '<div class="av-cuckoo-lab"><div class="av-cuckoo-lab-head"><h2 class="av-cuckoo-lab-title">Dual-Table Cuckoo Hashing &amp; Stash Lab</h2><button class="av-cuckoo-lab-close" aria-label="Close">x</button></div><div class="av-cuckoo-lab-body"><div class="av-cuckoo-lab-controls"><input type="number" id="av-ck-k" value="99"><button class="av-cuckoo-lab-btn" id="av-ck-ins">Insert Key</button></div><pre class="av-cuckoo-lab-out" id="av-ck-out"></pre></div><div class="av-cuckoo-lab-stats"><span>O(1) Worst-Case Lookup</span><span>Overflow Stash &amp; Rehash Counter</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-cuckoo-lab-close').addEventListener('click', closeModal);
    function update(lastRes) {
      _modal.querySelector('#av-ck-out').textContent = JSON.stringify({ stats: tbl.stats(), lastInsert: lastRes || null }, null, 2);
    }
    _modal.querySelector('#av-ck-ins').addEventListener('click', function () {
      var res = tbl.insert(Number(_modal.querySelector('#av-ck-k').value) || 0);
      update(res);
    });
    update();
  }

  return { createCuckooTable, openModal, closeModal };
}));
