/**
 * Safe LocalStorage Backup Export & JSON Integrity Checker Widget (#2631)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SaveBackupWidget = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const ALLOWED_PREFIXES = ['arcadeverse_', 'av_'];

  function isAllowedKey(key) {
    return ALLOWED_PREFIXES.some((p) => String(key).startsWith(p));
  }

  function collectBackup(storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const data = {};
    if (store) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && isAllowedKey(key)) {
          try {
            data[key] = store.getItem(key);
          } catch (_) {}
        }
      }
    }
    return { schema: 'arcadeverse-backup-v1', exportedAt: new Date().toISOString(), data };
  }

  function validateBackupJson(raw) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schema !== 'arcadeverse-backup-v1' || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
        return { valid: false, error: 'Invalid backup schema' };
      }
      const filtered = {};
      for (const [k, v] of Object.entries(parsed.data)) {
        if (isAllowedKey(k) && typeof v === 'string') {
          filtered[k] = v;
        }
      }
      return { valid: true, data: filtered };
    } catch (err) {
      return { valid: false, error: 'Malformed JSON' };
    }
  }

  function mountSaveBackupWidget(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="sbw-widget">
        <button type="button" class="sbw-btn" data-action="export">Export Save Backup</button>
        <input type="file" accept=".json" class="sbw-file" data-el="file" />
        <span class="sbw-status" data-el="status"></span>
      </div>
    `;
    const statusEl = container.querySelector('[data-el="status"]');
    container.querySelector('[data-action="export"]').addEventListener('click', () => {
      const payload = JSON.stringify(collectBackup(), null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'arcadeverse-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      statusEl.textContent = 'Backup exported.';
    });
    container.querySelector('[data-el="file"]').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      file.text().then((txt) => {
        const res = validateBackupJson(txt);
        if (!res.valid) {
          statusEl.textContent = res.error;
          return;
        }
        for (const [k, v] of Object.entries(res.data)) {
          try { localStorage.setItem(k, v); } catch (_) {}
        }
        statusEl.textContent = `Restored ${Object.keys(res.data).length} keys.`;
      });
    });
    return { collectBackup, validateBackupJson };
  }

  return { isAllowedKey, collectBackup, validateBackupJson, mountSaveBackupWidget };
}));
