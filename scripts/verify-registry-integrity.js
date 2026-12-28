/**
 * ArcadeVerse Registry SHA-256 Checksum & Drift Validator (#717, #6426)
 * Verifies canonical SHA-256 metadata hashes, duplicate IDs, missing games,
 * orphan/ghost entries, UTF-8 BOM absence, safe path containment, and
 * FEATURES_REGISTRY consistency against on-disk manifests.
 *
 * Pure Node.js built-ins only (zero external dependencies).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { normalizeCategory, sanitizeMetadataString, sanitizeIcon, KNOWN_PROFILES, resolveCanonicalUser } = require('./build-registry');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_GAMES_DIR = path.join(ROOT_DIR, 'games');
const DEFAULT_FEATURES_DIR = path.join(ROOT_DIR, 'features');
const DEFAULT_REGISTRY_FILE = path.join(ROOT_DIR, 'assets', 'js', 'games-registry.js');

function computeSha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function hasUtf8Bom(bufferOrString) {
  if (Buffer.isBuffer(bufferOrString)) {
    return bufferOrString.length >= 3 && bufferOrString[0] === 0xef && bufferOrString[1] === 0xbb && bufferOrString[2] === 0xbf;
  }
  return typeof bufferOrString === 'string' && bufferOrString.charCodeAt(0) === 0xfeff;
}

function canonicalizeMetadata(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const tags = Array.isArray(obj.tags)
    ? obj.tags.map((t) => sanitizeMetadataString(t)).filter(Boolean)
    : ['Arcade'];
  const canonical = {
    author: sanitizeMetadataString(obj.author, ''),
    category: sanitizeMetadataString(obj.category, ''),
    description: sanitizeMetadataString(obj.description, ''),
    difficulty: obj.difficulty ? String(obj.difficulty) : '',
    github: sanitizeMetadataString(obj.github, ''),
    id: obj.id ? String(obj.id) : '',
    lucideIcon: sanitizeIcon(obj.lucideIcon),
    path: obj.path ? String(obj.path) : '',
    tags,
    title: sanitizeMetadataString(obj.title, '')
  };
  return JSON.stringify(canonical, Object.keys(canonical).sort());
}

function normalizeManifestForComparison(meta, folder) {
  const htmlFile = meta.entryPoint || 'index.html';
  const expectedPath = meta.path && typeof meta.path === 'string' && meta.path.startsWith('games/')
    ? meta.path
    : `games/${folder}/${htmlFile}`;
  const rawGh = meta.github || meta.author || '';
  const canonicalGh = resolveCanonicalUser(rawGh);
  const profile = (canonicalGh && KNOWN_PROFILES[canonicalGh]) || {};
  const authorName = profile.name || meta.author || (meta.github ? String(meta.github).replace(/^@/, '') : 'Contributor');
  return {
    id: sanitizeMetadataString(meta.id, folder),
    title: sanitizeMetadataString(meta.title, folder),
    category: normalizeCategory(meta.category, folder),
    lucideIcon: sanitizeIcon(meta.lucideIcon),
    description: sanitizeMetadataString(meta.description, ''),
    author: sanitizeMetadataString(authorName, 'Contributor'),
    github: sanitizeMetadataString(meta.github, ''),
    path: expectedPath,
    tags: Array.isArray(meta.tags)
      ? meta.tags.map((t) => sanitizeMetadataString(t)).filter(Boolean)
      : ['Arcade'],
    difficulty: meta.difficulty ? String(meta.difficulty) : ''
  };
}

function isPathContained(relativePath, gamesDir) {
  if (!relativePath || typeof relativePath !== 'string') return false;
  if (relativePath.includes('\0') || relativePath.includes('\\')) return false;
  if (/^[a-zA-Z]:/.test(relativePath) || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relativePath) || relativePath.startsWith('/')) {
    return false;
  }

  let decoded = relativePath;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch (_) {
      return false;
    }
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return false;
  if (/(^|\/)\.\.(\/|$)/.test(decoded)) return false;

  const normalized = path.posix.normalize(decoded);
  if (!normalized.startsWith('games/') || normalized.startsWith('../') || normalized.includes('/../')) {
    return false;
  }

  if (gamesDir) {
    const resolvedGames = path.resolve(gamesDir);
    const resolvedRoot = path.dirname(resolvedGames);
    const resolvedTarget = path.resolve(resolvedRoot, normalized);
    if (!resolvedTarget.startsWith(resolvedGames + path.sep)) return false;
    if (!fs.existsSync(resolvedTarget)) return false;
  }

  return true;
}

function parseRegistryArray(raw, varName) {
  const re = new RegExp(`const ${varName} = (\\[.*?\\]);`, 's');
  const match = raw.match(re);
  if (!match) return { ok: false, error: `Could not parse ${varName}` };
  try {
    return { ok: true, data: JSON.parse(match[1]) };
  } catch (err) {
    return { ok: false, error: `Malformed JSON in ${varName}: ${err.message}` };
  }
}

function verifyFeaturesIntegrity(featuresRegistry, featuresDir, errors, log) {
  let verified = 0;
  let mismatches = 0;
  let missing = 0;
  let orphans = 0;
  let duplicates = 0;
  let bomErrors = 0;

  const regMap = new Map();
  for (const entry of featuresRegistry) {
    if (!entry || !entry.id) {
      mismatches++;
      errors.push('Invalid FEATURES_REGISTRY entry missing id');
      continue;
    }
    if (regMap.has(entry.id)) {
      duplicates++;
      errors.push(`Duplicate feature ID in FEATURES_REGISTRY: ${entry.id}`);
      continue;
    }
    regMap.set(entry.id, entry);
  }

  const diskIds = new Set();
  if (fs.existsSync(featuresDir)) {
    const folders = fs.readdirSync(featuresDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const folder of folders) {
      const metaPath = path.join(featuresDir, folder, 'feature.json');
      if (!fs.existsSync(metaPath)) continue;
      const buf = fs.readFileSync(metaPath);
      if (hasUtf8Bom(buf)) {
        bomErrors++;
        errors.push(`UTF-8 BOM detected in features/${folder}/feature.json`);
      }
      let meta;
      try {
        meta = JSON.parse(buf.toString('utf8'));
      } catch (err) {
        mismatches++;
        errors.push(`Failed parsing features/${folder}/feature.json: ${err.message}`);
        continue;
      }
      const required = ['title', 'category', 'description', 'author', 'github', 'target'];
      if (required.some((f) => !meta[f] || typeof meta[f] !== 'string' || !meta[f].trim())) {
        continue;
      }
      diskIds.add(folder);
      if (!regMap.has(folder)) {
        missing++;
        errors.push(`Missing feature in FEATURES_REGISTRY: ${folder}`);
        continue;
      }
      const reg = regMap.get(folder);
      const autoload = meta.autoload === true;
      const expected = {
        id: folder,
        title: meta.title.trim(),
        category: meta.category.trim(),
        description: meta.description.trim(),
        author: meta.author.trim(),
        github: meta.github.trim(),
        target: meta.target.trim(),
        enabled: meta.enabled !== false,
        path: `features/${folder}`
      };
      if (autoload) {
        expected.autoload = true;
        expected.hasCss = fs.existsSync(path.join(featuresDir, folder, 'feature.css'));
        expected.hasJs = fs.existsSync(path.join(featuresDir, folder, 'feature.js'));
      }
      const diskHash = computeSha256(JSON.stringify(expected, Object.keys(expected).sort()));
      const actualComparable = {
        id: reg.id,
        title: reg.title,
        category: reg.category,
        description: reg.description,
        author: reg.author,
        github: reg.github,
        target: reg.target,
        enabled: reg.enabled,
        path: reg.path
      };
      if (autoload || reg.autoload) {
        actualComparable.autoload = reg.autoload;
        actualComparable.hasCss = reg.hasCss;
        actualComparable.hasJs = reg.hasJs;
      }
      const regHash = computeSha256(JSON.stringify(actualComparable, Object.keys(actualComparable).sort()));
      if (diskHash !== regHash) {
        mismatches++;
        errors.push(`Feature hash mismatch for ${folder}`);
      } else {
        verified++;
      }
    }
  }

  for (const id of regMap.keys()) {
    if (!diskIds.has(id)) {
      orphans++;
      errors.push(`Orphan feature entry in FEATURES_REGISTRY: ${id}`);
    }
  }

  if (log) log(`[Features Audit] Verified: ${verified}, Mismatches: ${mismatches}, Missing: ${missing}, Orphans: ${orphans}, Duplicates: ${duplicates}, BOM: ${bomErrors}`);
  return { verified, mismatches, missing, orphans, duplicates, bomErrors };
}

function verifyRegistryIntegrity(options = {}) {
  const verbose = Boolean(options.verbose);
  const quiet = Boolean(options.quiet);
  const gamesDir = options.gamesDir || DEFAULT_GAMES_DIR;
  const featuresDir = options.featuresDir || DEFAULT_FEATURES_DIR;
  const registryFile = options.registryFile || DEFAULT_REGISTRY_FILE;
  const checkFileExists = options.checkFileExists !== false;
  const log = quiet ? () => {} : console.log;
  const warn = quiet ? () => {} : console.warn;

  log('[Integrity Audit] Validating game & feature registry SHA-256 integrity...');

  const errorLogs = [];
  if (!fs.existsSync(registryFile)) {
    errorLogs.push(`Registry missing: ${registryFile}`);
    if (require.main === module) process.exit(1);
    return { verified: 0, featuresVerified: 0, mismatches: 0, missing: 0, orphans: 0, duplicates: 0, bomErrors: 0, errors: errorLogs };
  }

  const registryBuf = fs.readFileSync(registryFile);
  let bomErrors = 0;
  if (hasUtf8Bom(registryBuf)) {
    bomErrors++;
    errorLogs.push(`UTF-8 BOM detected in ${registryFile}`);
  }
  const registryRaw = registryBuf.toString('utf8');

  const gamesParsed = parseRegistryArray(registryRaw, 'GAMES_REGISTRY');
  if (!gamesParsed.ok) {
    errorLogs.push(gamesParsed.error);
    if (require.main === module) process.exit(1);
    return { verified: 0, featuresVerified: 0, mismatches: 1, missing: 0, orphans: 0, duplicates: 0, bomErrors, errors: errorLogs };
  }
  const gamesRegistry = gamesParsed.data;

  const featuresParsed = parseRegistryArray(registryRaw, 'FEATURES_REGISTRY');
  const featuresRegistry = featuresParsed.ok ? featuresParsed.data : [];
  if (!featuresParsed.ok && options.requireFeatures !== false) {
    errorLogs.push(featuresParsed.error);
  }

  let verifiedCount = 0;
  let mismatchedCount = 0;
  let missingCount = 0;
  let orphanCount = 0;
  let duplicateCount = 0;

  const registryMap = new Map();
  for (const g of gamesRegistry) {
    if (!g || !g.id) {
      mismatchedCount++;
      errorLogs.push('Invalid GAMES_REGISTRY entry missing id');
      continue;
    }
    if (registryMap.has(g.id)) {
      duplicateCount++;
      errorLogs.push(`Duplicate game ID in GAMES_REGISTRY: ${g.id}`);
      continue;
    }
    registryMap.set(g.id, g);
  }

  const gameFolders = fs.existsSync(gamesDir)
    ? fs.readdirSync(gamesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];

  const diskIds = new Set();
  for (const folder of gameFolders) {
    const metaPath = path.join(gamesDir, folder, 'game.json');
    if (!fs.existsSync(metaPath)) continue;

    try {
      const metaBuf = fs.readFileSync(metaPath);
      if (hasUtf8Bom(metaBuf)) {
        bomErrors++;
        errorLogs.push(`UTF-8 BOM detected in games/${folder}/game.json`);
      }
      const meta = JSON.parse(metaBuf.toString('utf8'));
      const normalizedDisk = normalizeManifestForComparison(meta, folder);
      const gameId = normalizedDisk.id;

      if (diskIds.has(gameId)) {
        duplicateCount++;
        errorLogs.push(`Duplicate on-disk game ID "${gameId}" in folder "${folder}"`);
        continue;
      }
      diskIds.add(gameId);

      if (!registryMap.has(gameId)) {
        warn(`[Missing] Game "${gameId}" in folder "${folder}" is missing from games-registry.js`);
        missingCount++;
        errorLogs.push(`Missing registry entry for game: ${gameId}`);
        continue;
      }

      const regEntry = registryMap.get(gameId);
      let isMismatch = false;

      if (!isPathContained(regEntry.path, checkFileExists ? gamesDir : null)) {
        warn(`[Security Alert] Invalid or escaping path in "${gameId}": "${regEntry.path}"`);
        errorLogs.push(`Invalid path for ${gameId}: ${regEntry.path}`);
        isMismatch = true;
      }

      const onDiskHash = computeSha256(canonicalizeMetadata(normalizedDisk));
      const registryHash = computeSha256(canonicalizeMetadata(regEntry));

      if (verbose) {
        log(`[Hash Check] ${gameId} -> onDisk: ${onDiskHash.slice(0, 12)} | reg: ${registryHash.slice(0, 12)}`);
      }

      if (onDiskHash !== registryHash) {
        warn(`[Mismatch] SHA-256 metadata mismatch for "${gameId}": onDisk=${onDiskHash.slice(0, 12)} reg=${registryHash.slice(0, 12)}`);
        errorLogs.push(`Metadata hash mismatch for ${gameId}`);
        isMismatch = true;
      }

      if (isMismatch) {
        mismatchedCount++;
      } else {
        verifiedCount++;
      }
    } catch (err) {
      errorLogs.push(`JSON parse failure in ${metaPath}: ${err.message}`);
      mismatchedCount++;
    }
  }

  for (const id of registryMap.keys()) {
    if (!diskIds.has(id)) {
      warn(`[Orphan] Game "${id}" exists in GAMES_REGISTRY without a manifest on disk.`);
      orphanCount++;
      errorLogs.push(`Orphan registry entry for game: ${id}`);
    }
  }

  const featReport = verifyFeaturesIntegrity(featuresRegistry, featuresDir, errorLogs, log);
  mismatchedCount += featReport.mismatches;
  missingCount += featReport.missing;
  orphanCount += featReport.orphans;
  duplicateCount += featReport.duplicates;
  bomErrors += featReport.bomErrors;

  const hasFailures = mismatchedCount > 0 || missingCount > 0 || orphanCount > 0 || duplicateCount > 0 || bomErrors > 0 || errorLogs.length > 0;
  log(`[Audit Complete] Games verified: ${verifiedCount}, Features verified: ${featReport.verified}, Mismatches: ${mismatchedCount}, Missing: ${missingCount}, Orphans: ${orphanCount}, Duplicates: ${duplicateCount}, BOM: ${bomErrors}`);

  if (hasFailures) {
    if (!quiet) console.error('[Integrity Failure] Registry integrity checks failed.');
    if (require.main === module) process.exit(1);
  } else {
    log('[Integrity Success] All games and features passed SHA-256 integrity verification.');
  }

  return {
    verified: verifiedCount,
    featuresVerified: featReport.verified,
    mismatches: mismatchedCount,
    missing: missingCount,
    orphans: orphanCount,
    duplicates: duplicateCount,
    bomErrors,
    errors: errorLogs
  };
}

if (require.main === module) {
  const isVerbose = process.argv.includes('--verbose') || process.argv.includes('-v');
  verifyRegistryIntegrity({ verbose: isVerbose });
}

module.exports = {
  verifyRegistryIntegrity,
  computeSha256,
  canonicalizeMetadata,
  isPathContained,
  hasUtf8Bom,
  normalizeManifestForComparison
};
