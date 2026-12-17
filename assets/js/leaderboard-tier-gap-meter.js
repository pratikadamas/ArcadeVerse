(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLeaderboardTierGapMeter = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_TIERS = [
    { name: 'Bronze', minPoints: 0 },
    { name: 'Silver', minPoints: 500 },
    { name: 'Gold', minPoints: 1500 },
    { name: 'Platinum', minPoints: 3000 },
    { name: 'Diamond', minPoints: 5000 }
  ];

  function computePercentile(rank, totalCount) {
    if (!totalCount || totalCount <= 1) return 100;
    var safeRank = Math.max(1, Math.min(totalCount, Number(rank) || 1));
    return Math.round(((totalCount - safeRank) / (totalCount - 1)) * 100);
  }

  function computeTierGap(points, tiers) {
    var list = Array.isArray(tiers) && tiers.length ? tiers : DEFAULT_TIERS;
    var pts = Math.max(0, Number(points) || 0);
    var current = list[0];
    var next = null;

    for (var i = 0; i < list.length; i += 1) {
      if (pts >= list[i].minPoints) {
        current = list[i];
        next = list[i + 1] || null;
      }
    }

    if (!next) {
      return {
        currentTier: current.name,
        nextTier: null,
        pointsRemaining: 0,
        progressPct: 100
      };
    }

    var span = Math.max(1, next.minPoints - current.minPoints);
    var progressPct = Math.max(0, Math.min(100, Math.round(((pts - current.minPoints) / span) * 100)));
    return {
      currentTier: current.name,
      nextTier: next.name,
      pointsRemaining: Math.max(0, next.minPoints - pts),
      progressPct: progressPct
    };
  }

  function renderTierGapMeter(container, rank, totalCount, points, tiers) {
    if (!container || typeof document === 'undefined') return null;
    var pct = computePercentile(rank, totalCount);
    var gap = computeTierGap(points, tiers);

    var wrap = document.createElement('div');
    wrap.className = 'av-tier-gap-wrap';

    var badge = document.createElement('span');
    badge.className = 'av-percentile-badge';
    badge.textContent = 'Top ' + Math.max(1, 100 - pct) + '%';

    var bar = document.createElement('div');
    bar.className = 'av-tier-bar';
    bar.title = gap.nextTier
      ? gap.pointsRemaining + ' pts to ' + gap.nextTier
      : 'Max tier reached (' + gap.currentTier + ')';

    var fill = document.createElement('div');
    fill.className = 'av-tier-fill';
    fill.style.width = gap.progressPct + '%';
    bar.appendChild(fill);

    wrap.appendChild(badge);
    wrap.appendChild(bar);
    container.appendChild(wrap);
    return wrap;
  }

  return {
    DEFAULT_TIERS: DEFAULT_TIERS,
    computePercentile: computePercentile,
    computeTierGap: computeTierGap,
    renderTierGapMeter: renderTierGapMeter
  };
}));
