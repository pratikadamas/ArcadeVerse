/**
 * Category Quick-Filter Horizontal Scrollbar Engine (#1387)
 * Controls smooth left/right chevron scrolling and auto-centers clicked category chips.
 */

class CategoryScrollTrack {
    constructor(container = null, stepPixels = 150) {
        this.container = container;
        this.stepPixels = stepPixels;
        this.leftButton = null;
        this.rightButton = null;
    }

    init(leftBtn, rightBtn) {
        this.leftButton = leftBtn;
        this.rightButton = rightBtn;

        if (this.leftButton && typeof this.leftButton.addEventListener === 'function') {
            this.leftButton.addEventListener('click', () => this.scrollLeft());
        }
        if (this.rightButton && typeof this.rightButton.addEventListener === 'function') {
            this.rightButton.addEventListener('click', () => this.scrollRight());
        }
        if (this.container && typeof this.container.addEventListener === 'function') {
            this.container.addEventListener('scroll', () => this.updateStepperVisibility());
        }
        this.updateStepperVisibility();
    }

    scrollLeft() {
        if (!this.container) return 0;
        this.container.scrollBy({ left: -this.stepPixels, behavior: 'smooth' });
        return this.container.scrollLeft - this.stepPixels;
    }

    scrollRight() {
        if (!this.container) return 0;
        this.container.scrollBy({ left: this.stepPixels, behavior: 'smooth' });
        return this.container.scrollLeft + this.stepPixels;
    }

    centerPill(pillElement) {
        if (!pillElement || !this.container) return;
        const containerWidth = this.container.clientWidth;
        const pillLeft = pillElement.offsetLeft;
        const pillWidth = pillElement.clientWidth;

        const targetScroll = pillLeft - (containerWidth / 2) + (pillWidth / 2);
        this.container.scrollTo({
            left: Math.max(0, targetScroll),
            behavior: 'smooth'
        });
    }

    updateStepperVisibility() {
        if (!this.container) return;
        const { scrollLeft, scrollWidth, clientWidth } = this.container;

        if (this.leftButton && this.leftButton.style) {
            this.leftButton.style.display = scrollLeft > 10 ? 'flex' : 'none';
        }
        if (this.rightButton && this.rightButton.style) {
            this.rightButton.style.display = (scrollLeft + clientWidth < scrollWidth - 10) ? 'flex' : 'none';
        }
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CategoryScrollTrack };
}

if (typeof window !== 'undefined') {
    window.CategoryScrollTrack = CategoryScrollTrack;
}

/* Issue #4393: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4393() {
  let rafId = 0;
  function schedule(fn) {
    if (rafId) return rafId;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      if (typeof fn === "function") fn();
    });
    return rafId;
  }
  function cancel() {
    if (!rafId) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    else clearTimeout(rafId);
    rafId = 0;
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") cancel();
    });
  }
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4393 = { schedule, cancel };
})();
