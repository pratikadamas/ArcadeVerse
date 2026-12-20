(function () {
  "use strict";

  const { compress, decompress } = window.HuffmanEntropyLab;
  const encoder = document.getElementById("encoder");
  const sample = document.getElementById("sample");
  const result = document.getElementById("result");
  const treeCanvas = document.getElementById("tree");
  const codebook = document.getElementById("codebook");
  const tokens = document.getElementById("tokens");
  const tokenPages = document.getElementById("token-pages");
  const tokenRange = document.getElementById("token-range");
  const previousTokens = document.getElementById("previous-tokens");
  const nextTokens = document.getElementById("next-tokens");
  const heap = document.getElementById("heap");
  const back = document.getElementById("back-step");
  const next = document.getElementById("next-step");
  const play = document.getElementById("play-step");
  const tokenPageSize = 120;

  const presets = {
    dna: "AAAATTTTCGGGAAAATTTCCCGCGATTAATTGG",
    logs: "OK OK OK OK OK OK OK OK WARN OK OK ERROR OK OK",
    code: "function square(x) {\n  return x * x;\n}",
  };

  let encoded;
  let frame = 0;
  let interval = null;
  let activeSymbol;
  let streamSymbols = [];
  let tokenPage = 0;

  function label(symbol) {
    if (symbol === " ") return "Space";
    if (symbol === "\n") return "Newline";
    if (symbol === "\t") return "Tab";
    return symbol;
  }

  function drawTree(symbol) {
    activeSymbol = symbol;
    const context = treeCanvas.getContext("2d");
    const nodes = [];
    const links = [];
    let leaves = 0;
    function layout(node, depth, bits) {
      const place = { node, depth, bits, x: 0 };
      nodes.push(place);
      const children = [];
      for (const [edge, bit] of [["zero", "0"], ["one", "1"]]) {
        if (!node[edge]) continue;
        const child = layout(node[edge], depth + 1, bits + bit);
        children.push(child);
        links.push({ place, child, bit });
      }
      place.x = children.length ? children.reduce((sum, child) => sum + child.x, 0) / children.length : leaves++;
      return place;
    }

    if (encoded.tree) layout(encoded.tree, 0, "");
    const width = Math.max(treeCanvas.parentElement.clientWidth, Math.min(8192, leaves * 75 + 38));
    const height = Math.max(130, (Math.max(0, ...nodes.map(node => node.depth)) + 1) * 68 + 30);
    const scale = Math.min(2, window.devicePixelRatio || 1);
    treeCanvas.width = width * scale;
    treeCanvas.height = height * scale;
    treeCanvas.style.width = width + "px";
    treeCanvas.style.height = height + "px";
    context.scale(scale, scale);
    context.fillStyle = "#101926";
    context.fillRect(0, 0, width, height);
    const x = node => (node.x + 0.5) * width / Math.max(1, leaves);
    const y = node => 35 + node.depth * 68;
    const selected = encoded.codes.get(symbol);
    const active = bits => selected !== undefined && selected.startsWith(bits);

    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "13px system-ui";
    if (!nodes.length) {
      context.fillStyle = "#abc3dd";
      context.fillText("No symbols to draw", width / 2, height / 2);
    }
    for (const { place, child, bit } of links) {
      context.beginPath();
      context.moveTo(x(place), y(place));
      context.lineTo(x(child), y(child));
      context.strokeStyle = active(child.bits) ? "#f3c878" : "#69839f";
      context.lineWidth = active(child.bits) ? 3 : 1.5;
      context.stroke();
      context.fillStyle = "#dbe8f6";
      context.fillText(bit, (x(place) + x(child)) / 2 + 8, (y(place) + y(child)) / 2);
    }
    for (const place of nodes) {
      context.beginPath();
      context.arc(x(place), y(place), 19, 0, Math.PI * 2);
      context.fillStyle = active(place.bits) ? "#f3c878" : "#1d3952";
      context.fill();
      context.fillStyle = active(place.bits) ? "#101926" : "#f5faff";
      context.fillText(place.node.symbol === undefined ? String(place.node.weight) : label(place.node.symbol), x(place), y(place), 35);
    }
    const selectedLeaf = nodes.find(place => place.node.symbol !== undefined && place.node.symbol === symbol);
    if (selectedLeaf) {
      const viewport = treeCanvas.parentElement;
      const column = x(selectedLeaf);
      const row = y(selectedLeaf);
      if (column < viewport.scrollLeft + 20 || column > viewport.scrollLeft + viewport.clientWidth - 20) {
        viewport.scrollLeft = column - viewport.clientWidth / 2;
      }
      if (row < viewport.scrollTop + 20 || row > viewport.scrollTop + viewport.clientHeight - 20) {
        viewport.scrollTop = row - viewport.clientHeight / 2;
      }
    }
    document.getElementById("path").textContent = selected === undefined
      ? "Select a symbol from the code table or stream."
      : label(symbol) + ": " + selected.split("").join(" → ");
  }

  function stop() {
    clearInterval(interval);
    interval = null;
    play.textContent = "Play";
  }

  function renderStep() {
    const step = encoded.steps[frame - 1];
    heap.replaceChildren();
    const first = encoded.steps[0];
    const weights = step?.after || first?.before || Array.from(encoded.frequencies.values());
    for (const weight of weights) {
      const item = document.createElement("li");
      item.textContent = weight;
      heap.append(item);
    }
    document.getElementById("step").textContent = step
      ? "Merge " + frame + " of " + encoded.steps.length + ": " + step.left + " + " + step.right + " = " + step.combined
      : encoded.steps.length ? "Start with one node per symbol." : "No merges needed.";
    back.disabled = frame === 0;
    next.disabled = frame === encoded.steps.length;
    play.disabled = encoded.steps.length === 0;
  }

  function buttonItem(symbol, caption, code) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = caption + " · " + code;
    button.addEventListener("pointerenter", () => drawTree(symbol));
    button.addEventListener("focus", () => drawTree(symbol));
    button.addEventListener("click", () => drawTree(symbol));
    item.append(button);
    return item;
  }

  function renderTokenPage() {
    const start = tokenPage * tokenPageSize;
    const end = Math.min(start + tokenPageSize, streamSymbols.length);
    tokens.replaceChildren();
    for (const symbol of streamSymbols.slice(start, end)) {
      tokens.append(buttonItem(symbol, label(symbol), encoded.codes.get(symbol)));
    }
    tokens.scrollTop = 0;
    tokenPages.hidden = streamSymbols.length <= tokenPageSize;
    const range = end === start + 1 ? String(end) : `${start + 1}–${end}`;
    tokenRange.textContent = tokenPages.hidden ? "" : `${range} of ${streamSymbols.length} symbols`;
    previousTokens.disabled = start === 0;
    nextTokens.disabled = end === streamSymbols.length;
  }

  function turnTokenPage(direction) {
    const focused = document.activeElement;
    tokenPage += direction;
    renderTokenPage();
    if (focused === previousTokens && previousTokens.disabled) nextTokens.focus();
    if (focused === nextTokens && nextTokens.disabled) previousTokens.focus();
  }

  function encode() {
    const text = sample.value;
    stop();
    frame = 0;
    encoded = compress(text);
    const { bitstream, tree, codes, entropy, frequencies, symbolCount } = encoded;
    const utf8Bits = new TextEncoder().encode(text).length * 8;
    const fixedBits = Math.max(1, Math.ceil(Math.log2(Math.max(1, codes.size)))) * symbolCount;
    const ratio = size => size ? (100 * bitstream.bitLength / size).toFixed(1) + "%" : "—";
    document.getElementById("entropy").textContent = entropy.toFixed(3) + " bits/symbol";
    document.getElementById("average").textContent = symbolCount ? (bitstream.bitLength / symbolCount).toFixed(3) + " bits/symbol" : "—";
    document.getElementById("byte-ratio").textContent = ratio(utf8Bits);
    document.getElementById("fixed-ratio").textContent = ratio(fixedBits);
    const byteCount = bitstream.bytes.length;
    const byteLabel = byteCount === 1 ? " byte" : " bytes";
    document.getElementById("stream-size").textContent = bitstream.bitLength + " bits in " + byteCount + byteLabel + ", before storing the code table.";
    const hex = Array.from(bitstream.bytes.slice(0, 64), byte => byte.toString(16).padStart(2, "0")).join(" ");
    document.getElementById("packed-bytes").textContent = hex + (bitstream.bytes.length > 64 ? " …" : "");
    result.textContent = symbolCount
      ? "Round-trip verified for " + symbolCount + " symbols."
      : "Enter text to see how its symbols are encoded.";
    if (symbolCount && text !== decompress(bitstream, tree)) result.textContent = "Round-trip verification failed.";
    codebook.replaceChildren();
    for (const [symbol, bits] of codes) {
      codebook.append(buttonItem(symbol, label(symbol) + " × " + frequencies.get(symbol), bits));
    }
    streamSymbols = Array.from(text);
    tokenPage = 0;
    renderTokenPage();
    renderStep();
    drawTree();
  }

  encoder.addEventListener("submit", event => {
    event.preventDefault();
    encode();
  });
  for (const button of encoder.querySelectorAll("[data-preset]")) {
    button.addEventListener("click", () => {
      sample.value = presets[button.dataset.preset];
      encode();
    });
  }
  back.addEventListener("click", () => { stop(); frame -= 1; renderStep(); });
  next.addEventListener("click", () => { stop(); frame += 1; renderStep(); });
  play.addEventListener("click", () => {
    if (interval !== null) return stop();
    if (frame === encoded.steps.length) frame = 0;
    play.textContent = "Pause";
    renderStep();
    interval = setInterval(() => {
      frame += 1;
      renderStep();
      if (frame === encoded.steps.length) stop();
    }, 600);
  });
  previousTokens.addEventListener("click", () => turnTokenPage(-1));
  nextTokens.addEventListener("click", () => turnTokenPage(1));
  window.addEventListener("resize", () => drawTree(activeSymbol));

  encode();
}());
