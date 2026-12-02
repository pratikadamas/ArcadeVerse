/**
 * ArcadeVerse Safe Issue Publisher
 * Automated, rate-limited GitHub Actions issue creator.
 * Publishes strictly under the maintainer's personal User account (PA_TOKEN) when REQUIRE_USER_ACCOUNT=true,
 * using randomized cooldowns, batch caps, and rate-limit guards to protect the account.
 */

const fs = require('fs');
const path = require('path');

const QUEUE_DIR = path.join(__dirname, '..', '.github', 'issue-queue');
const PENDING_FILE = path.join(QUEUE_DIR, 'pending.json');
const PUBLISHED_FILE = path.join(QUEUE_DIR, 'published.json');

const args = process.argv.slice(2);
const DRY_RUN = process.env.DRY_RUN === 'true' || args.includes('--dry-run');
const batchArg = args.find(a => /^\d+$/.test(a));
const MAX_BATCH_SIZE = 10;
const rawBatchSize = parseInt(process.env.BATCH_SIZE || batchArg || '5', 10);
const BATCH_SIZE = Math.min(Math.max(Number.isFinite(rawBatchSize) ? rawBatchSize : 5, 1), MAX_BATCH_SIZE);
const REPO = process.env.GITHUB_REPOSITORY || 'DebasmitaBose0/ArcadeVerse';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const REQUIRE_USER_ACCOUNT = process.env.REQUIRE_USER_ACCOUNT === 'true';

