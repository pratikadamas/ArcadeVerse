/**
 * Interactive Cron / Systemd Calendar & RRule Recurrence Rule Expander (#2708)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RRuleCalendarLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  function parseRRule(str) {
    const rule = {};
    for (const part of String(str || '').split(';')) {
      const [k, v] = part.split('=');
      if (k && v) rule[k.trim().toUpperCase()] = v.trim();
    }
    return rule;
  }

  function expandMonthlyNthDay(year, month1, dayCode, nth) {
    const targetDow = DAYS.indexOf(dayCode);
    if (targetDow === -1) return null;
    const daysInMonth = new Date(Date.UTC(year, month1, 0)).getUTCDate();
    const matches = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(year, month1 - 1, d));
      if (dt.getUTCDay() === targetDow) matches.push(dt.toISOString().slice(0, 10));
    }
    if (nth > 0) return matches[nth - 1] || null;
    if (nth < 0) return matches[matches.length + nth] || null;
    return matches;
  }

  function expandRRule(rruleStr, startIso, countLimit = 10) {
    const rule = parseRRule(rruleStr);
    const count = Math.min(countLimit, parseInt(rule.COUNT || countLimit, 10));
    const out = [];
    const start = new Date(`${startIso}T00:00:00Z`);
    let y = start.getUTCFullYear();
    let m = start.getUTCMonth() + 1;

    if (rule.FREQ === 'MONTHLY' && rule.BYDAY) {
      const match = /^(-?\d+)([A-Z]{2})$/.exec(rule.BYDAY);
      if (match) {
        const nth = parseInt(match[1], 10);
        const code = match[2];
        while (out.length < count) {
          const iso = expandMonthlyNthDay(y, m, code, nth);
          if (iso && iso >= startIso) out.push(iso);
          m++;
          if (m > 12) { m = 1; y++; }
        }
      }
    }
    return out;
  }

  function mountRRuleLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const dates = expandRRule('FREQ=MONTHLY;BYDAY=2MO;COUNT=4', '2026-01-01');
    container.innerHTML = `<div class="rcl-lab"><h2>RFC 5545 RRULE Calendar Lab</h2><p>Occurrences: ${dates.join(', ')}</p></div>`;
    return { dates };
  }

  return { parseRRule, expandMonthlyNthDay, expandRRule, mountRRuleLab };
}));
