/**
 * Shared PR Structure Guard & Auto-Labeling Rules
 * Used by pr-structure-guard.yml (pull_request) and auto-label-pr.yml (workflow_run).
 * Pure Node built-ins / zero dependencies.
 */

const STRUCTURE_COMMENT_MARKER = '<!-- arcadeverse-structure-guard -->';
const NUMBERED_TEST_RE =
  /^scripts\/(?:tests\/)?(?:test-issue-\d+|test-css-\d+|test-hidpi-\d+|test-[a-z0-9-]+-\d+)\.(?:js|mjs)$/;
const LEVEL_LABELS = new Set(['level1', 'level2', 'level3']);

function evaluateStructureRules(files) {
  const added = (files || []).filter((f) => f.status === 'added');
  const violations = [];

  const badIssueTests = added.filter((f) => NUMBERED_TEST_RE.test(f.filename));
  if (badIssueTests.length > 0) {
    violations.push(
      `Per-issue / numbered boilerplate test files are disallowed (${badIssueTests.map((f) => '`' + f.filename + '`').join(', ')}). Consolidate regression specs inside \`scripts/tests/issue-regressions.json\` instead of creating standalone test JS files.`
    );
  }

  const flatRootTests = added.filter((f) => /^scripts\/test-[^/]+$/.test(f.filename));
  if (flatRootTests.length > 0) {
    violations.push(
      `New unit test files must live under \`scripts/tests/\`, not \`scripts/\` root: ${flatRootTests.map((f) => '`' + f.filename + '`').join(', ')}.`
    );
  }

  const addedAssetJs = added.filter((f) => /^assets\/js\/[^/]+\.js$/.test(f.filename));
  const addedAssetCss = added.filter((f) => /^assets\/css\/[^/]+\.css$/.test(f.filename));
  const assetBaseMatch = addedAssetJs.some((jf) => {
    const base = jf.filename.replace(/^assets\/js\//, '').replace(/\.js$/, '');
    return addedAssetCss.some((cf) => cf.filename === `assets/css/${base}.css`);
  });
  if (assetBaseMatch) {
    violations.push(
      'Standalone feature CSS+JS pairs must be created inside `features/<feature-slug>_<github-username>/` per `FEATURES.md`, not flat inside `assets/js/` and `assets/css/`.'
    );
  }

  const nonIsolatedAdded = added.filter(
    (f) => !/^games\/[^/]+\//.test(f.filename) && !/^features\/[^/]+\//.test(f.filename)
  );
  if (nonIsolatedAdded.length > 3) {
    violations.push(
      `Too many new files created outside \`games/\` or \`features/\` in a single PR (${nonIsolatedAdded.length} > 3): ${nonIsolatedAdded.slice(0, 6).map((f) => '`' + f.filename + '`').join(', ')}.`
    );
  }

  return { violations, addedCount: added.length };
}

function buildStructureComment(violations) {
  if (!violations || violations.length === 0) {
    return `${STRUCTURE_COMMENT_MARKER}\n### Repository Structure Check Passed\n\nAll modified/added files adhere to the ArcadeVerse clean folder structure.`;
  }
  return [
    STRUCTURE_COMMENT_MARKER,
    '### Repository Structure & Anti-Bloat Check',
    '',
    'This PR adds files that increase directory bloat or duplicate existing scaffolding:',
    ...violations.map((v) => `- ${v}`),
    '',
    'Please follow `ARCHITECTURE.md` (games in `games/<id>/`) and `FEATURES.md` (standalone features in `features/<slug>_<github>/`), and place behavioral unit tests in `scripts/tests/`.',
  ].join('\n');
}

function computePrLabels(pr, files) {
  const isGameCreation = (files || []).some(
    (f) =>
      f.status === 'added' &&
      /^games\/[^/]+\/(?:game\.json|index\.html)$/.test(f.filename)
  );

  let totalLines = (pr.additions || 0) + (pr.deletions || 0);
  if (totalLines === 0 && files && files.length > 0) {
    totalLines = files.reduce((sum, f) => sum + (f.changes || 0), 0);
  }

  const targetLevel = isGameCreation || totalLines >= 100 ? 'level3' : 'level2';
  const currentLabels = (pr.labels || []).map((l) => l.name);
  const preserved = currentLabels.filter((name) => !LEVEL_LABELS.has(name));
  const desiredLabels = [...new Set([...preserved, 'nsoc26', targetLevel])];
  const unchanged =
    desiredLabels.length === currentLabels.length &&
    desiredLabels.every((name) => currentLabels.includes(name));

  return { totalLines, isGameCreation, targetLevel, currentLabels, desiredLabels, unchanged };
}

module.exports = {
  STRUCTURE_COMMENT_MARKER,
  NUMBERED_TEST_RE,
  evaluateStructureRules,
  buildStructureComment,
  computePrLabels,
};
