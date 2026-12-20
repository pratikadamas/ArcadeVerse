(function (root, factory) {
  "use strict";
  const codec = factory();
  if (typeof module === "object" && module.exports) module.exports = codec;
  else root.HuffmanEntropyLab = codec;
}(globalThis, function () {
  "use strict";

  class MinHeap {
    constructor() {
      this.items = [];
    }

    static compare(first, second) {
      return first.weight - second.weight || first.order - second.order;
    }

    push(node) {
      const items = this.items;
      let index = items.length;
      items.push(node);
      while (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        if (MinHeap.compare(items[parent], node) <= 0) break;
        items[index] = items[parent];
        index = parent;
      }
      items[index] = node;
    }

    take() {
      const items = this.items;
      const first = items[0];
      const last = items.pop();
      if (items.length === 0) return first;
      let index = 0;
      while (index * 2 + 1 < items.length) {
        let child = index * 2 + 1;
        const right = child + 1;
        if (right < items.length && MinHeap.compare(items[right], items[child]) < 0) child = right;
        if (MinHeap.compare(last, items[child]) <= 0) break;
        items[index] = items[child];
        index = child;
      }
      items[index] = last;
      return first;
    }

    weights() {
      return this.items.slice().sort(MinHeap.compare).map(({ weight }) => weight);
    }
  }

  function canonicalCodes(tree) {
    const leaves = [];
    function visit(node, depth) {
      if (node.symbol !== undefined) {
        leaves.push({ symbol: node.symbol, depth: Math.max(1, depth) });
        return;
      }
      visit(node.zero, depth + 1);
      visit(node.one, depth + 1);
    }
    if (!tree) return new Map();
    visit(tree, 0);
    leaves.sort((a, b) => a.depth - b.depth || a.symbol.codePointAt(0) - b.symbol.codePointAt(0));

    let code = 0n;
    let previousDepth = 0;
    return new Map(leaves.map(({ symbol, depth }) => {
      code <<= BigInt(depth - previousDepth);
      const bits = code.toString(2).padStart(depth, "0");
      code += 1n;
      previousDepth = depth;
      return [symbol, bits];
    }));
  }

  function decoderTree(codes, frequencies) {
    if (codes.size === 0) return null;
    const root = { weight: 0 };
    for (const [symbol, bits] of codes) {
      const weight = frequencies.get(symbol);
      let node = root;
      node.weight += weight;
      for (const bit of bits) {
        const edge = bit === "0" ? "zero" : "one";
        node[edge] ??= { weight: 0 };
        node = node[edge];
        node.weight += weight;
      }
      node.symbol = symbol;
    }
    return root;
  }

  function compress(text) {
    const symbols = Array.from(text);
    const frequencies = new Map();
    for (const symbol of symbols) frequencies.set(symbol, (frequencies.get(symbol) ?? 0) + 1);

    const heap = new MinHeap();
    let order = 0;
    const alphabet = Array.from(frequencies.keys()).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
    for (const symbol of alphabet) heap.push({ symbol, weight: frequencies.get(symbol), order: order++ });

    const steps = [];
    while (heap.items.length > 1) {
      const before = heap.weights();
      const zero = heap.take();
      const one = heap.take();
      const weight = zero.weight + one.weight;
      heap.push({ weight, order: order++, zero, one });
      steps.push({ before, left: zero.weight, right: one.weight, combined: weight, after: heap.weights() });
    }

    const codes = canonicalCodes(heap.take());
    const tree = decoderTree(codes, frequencies);
    const bitLength = symbols.reduce((sum, symbol) => sum + codes.get(symbol).length, 0);
    const bytes = new Uint8Array(Math.ceil(bitLength / 8));
    let bitIndex = 0;
    for (const symbol of symbols) {
      for (const bit of codes.get(symbol)) {
        if (bit === "1") bytes[bitIndex >> 3] |= 1 << (7 - bitIndex % 8);
        bitIndex += 1;
      }
    }

    const entropy = Array.from(frequencies.values()).reduce((sum, count) => {
      const probability = count / symbols.length;
      return sum - probability * Math.log2(probability);
    }, 0);
    return { bitstream: { bytes, bitLength }, tree, codes, frequencies, steps, entropy, symbolCount: symbols.length };
  }

  function decompress({ bytes, bitLength }, tree) {
    if (!Number.isInteger(bitLength) || bitLength < 0 || bitLength > bytes.length * 8) {
      throw new RangeError("Invalid bit length");
    }
    if (bitLength === 0) return "";
    if (!tree) throw new TypeError("A decoder tree is required");

    const symbols = [];
    let node = tree;
    for (let index = 0; index < bitLength; index++) {
      const bit = (bytes[index >> 3] >> (7 - index % 8)) & 1;
      node = bit === 0 ? node.zero : node.one;
      if (!node) throw new TypeError("Bitstream does not match the codebook");
      if (node.symbol !== undefined) {
        symbols.push(node.symbol);
        node = tree;
      }
    }
    if (node !== tree) throw new TypeError("Incomplete final code");
    return symbols.join("");
  }

  return { compress, decompress };
}));
