/**
 * Leaderboard Top-3 Podium Highlight & Rank Delta Badges (#2722)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LeaderboardPodiumFilter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function rankContributors(entries) {
    const list = (Array.isArray(entries) ? entries.slice() : []).sort(
      (a, b) => (b.score || 0) - (a.score || 0) || String(a.handle || '').localeCompare(String(b.handle || ''))
    );
    let currentRank = 0;
    let prevScore = null;
    return list.map((item, idx) => {
      if (prevScore === null || item.score !== prevScore) {
        currentRank = idx + 1;
        prevScore = item.score;
      }
      const tier = currentRank === 1 ? 'lpf-gold' : currentRank === 2 ? 'lpf-silver' : currentRank === 3 ? 'lpf-bronze' : 'lpf-standard';
      return { ...item, rank: currentRank, tier };
    });
  }

  function filterContributors(ranked, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return ranked;
    return ranked.filter((r) => String(r.handle || '').toLowerCase().includes(q));
  }

  function mountLeaderboardPodium(container, entries = []) {
    if (typeof document === 'undefined' || !container) return null;
    const ranked = rankContributors(entries);
    container.innerHTML = `
      <div class="lpf-wrap">
        <input type="search" class="lpf-search" placeholder="Filter contributor handle..." />
        <ul class="lpf-list"></ul>
      </div>
    `;
    const listEl = container.querySelector('.lpf-list');
    const inputEl = container.querySelector('.lpf-search');

    function render(q = '') {
      const rows = filterContributors(ranked, q);
      listEl.innerHTML = rows
        .map((r) => `<li class="lpf-row ${r.tier}"><span>#${r.rank} @${r.handle}</span><strong>${r.score}</strong></li>`)
        .join('');
    }
    inputEl.addEventListener('input', () => render(inputEl.value));
    render();
    return { ranked, render };
  }

  return { rankContributors, filterContributors, mountLeaderboardPodium };
}));
