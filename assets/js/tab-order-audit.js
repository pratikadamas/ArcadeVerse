/**
 * Visual Tab-Order Sequence Overlay Helper for Focus Audits
 * Identifies focusable interactive elements, sorts by positive tabindex then DOM order,
 * overlays sequential numeric badges, and cleans up cleanly on disable.
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TabOrderAudit = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    'summary'
  ].join(', ');

  /**
   * Sorts elements following W3C HTML keyboard tab navigation rules:
   * 1. Elements with positive tabindex (1, 2, 3...) sorted numerically.
   * 2. Elements with tabindex 0 or default focusable elements in document DOM order.
   * 3. Negative tabindex (-1) excluded.
   * @param {HTMLElement[]} elements
   * @returns {HTMLElement[]}
   */
  function sortFocusableSequence(elements) {
    if (!Array.isArray(elements)) return [];

    const positiveGroup = [];
    const zeroGroup = [];

    elements.forEach((el, index) => {
      if (!el || typeof el.getAttribute !== 'function') return;

      const rawTabindex = el.getAttribute('tabindex');
      const tabIndexVal = rawTabindex !== null ? parseInt(rawTabindex, 10) : 0;

      // Filter out invalid/negative tabindexes
      if (tabIndexVal < 0) return;

      if (tabIndexVal > 0) {
        positiveGroup.push({ el, tabIndex: tabIndexVal, domOrder: index });
      } else {
        zeroGroup.push({ el, tabIndex: 0, domOrder: index });
      }
    });

    positiveGroup.sort((a, b) => {
      if (a.tabIndex !== b.tabIndex) {
        return a.tabIndex - b.tabIndex;
      }
      return a.domOrder - b.domOrder;
    });

    return positiveGroup.concat(zeroGroup).map(item => item.el);
  }

  class TabOrderAuditEngine {
    constructor(rootContainer) {
      this.root = rootContainer || (typeof document !== 'undefined' ? document.body : null);
      this.isActive = false;
      this.badgeNodes = [];
    }

    queryFocusableElements() {
      if (!this.root || typeof this.root.querySelectorAll !== 'function') return [];
      const nodelist = this.root.querySelectorAll(FOCUSABLE_SELECTOR);
      const visibleElements = [];

      for (let i = 0; i < nodelist.length; i++) {
        const el = nodelist[i];

        // Ensure element is not disabled
        if (el.disabled || el.getAttribute('aria-hidden') === 'true') continue;

        // Skip hidden elements if in browser DOM
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
            continue;
          }
        }

        visibleElements.push(el);
      }

      return sortFocusableSequence(visibleElements);
    }

    enableAudit() {
      if (this.isActive) return;
      this.isActive = true;

      if (typeof document !== 'undefined') {
        document.body.classList.add('arcadeverse-tab-audit-active');
      }

      const elements = this.queryFocusableElements();
      this.badgeNodes = [];

      elements.forEach((el, index) => {
        const badgeNumber = index + 1;
        el.setAttribute('data-tab-audit-id', String(badgeNumber));

        if (typeof document !== 'undefined' && typeof el.getBoundingClientRect === 'function') {
          const rect = el.getBoundingClientRect();
          const badge = document.createElement('div');
          badge.className = 'arcadeverse-tab-order-badge';
          badge.textContent = String(badgeNumber);

          const scrollX = window.scrollX || window.pageXOffset || 0;
          const scrollY = window.scrollY || window.pageYOffset || 0;

          badge.style.left = `${rect.left + scrollX + 8}px`;
          badge.style.top = `${rect.top + scrollY + 8}px`;

          document.body.appendChild(badge);
          this.badgeNodes.push(badge);
        }
      });
    }

    disableAudit() {
      if (!this.isActive) return;
      this.isActive = false;

      if (typeof document !== 'undefined') {
        document.body.classList.remove('arcadeverse-tab-audit-active');
      }

      // Remove all created badge elements from DOM
      this.badgeNodes.forEach(badge => {
        if (badge && badge.parentNode) {
          badge.parentNode.removeChild(badge);
        }
      });
      this.badgeNodes = [];

      // Clean data attributes from interactive nodes
      if (this.root && typeof this.root.querySelectorAll === 'function') {
        const labeled = this.root.querySelectorAll('[data-tab-audit-id]');
        for (let i = 0; i < labeled.length; i++) {
          labeled[i].removeAttribute('data-tab-audit-id');
        }
      }
    }

    toggleAudit() {
      if (this.isActive) {
        this.disableAudit();
      } else {
        this.enableAudit();
      }
      return this.isActive;
    }
  }

  return {
    FOCUSABLE_SELECTOR,
    sortFocusableSequence,
    TabOrderAuditEngine
  };
}));
