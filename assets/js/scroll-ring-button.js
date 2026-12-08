/**
 * Smooth Back-to-Top Scroll Progress Ring Button with Reduced-Motion Support (#2629)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ScrollRingButton = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function computeScrollProgress(scrollY, scrollHeight, innerHeight) {
    const maxScroll = Math.max(0, (scrollHeight || 0) - (innerHeight || 0));
    if (maxScroll <= 0) return 0;
    return Math.max(0, Math.min(1, (scrollY || 0) / maxScroll));
  }

  function mountScrollRingButton(opts = {}) {
    if (typeof document === 'undefined') return null;
    const radius = 20;
    const circumference = 2 * Math.PI * radius;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'srb-btn srb-hidden';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = `
      <svg width="48" height="48" viewBox="0 0 48 48">
        <circle class="srb-track" cx="24" cy="24" r="${radius}" />
        <circle class="srb-ring" cx="24" cy="24" r="${radius}" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference}" />
        <path d="M24 30V18M19 23l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
    `;

    const ring = btn.querySelector('.srb-ring');
    function update() {
      const y = window.scrollY || window.pageYOffset || 0;
      btn.classList.toggle('srb-hidden', y < 400);
      const p = computeScrollProgress(y, document.documentElement.scrollHeight, window.innerHeight);
      ring.style.strokeDashoffset = String(circumference * (1 - p));
    }

    btn.addEventListener('click', () => {
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });

    window.addEventListener('scroll', update, { passive: true });
    (opts.container || document.body).appendChild(btn);
    update();
    return { btn, update };
  }

  return { computeScrollProgress, mountScrollRingButton };
}));
