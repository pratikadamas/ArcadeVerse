(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTomlParserStudio = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function stripComment(line) {
    var inStr = false;
    var quote = "";
    var escaped = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (inStr) {
        if (ch === "\\" && quote === '"') escaped = true;
        else if (ch === quote) inStr = false;
      } else {
        if (ch === '"' || ch === "'") {
          inStr = true;
          quote = ch;
        } else if (ch === "#") {
          return line.slice(0, i);
        }
      }
    }
    return line;
  }

  function splitKeyPath(keyStr) {
    var parts = [];
    var cur = "";
    var inQ = false;
    var qChar = "";
    for (var i = 0; i < keyStr.length; i++) {
      var ch = keyStr[i];
      if (inQ) {
        if (ch === qChar) inQ = false;
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        inQ = true;
        qChar = ch;
      } else if (ch === ".") {
        parts.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim() !== "" || parts.length > 0) {
      parts.push(cur.trim());
    }
    return parts;
  }

  function parseValue(raw, lineNum) {
    var s = raw.trim();
    if (s === "true") return true;
    if (s === "false") return false;
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1).replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\"/g, '"');
    }
    if (s.startsWith("[") && s.endsWith("]")) {
      var inner = s.slice(1, -1).trim();
      if (!inner) return [];
      var items = splitTopLevel(inner, ",");
      return items.map(function (it) {
        return parseValue(it, lineNum);
      });
    }
    if (s.startsWith("{") && s.endsWith("}")) {
      var obj = {};
      var body = s.slice(1, -1).trim();
      if (!body) return obj;
      var pairs = splitTopLevel(body, ",");
      for (var i = 0; i < pairs.length; i++) {
        var eq = pairs[i].indexOf("=");
        if (eq === -1) throw { line: lineNum, col: 1, message: "Invalid inline table entry" };
        var k = pairs[i].slice(0, eq).trim();
        var v = parseValue(pairs[i].slice(eq + 1), lineNum);
        setPath(obj, splitKeyPath(k), v, lineNum);
      }
      return obj;
    }
    if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/.test(s)) {
      return s;
    }
    var numStr = s.replace(/_/g, "");
    if (/^[+-]?0x[0-9a-fA-F]+$/.test(numStr) || /^[+-]?\d+$/.test(numStr)) {
      return parseInt(numStr, numStr.indexOf("0x") !== -1 ? 16 : 10);
    }
    if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(numStr)) {
      return parseFloat(numStr);
    }
    throw { line: lineNum, col: 1, message: "Unrecognized value: " + s };
  }

  function splitTopLevel(str, delim) {
    var res = [];
    var cur = "";
    var depth = 0;
    var inStr = false;
    var q = "";
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (inStr) {
        cur += ch;
        if (ch === q && str[i - 1] !== "\\") inStr = false;
      } else {
        if (ch === '"' || ch === "'") {
          inStr = true;
          q = ch;
          cur += ch;
        } else if (ch === "[" || ch === "{") {
          depth++;
          cur += ch;
        } else if (ch === "]" || ch === "}") {
          depth--;
          cur += ch;
        } else if (ch === delim && depth === 0) {
          if (cur.trim()) res.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
    }
    if (cur.trim()) res.push(cur.trim());
    return res;
  }

  function setPath(target, pathParts, val, lineNum) {
    var cur = target;
    for (var i = 0; i < pathParts.length - 1; i++) {
      var key = pathParts[i];
      if (cur[key] === undefined) {
        cur[key] = {};
      } else if (typeof cur[key] !== "object" || Array.isArray(cur[key])) {
        throw { line: lineNum, col: 1, message: "Key conflict at '" + key + "'" };
      }
      cur = cur[key];
    }
    var last = pathParts[pathParts.length - 1];
    if (Object.prototype.hasOwnProperty.call(cur, last)) {
      throw { line: lineNum, col: 1, message: "Duplicate key '" + last + "'" };
    }
    cur[last] = val;
  }

  function parseTOML(input) {
    var root = {};
    var currentTable = root;
    var errors = [];
    var lines = String(input || "").split(/\r?\n/);

    for (var i = 0; i < lines.length; i++) {
      var lineNum = i + 1;
      var line = stripComment(lines[i]).trim();
      if (!line) continue;

      try {
        if (line.startsWith("[[") && line.endsWith("]]")) {
          var arrPath = splitKeyPath(line.slice(2, -2));
          var curA = root;
          for (var a = 0; a < arrPath.length - 1; a++) {
            if (!curA[arrPath[a]]) curA[arrPath[a]] = {};
            curA = curA[arrPath[a]];
          }
          var arrKey = arrPath[arrPath.length - 1];
          if (!Array.isArray(curA[arrKey])) curA[arrKey] = [];
          var newObj = {};
          curA[arrKey].push(newObj);
          currentTable = newObj;
        } else if (line.startsWith("[") && line.endsWith("]")) {
          var tblPath = splitKeyPath(line.slice(1, -1));
          var curT = root;
          for (var t = 0; t < tblPath.length; t++) {
            if (!curT[tblPath[t]]) curT[tblPath[t]] = {};
            curT = curT[tblPath[t]];
          }
          currentTable = curT;
        } else {
          var eqIdx = line.indexOf("=");
          if (eqIdx === -1) {
            throw { line: lineNum, col: 1, message: "Expected '=' in key-value pair" };
          }
          var kPath = splitKeyPath(line.slice(0, eqIdx));
          var val = parseValue(line.slice(eqIdx + 1), lineNum);
          setPath(currentTable, kPath, val, lineNum);
        }
      } catch (err) {
        errors.push({
          line: err.line || lineNum,
          col: err.col || 1,
          message: err.message || String(err)
        });
      }
    }

    return {
      ok: errors.length === 0,
      data: root,
      errors: errors
    };
  }

  // --- Browser UI ---
  var state = { modalEl: null };

  var SAMPLE_TOML = [
    "# ArcadeVerse Config",
    'title = "ArcadeVerse"',
    "version = 2.0",
    "released = 2026-12-08T12:00:00Z",
    "",
    "[server]",
    'host = "127.0.0.1"',
    "port = 8080",
    "tls.enabled = true",
    "",
    "[[plugins]]",
    'name = "audio-synth"',
    'entry = { path = "assets/js/synth.js", active = true }'
  ].join("\n");

  function updateOutput() {
    if (typeof document === "undefined") return;
    var editor = document.getElementById("tps-editor");
    var out = document.getElementById("tps-json");
    var diag = document.getElementById("tps-diag");
    if (!editor || !out || !diag) return;

    var res = parseTOML(editor.value);
    out.textContent = JSON.stringify(res.data, null, 2);
    if (res.ok) {
      diag.textContent = "Valid TOML";
      diag.className = "tps-diag tps-ok";
    } else {
      var e = res.errors[0];
      diag.textContent = "Line " + e.line + ": " + e.message;
      diag.className = "tps-diag tps-err";
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "tps-modal";
    modal.innerHTML =
      '<div class="tps-panel">' +
      '  <div class="tps-header">' +
      '    <h2 class="tps-title">Pure-JS TOML Parser & AST Studio</h2>' +
      '    <button class="tps-close-btn" id="tps-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="tps-body">' +
      '    <textarea class="tps-editor" id="tps-editor"></textarea>' +
      '    <pre class="tps-json" id="tps-json"></pre>' +
      "  </div>" +
      '  <div class="tps-stats"><span class="tps-diag" id="tps-diag">Ready</span><span>TOML v1.0 -> JSON</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var editor = document.getElementById("tps-editor");
    editor.value = SAMPLE_TOML;
    editor.addEventListener("input", updateOutput);
    document.getElementById("tps-close-btn").addEventListener("click", closeModal);
    updateOutput();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    parseTOML: parseTOML,
    openModal: openModal,
    closeModal: closeModal
  };
});
