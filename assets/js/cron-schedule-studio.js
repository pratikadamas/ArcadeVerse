/**
 * Interactive 5-Field Cron Expression Schedule Parser & Next-Occurrence Timeline Studio
 * Pure Vanilla JS + CSS3 parser supporting *, ,, -, /, named months/weekdays,
 * human-readable explanation, and next-N UTC execution timestamps.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CronScheduleStudio = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MONTH_NAMES = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };

  const DOW_NAMES = {
    sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6
  };

  function normalizeToken(token, namesMap) {
    const low = token.toLowerCase();
    if (namesMap && Object.prototype.hasOwnProperty.call(namesMap, low)) {
      return String(namesMap[low]);
    }
    return low;
  }

  function parseField(expr, min, max, namesMap, fieldName) {
    const parts = expr.split(',');
    const values = new Set();

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i].trim();
      if (!part) throw new Error('Empty segment in ' + fieldName);

      const stepSplit = part.split('/');
      if (stepSplit.length > 2) throw new Error('Invalid step syntax in ' + fieldName + ': ' + part);
      const rangePart = stepSplit[0];
      const step = stepSplit.length === 2 ? parseInt(stepSplit[1], 10) : 1;
      if (isNaN(step) || step <= 0) throw new Error('Invalid step value in ' + fieldName + ': ' + part);

      let start, end;
      if (rangePart === '*') {
        start = min;
        end = max;
      } else if (rangePart.indexOf('-') !== -1) {
        const bounds = rangePart.split('-');
        if (bounds.length !== 2) throw new Error('Invalid range in ' + fieldName + ': ' + part);
        start = parseInt(normalizeToken(bounds[0], namesMap), 10);
        end = parseInt(normalizeToken(bounds[1], namesMap), 10);
      } else {
        start = parseInt(normalizeToken(rangePart, namesMap), 10);
        end = stepSplit.length === 2 ? max : start;
      }

      if (isNaN(start) || isNaN(end) || start < min || end > max || start > end) {
        throw new Error('Out-of-bounds value in ' + fieldName + ': ' + part);
      }

      for (let v = start; v <= end; v += step) {
        values.add(v === 7 && fieldName === 'day-of-week' ? 0 : v);
      }
    }

    return Array.from(values).sort(function (a, b) { return a - b; });
  }

  function parseCron(expression) {
    const trimmed = String(expression || '').trim();
    const fields = trimmed.split(/\s+/);
    if (fields.length !== 5) {
      throw new Error('Expected 5 cron fields, got ' + fields.length);
    }

    const minute = parseField(fields[0], 0, 59, null, 'minute');
    const hour = parseField(fields[1], 0, 23, null, 'hour');
    const dom = parseField(fields[2], 1, 31, null, 'day-of-month');
    const month = parseField(fields[3], 1, 12, MONTH_NAMES, 'month');
    const dow = parseField(fields[4], 0, 7, DOW_NAMES, 'day-of-week');

    return {
      expression: trimmed,
      minute: minute,
      hour: hour,
      dom: dom,
      month: month,
      dow: dow,
      domWildcard: fields[2] === '*',
      dowWildcard: fields[4] === '*'
    };
  }

  function matchesDateUTC(parsed, date) {
    const m = date.getUTCMinutes();
    const h = date.getUTCHours();
    const d = date.getUTCDate();
    const mo = date.getUTCMonth() + 1;
    const dw = date.getUTCDay();

    if (parsed.minute.indexOf(m) === -1) return false;
    if (parsed.hour.indexOf(h) === -1) return false;
    if (parsed.month.indexOf(mo) === -1) return false;

    const domMatch = parsed.dom.indexOf(d) !== -1;
    const dowMatch = parsed.dow.indexOf(dw) !== -1;
    if (!parsed.domWildcard && !parsed.dowWildcard) {
      return domMatch || dowMatch;
    }
    return domMatch && dowMatch;
  }

  function getNextOccurrences(expression, fromDate, count) {
    const parsed = typeof expression === 'string' ? parseCron(expression) : expression;
    const targetCount = count || 20;
    const start = fromDate ? new Date(fromDate.getTime()) : new Date();
    start.setUTCSeconds(0, 0);
    start.setUTCMinutes(start.getUTCMinutes() + 1);

    const results = [];
    const cursor = new Date(start.getTime());
    const maxIterations = 525600 * 5; // up to 5 years of minutes for Feb 29

    for (let i = 0; i < maxIterations && results.length < targetCount; i++) {
      if (matchesDateUTC(parsed, cursor)) {
        results.push(new Date(cursor.getTime()));
      }
      cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
    }

    return results;
  }

  function describeCron(expression) {
    const p = parseCron(expression);
    return (
      'Minutes: [' + p.minute.slice(0, 6).join(', ') + (p.minute.length > 6 ? '...' : '') + '] | ' +
      'Hours: [' + p.hour.slice(0, 6).join(', ') + (p.hour.length > 6 ? '...' : '') + '] | ' +
      'Months: [' + p.month.join(', ') + ']'
    );
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'cron-lab-shell';

    const header = document.createElement('div');
    header.className = 'cron-lab-header';
    header.innerHTML = '<h2>Cron Expression Schedule Studio</h2><p>5-Field Parser &amp; Next-20 UTC Execution Timeline</p>';

    const controls = document.createElement('div');
    controls.className = 'cron-lab-controls';
    controls.innerHTML = '<input type="text" value="*/15 9-17 * * mon-fri" data-role="expr" aria-label="Cron expression">';

    const summary = document.createElement('div');
    summary.className = 'cron-lab-summary';

    const timeline = document.createElement('pre');
    timeline.className = 'cron-lab-timeline';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(summary);
    root.appendChild(timeline);
    container.appendChild(root);

    const exprEl = controls.querySelector('[data-role="expr"]');

    function render() {
      try {
        const desc = describeCron(exprEl.value);
        const runs = getNextOccurrences(exprEl.value, new Date(), 20);
        summary.textContent = desc;
        summary.className = 'cron-lab-summary';
        timeline.textContent = runs.map(function (d, idx) {
          return String(idx + 1).padStart(2, '0') + '. ' + d.toISOString();
        }).join('\n');
      } catch (err) {
        summary.textContent = 'Error: ' + err.message;
        summary.className = 'cron-lab-summary cron-error';
        timeline.textContent = '';
      }
    }

    exprEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    parseCron: parseCron,
    getNextOccurrences: getNextOccurrences,
    describeCron: describeCron,
    initUI: initUI
  };
}));
