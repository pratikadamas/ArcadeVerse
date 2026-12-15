const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gql = require('../assets/js/graphql-ast-auditor.js');

test('accurate AST node location spans', () => {
  const src = 'query Q {\n  hero {\n    name\n  }\n}';
  const ast = gql.parse(src);
  const op = ast.definitions[0];
  assert.equal(op.kind, 'OperationDefinition');
  assert.equal(op.loc.line, 1);
  assert.equal(op.loc.column, 1);

  const heroField = op.selectionSet.selections[0];
  assert.equal(heroField.name, 'hero');
  assert.equal(heroField.loc.line, 2);
  assert.equal(heroField.loc.column, 3);
});

test('circular fragment cycle rejection', () => {
  const src = `
    query Loop {
      user { ...FragA }
    }
    fragment FragA on User { ...FragB }
    fragment FragB on User { ...FragA }
  `;
  const ast = gql.parse(src);
  const report = gql.auditQuery(ast);
  assert.equal(report.hasCycle, true);
  assert.ok(report.cycles.length >= 1);
});

test('deterministic query depth scoring', () => {
  const src = `
    query Deep {
      a {
        b {
          c {
            d
          }
        }
      }
    }
  `;
  const ast = gql.parse(src);
  const report = gql.auditQuery(ast, { maxDepthLimit: 3 });
  assert.equal(report.maxDepth, 4);
  assert.equal(report.exceedsLimit, true);
  assert.equal(report.riskyNodes.length, 1);
  assert.equal(report.riskyNodes[0].name, 'd');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/graphql-ast-auditor.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/graphql-ast-auditor.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