function nextCooldownMs() {
  // Randomized 12-18s cooldown prevents robotic bursts and respects GitHub secondary rate limits
  return 12000 + Math.floor(Math.random() * 6000);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function cleanIssueBody(body) {
  if (!body) return '';
  // Strip duplicate check results or internal metadata if present, start directly from ## Problem
  const problemIndex = body.indexOf('## Problem');
  if (problemIndex !== -1) {
    return body.slice(problemIndex).trim();
  }
  return body.trim();
}

function filterAllowedLabels(labels) {
  if (!Array.isArray(labels)) return ['nsoc26', 'level3'];
  // Keep strictly ONLY nsoc and level labels (e.g. nsoc26, level3)
  const allowed = labels
    .map(l => String(l).trim())
    .filter(l => /^nsoc\d*$/i.test(l) || /^level\d+$/i.test(l));

  if (!allowed.some(l => /^nsoc/i.test(l))) allowed.unshift('nsoc26');
  if (!allowed.some(l => /^level/i.test(l))) allowed.push('level3');
  return allowed;
}

async function main() {
  console.log('=== ArcadeVerse Safe Issue Publisher ===');
  console.log(`Repository : ${REPO}`);
  console.log(`Batch Size : ${BATCH_SIZE}`);
  console.log(`Dry Run    : ${DRY_RUN}`);

  if (!fs.existsSync(PENDING_FILE)) {
    console.log(`[INFO] No pending issues file found at ${PENDING_FILE}. Nothing to do.`);
    return;
  }

  let pending = [];
  try {
    pending = JSON.parse(fs.readFileSync(PENDING_FILE, 'utf-8'));
  } catch (err) {
    console.error(`[ERROR] Failed to parse ${PENDING_FILE}:`, err.message);
    process.exit(1);
  }

  if (!Array.isArray(pending) || pending.length === 0) {
    console.log('[INFO] Pending queue is empty. All issues published!');
    return;
  }

  let published = [];
  if (fs.existsSync(PUBLISHED_FILE)) {
    try {
      published = JSON.parse(fs.readFileSync(PUBLISHED_FILE, 'utf-8'));
    } catch (_) {
      published = [];
    }
  }

  if (!DRY_RUN && !TOKEN) {
    console.error('[ERROR] PA_TOKEN / GH_TOKEN is required to publish issues.');
    if (REQUIRE_USER_ACCOUNT) {
      console.error('[ABORT] Refusing to fall back to github-actions[bot] because REQUIRE_USER_ACCOUNT=true.');
    }
    process.exit(1);
  }

  let existingTitles = new Set(published.map(p => String(p.title || '').toLowerCase()));
  if (!DRY_RUN) {
    const meRes = await fetch('https://api.github.com/user', {
      headers: {
        'Authorization': `Bearer ${TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'ArcadeVerse-Issue-Publisher',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (!meRes.ok) {
      console.error(`[ERROR] Failed to verify token identity: HTTP ${meRes.status} ${await meRes.text()}`);
      process.exit(1);
    }
    const me = await meRes.json();
    console.log(`Author     : @${me.login} (${me.type})`);
    if (REQUIRE_USER_ACCOUNT && (me.type !== 'User' || /\[bot\]/i.test(me.login))) {
      console.error(`[ABORT] Authenticated account @${me.login} is not a personal User account.`);
      process.exit(1);
    }

    for (let page = 1; page <= 2; page++) {
      const recentRes = await fetch(`https://api.github.com/repos/${REPO}/issues?state=all&per_page=100&page=${page}`, {
        headers: {
          'Authorization': `Bearer ${TOKEN}`,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'ArcadeVerse-Issue-Publisher',
          'X-GitHub-Api-Version': '2022-11-28'
        }
      });
      if (!recentRes.ok) break;
      const recentIssues = await recentRes.json();
      if (!Array.isArray(recentIssues) || recentIssues.length === 0) break;
      recentIssues.forEach(ri => existingTitles.add(String(ri.title || '').toLowerCase()));
      if (recentIssues.length < 100) break;
    }
  }

  const toPublish = pending.slice(0, BATCH_SIZE);
  console.log(`[INFO] Processing ${toPublish.length} issue(s) out of ${pending.length} in queue...`);

  const remaining = pending.slice(BATCH_SIZE);
  const newlyPublished = [];

  for (let i = 0; i < toPublish.length; i++) {
    const issue = toPublish[i];
    console.log(`\n----------------------------------------`);
    console.log(`[${i + 1}/${toPublish.length}] Preparing: "${issue.title}"`);
    const finalLabels = filterAllowedLabels(issue.labels);
    console.log(`Labels : ${finalLabels.join(', ')}`);

    if (!DRY_RUN && existingTitles.has(String(issue.title || '').toLowerCase())) {
      console.log(`[SKIP] Issue with same title already exists in repository. Removing from pending queue.`);
      continue;
    }

    if (DRY_RUN) {
      console.log(`[DRY-RUN] Would create issue. Body preview:`);
      console.log(issue.body.slice(0, 150) + '...\n[DRY-RUN] OK.');
      continue;
    }

    try {
      // Create issue via GitHub REST API
      const res = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${TOKEN}`,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'ArcadeVerse-Issue-Publisher',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        body: JSON.stringify({
          title: issue.title,
          body: cleanIssueBody(issue.body),
          labels: finalLabels
        })
      });

      if (!res.ok) {
        const errorText = await res.text();
        const retryAfter = res.headers.get('retry-after');
        console.error(`[FAILED] HTTP ${res.status}: ${errorText}`);
        if (retryAfter) {
          console.warn(`[RATE-LIMIT] GitHub Retry-After header: ${retryAfter}s`);
        }
        // If we hit secondary rate limit or abuse detection, stop the batch immediately to protect account
        if (res.status === 403 || res.status === 429) {
          console.warn('[RATE-LIMIT] Hit rate limit threshold. Halting further issue creations in this run.');
          remaining.unshift(...toPublish.slice(i));
          break;
        }
        // Otherwise put back in queue and continue
        remaining.push(issue);
        continue;
      }

      const created = await res.json();
      existingTitles.add(String(created.title || '').toLowerCase());
      console.log(`[SUCCESS] Created Issue #${created.number}: ${created.html_url}`);

      newlyPublished.push({
        number: created.number,
        title: created.title,
        url: created.html_url,
        published_at: new Date().toISOString()
      });

      const rateRemaining = parseInt(res.headers.get('x-ratelimit-remaining') || '', 10);
      if (Number.isFinite(rateRemaining) && rateRemaining < 50) {
        console.warn(`[RATE-LIMIT] Primary rate limit remaining is low (${rateRemaining}). Halting batch early for account safety.`);
        remaining.unshift(...toPublish.slice(i + 1));
        break;
      }

      // Crucial: randomized 12-18s cooling delay between issues to respect GitHub Secondary Rate Limits
      if (i < toPublish.length - 1) {
        const delayMs = nextCooldownMs();
        console.log(`[DELAY] Cooling down for ${(delayMs / 1000).toFixed(1)}s to prevent rate-limit triggers...`);
        await sleep(delayMs);
      }
    } catch (err) {
      console.error(`[ERROR] Network error creating issue:`, err.message);
      remaining.push(issue);
    }
  }

  if (!DRY_RUN) {
    // Update pending and published queues
    fs.writeFileSync(PENDING_FILE, JSON.stringify(remaining, null, 2), 'utf-8');
    const updatedPublished = [...published, ...newlyPublished];
    fs.writeFileSync(PUBLISHED_FILE, JSON.stringify(updatedPublished, null, 2), 'utf-8');

    console.log(`\n========================================`);
    console.log(`Published in this run : ${newlyPublished.length}`);
    console.log(`Remaining in queue    : ${remaining.length}`);
    console.log(`Pending queue updated at ${PENDING_FILE}`);

    if (process.env.GITHUB_STEP_SUMMARY) {
      const summaryLines = [
        '### Safe Issue Publisher Summary',
        `- **Published this run:** ${newlyPublished.length}`,
        `- **Remaining in queue:** ${remaining.length}`,
        '',
        '> Wait **5-10 minutes** between runs when publishing multiple batches so your personal GitHub account stays well below secondary anti-spam thresholds.'
      ];
      if (newlyPublished.length > 0) {
        summaryLines.push('', '| Issue | Title |', '| :--- | :--- |');
        newlyPublished.forEach(item => {
          summaryLines.push(`| [#${item.number}](${item.url}) | ${item.title} |`);
        });
      }
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryLines.join('\n') + '\n', 'utf-8');
    }
  }
}

main().catch(err => {
  console.error('[FATAL]', err);
  process.exit(1);
});
