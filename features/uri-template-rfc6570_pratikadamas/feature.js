(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeUriTemplateRfc6570 = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var OPERATORS = {
    '':  { first: '',  sep: ',', named: false, ifemp: '',  allowReserved: false },
    '+': { first: '',  sep: ',', named: false, ifemp: '',  allowReserved: true },
    '#': { first: '#', sep: ',', named: false, ifemp: '',  allowReserved: true },
    '.': { first: '.', sep: '.', named: false, ifemp: '',  allowReserved: false },
    '/': { first: '/', sep: '/', named: false, ifemp: '',  allowReserved: false },
    ';': { first: ';', sep: ';', named: true,  ifemp: '',  allowReserved: false },
    '?': { first: '?', sep: '&', named: true,  ifemp: '=', allowReserved: false },
    '&': { first: '&', sep: '&', named: true,  ifemp: '=', allowReserved: false }
  };

  function encodePctU(str) {
    return encodeURIComponent(str).replace(/[!'()*]/g, function (c) {
      return '%' + c.charCodeAt(0).toString(16).toUpperCase();
    });
  }

  function encodePctR(str) {
    return encodeURI(str);
  }

  function encodeVal(val, allowReserved) {
    var s = String(val);
    return allowReserved ? encodePctR(s) : encodePctU(s);
  }

  function isDefined(v) {
    return v !== undefined && v !== null;
  }

  function extractVariables(template) {
    if (typeof template !== 'string') return [];
    var vars = new Set();
    template.replace(/\{([^}]+)\}/g, function (_, expr) {
      var body = OPERATORS[expr[0]] ? expr.slice(1) : expr;
      body.split(',').forEach(function (spec) {
        var name = spec.replace(/\*$/, '').replace(/:\d+$/, '').trim();
        if (name) vars.add(name);
      });
      return '';
    });
    return Array.from(vars);
  }

  function expandUriTemplate(template, vars) {
    if (typeof template !== 'string') throw new TypeError('Template must be a string');
    var env = vars || {};

    return template.replace(/\{([^}]+)\}/g, function (_, expr) {
      var opChar = Object.prototype.hasOwnProperty.call(OPERATORS, expr[0]) ? expr[0] : '';
      var op = OPERATORS[opChar];
      var body = opChar ? expr.slice(1) : expr;
      var specs = body.split(',');
      var parts = [];

      for (var i = 0; i < specs.length; i++) {
        var raw = specs[i].trim();
        var explode = raw.endsWith('*');
        if (explode) raw = raw.slice(0, -1);

        var maxLen = null;
        var colonIdx = raw.indexOf(':');
        if (colonIdx !== -1) {
          maxLen = parseInt(raw.slice(colonIdx + 1), 10);
          raw = raw.slice(0, colonIdx);
        }

        if (!Object.prototype.hasOwnProperty.call(env, raw) || !isDefined(env[raw])) continue;
        var val = env[raw];

        if (Array.isArray(val)) {
          var definedItems = val.filter(isDefined);
          if (definedItems.length === 0) continue;
          if (!explode) {
            var joined = definedItems.map(function (it) { return encodeVal(it, op.allowReserved); }).join(',');
            parts.push(op.named ? raw + '=' + joined : joined);
          } else {
            definedItems.forEach(function (it) {
              var enc = encodeVal(it, op.allowReserved);
              parts.push(op.named ? raw + '=' + enc : enc);
            });
          }
        } else if (typeof val === 'object') {
          var keys = Object.keys(val).filter(function (k) { return isDefined(val[k]); });
          if (keys.length === 0) continue;
          if (!explode) {
            var pairs = keys.map(function (k) {
              return encodeVal(k, op.allowReserved) + ',' + encodeVal(val[k], op.allowReserved);
            }).join(',');
            parts.push(op.named ? raw + '=' + pairs : pairs);
          } else {
            keys.forEach(function (k) {
              parts.push(encodeVal(k, op.allowReserved) + '=' + encodeVal(val[k], op.allowReserved));
            });
          }
        } else {
          var str = String(val);
          if (maxLen !== null && maxLen > 0) str = str.slice(0, maxLen);
          var encStr = encodeVal(str, op.allowReserved);
          if (op.named) {
            parts.push(str === '' ? raw + op.ifemp : raw + '=' + encStr);
          } else {
            parts.push(encStr);
          }
        }
      }

      if (parts.length === 0) return '';
      return op.first + parts.join(op.sep);
    });
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var tpl = 'https://arcadeverse.local/games{/cat,id}{?q,tags*}';
    var sampleVars = { cat: 'puzzle', id: 'monotype', q: 'hello world', tags: ['retro', '2d'] };
    var expanded = expandUriTemplate(tpl, sampleVars);

    container.innerHTML =
      '<div class="utr-panel" role="region" aria-label="RFC 6570 URI Template Expander">' +
      '  <h3>RFC 6570 URI Template Level 1-4 Expander</h3>' +
      '  <pre class="utr-out">' + expanded + '</pre>' +
      '</div>';
    return expanded;
  }

  return {
    extractVariables: extractVariables,
    expandUriTemplate: expandUriTemplate,
    mount: mount
  };
});
