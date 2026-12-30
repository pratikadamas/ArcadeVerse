/**
 * ArcadeVerse - Global Navigation & Theme Engine
 * Handles responsive mobile navigation drawer, hamburger button state,
 * ARIA accessibility attributes, navbar scroll effects, Back to Top button,
 * and seamless Dark / Light Mode theme switching.
 */

(() => {
  // Theme Switching Engine
  const THEME_KEY = "arcadeverse_theme_mode";
  const THEME_ALT_KEY = "arcadeverse_theme";
  const THEME_MANUAL_KEY = "arcadeverse_theme_manual";

  function getSystemTheme() {
    if (typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      return "light";
    }
    return "dark";
  }

  function getStoredTheme() {
    try {
      const saved =
        localStorage.getItem("arcadeverse-theme") ||
        localStorage.getItem(THEME_ALT_KEY) ||
        localStorage.getItem(THEME_KEY);
      if (saved && typeof saved === "string" && saved.trim()) {
        return saved.trim();
      }
    } catch (_) {}
    return getSystemTheme();
  }

  function applyThemeMode(mode, persist = true) {
    const root = document.documentElement;
    if (!persist && root.getAttribute("data-seasonal") === "christmas") {
      mode = "dark";
    }
    root.setAttribute("data-theme", mode);
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, mode);
        localStorage.setItem(THEME_ALT_KEY, mode);
        localStorage.setItem("arcadeverse-theme", mode);
        localStorage.setItem(THEME_MANUAL_KEY, "true");
      } catch (_) {}
    }

    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      const nextLabel = mode === "light" ? "Switch to dark theme" : "Switch to light theme";
      btn.setAttribute("aria-label", nextLabel);
      btn.setAttribute("title", nextLabel);
      const iconWrap = btn.querySelector(".theme-icon-wrap") || btn.querySelector(".mobile-nav-icon");
      if (iconWrap) {
        iconWrap.innerHTML = mode === "light" ? '<i data-lucide="moon"></i>' : '<i data-lucide="sun"></i>';
      }
      const labelText = btn.querySelector(".theme-label-text");
      if (labelText) {
        labelText.textContent = mode === "light" ? "Switch to Dark Theme" : "Switch to Light Theme";
      }
    });

    if (window.lucide) {
      lucide.createIcons();
    }

    window.dispatchEvent(new CustomEvent("arcadeverse:theme-mode-changed", {
      detail: {
        mode,
        isManual: persist,
        systemMode: getSystemTheme()
      }
    }));
  }

  function toggleThemeMode() {
    const root = document.documentElement;
    if (root.getAttribute("data-seasonal") === "christmas") {
      if (typeof window !== "undefined" && window.ArcadeChristmas && typeof window.ArcadeChristmas.deactivate === "function") {
        window.ArcadeChristmas.deactivate(true);
      } else {
        root.removeAttribute("data-seasonal");
        root.classList.remove("theme-christmas-special");
      }
      if (typeof window !== "undefined" && window.ThemeCustomizer && typeof window.ThemeCustomizer.switchTheme === "function") {
        window.ThemeCustomizer.switchTheme("light", true);
      }
      applyThemeMode("light", true);
      return;
    }
    const current = root.getAttribute("data-theme") || getStoredTheme();
    const next = current === "light" ? "dark" : "light";
    if (typeof window !== "undefined" && window.ThemeCustomizer && typeof window.ThemeCustomizer.switchTheme === "function") {
      window.ThemeCustomizer.switchTheme(next, true);
    } else {
      ["--bg-main", "--bg-card", "--accent-primary", "--accent-secondary", "--text-primary", "--text-secondary", "--border-focus"].forEach((p) => {
        root.style.removeProperty(p);
      });
    }
    try { localStorage.removeItem("arcadeverse_theme_studio_v1"); } catch (_) {}
    applyThemeMode(next, true);
  }

  // Apply immediately to prevent flash of wrong theme (FOUC)
  const initialMode = getStoredTheme();
  document.documentElement.setAttribute("data-theme", initialMode);

  // Seasonal Christmas Theme Bootstrap (Auto-active on Dec 25; manual off-season via Theme Studio)
  function isChristmasSeasonalActiveNow() {
    try {
      const params = typeof window !== "undefined" && window.location
        ? new URLSearchParams(window.location.search)
        : null;
      const seasonalParam = params ? (params.get("seasonal") || "").toLowerCase() : "";
      if (seasonalParam === "off" || seasonalParam === "none" || seasonalParam === "default") return false;
      if (seasonalParam === "christmas") return true;
      const now = new Date();
      if (now.getMonth() === 11 && now.getDate() === 25) {
        const key = `${now.getFullYear()}-12-25`;
        return localStorage.getItem("arcadeverse_christmas_dismissed_date") !== key;
      }
      return localStorage.getItem("arcadeverse_christmas_manual") === "true";
    } catch (_) {
      return false;
    }
  }

  function loadChristmasSpecialAssets() {
    if (typeof document === "undefined") return;
    const cssHref = "features/christmas-special_DebasmitaBose0/feature.css?v=20261225f";
    const jsSrc = "features/christmas-special_DebasmitaBose0/feature.js?v=20261225f";
    if (document.head && !document.querySelector('link[href^="features/christmas-special_DebasmitaBose0/feature.css"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = cssHref;
      document.head.appendChild(link);
    }
    const attachScript = () => {
      if (document.body && !document.querySelector('script[src^="features/christmas-special_DebasmitaBose0/feature.js"]')) {
        const script = document.createElement("script");
        script.src = jsSrc;
        script.defer = true;
        document.body.appendChild(script);
      }
    };
    if (document.body) {
      attachScript();
    } else {
      document.addEventListener("DOMContentLoaded", attachScript, { once: true });
    }
  }

  if (isChristmasSeasonalActiveNow()) {
    document.documentElement.setAttribute("data-prev-theme", initialMode);
    document.documentElement.setAttribute("data-theme", "dark");
    document.documentElement.setAttribute("data-seasonal", "christmas");
    document.documentElement.classList.add("theme-christmas-special");
    loadChristmasSpecialAssets();
  }

  // Respect system color preference changes dynamically if no custom manual preference is saved (#896)
  if (typeof window !== "undefined" && window.matchMedia) {
    const colorSchemeMedia = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemThemeChange = (e) => {
      try {
        const isManual = localStorage.getItem(THEME_MANUAL_KEY) === "true";
        if (!isManual && document.documentElement.getAttribute("data-seasonal") !== "christmas") {
          applyThemeMode(e.matches ? "light" : "dark", false);
        }
      } catch (_) {}
    };
    if (typeof colorSchemeMedia.addEventListener === "function") {
      colorSchemeMedia.addEventListener("change", onSystemThemeChange);
    } else if (typeof colorSchemeMedia.addListener === "function") {
      colorSchemeMedia.addListener(onSystemThemeChange);
    }
  }

  // Expose global ArcadeTheme helper for accessibility and shortcuts
  window.ArcadeTheme = {
    getTheme: () => document.documentElement.getAttribute("data-theme") || getStoredTheme(),
    toggleTheme: toggleThemeMode,
    setTheme: (m) => applyThemeMode(m, true)
  };

  document.addEventListener("DOMContentLoaded", () => {
    const startMode = document.documentElement.getAttribute("data-seasonal") === "christmas" ? "dark" : initialMode;
    applyThemeMode(startMode, false);

    // Bind all theme toggle buttons
    document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        toggleThemeMode();
      });
    });

    const navbar = document.getElementById("navbar");
    const menuBtn = document.getElementById("mobile-menu-btn") || document.getElementById("hamburger-btn");
    const mobileDrawer = document.getElementById("mobile-nav-drawer");

    if (menuBtn && mobileDrawer) {
      // Screen-reader dialog containment attributes
      if (!mobileDrawer.hasAttribute("role")) {
        mobileDrawer.setAttribute("role", "dialog");
      }
      mobileDrawer.setAttribute("aria-modal", "true");
      if (!mobileDrawer.hasAttribute("aria-label")) {
        mobileDrawer.setAttribute("aria-label", "Mobile navigation menu");
      }

      function getFocusableElements() {
        const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
        return Array.from(mobileDrawer.querySelectorAll(selector)).filter((el) => {
          return Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
        });
      }

      function openMobileMenu() {
        menuBtn.classList.add("active");
        menuBtn.setAttribute("aria-expanded", "true");
        mobileDrawer.classList.add("open");
        mobileDrawer.setAttribute("aria-hidden", "false");

        // Transfer keyboard focus to the first focusable element inside the drawer
        requestAnimationFrame(() => {
          const focusables = getFocusableElements();
          if (focusables.length > 0) {
            focusables[0].focus();
          } else {
            mobileDrawer.setAttribute("tabindex", "-1");
            mobileDrawer.focus();
          }
        });
      }

      function closeMobileMenu(restoreFocus = true) {
        menuBtn.classList.remove("active");
        menuBtn.setAttribute("aria-expanded", "false");
        mobileDrawer.classList.remove("open");
        mobileDrawer.setAttribute("aria-hidden", "true");

        if (restoreFocus) {
          menuBtn.focus();
        }
      }

      function toggleMobileMenu() {
        const isOpen = mobileDrawer.classList.contains("open");
        if (isOpen) {
          closeMobileMenu(true);
        } else {
          openMobileMenu();
        }
      }

      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleMobileMenu();
      });

      // Close when clicking any nav link inside drawer
      const drawerLinks = mobileDrawer.querySelectorAll("a");
      drawerLinks.forEach((link) => {
        link.addEventListener("click", () => {
          closeMobileMenu(false);
        });
      });

      // Close on click outside navbar and restore focus to hamburger toggle
      document.addEventListener("click", (e) => {
        if (mobileDrawer.classList.contains("open") && navbar && !navbar.contains(e.target)) {
          closeMobileMenu(true);
        }
      });

      // Keyboard Focus Trap & Escape Dismissal
      document.addEventListener("keydown", (e) => {
        if (!mobileDrawer.classList.contains("open")) return;

        // Escape dismisses drawer cleanly and restores focus to hamburger toggle
        if (e.key === "Escape") {
          e.preventDefault();
          closeMobileMenu(true);
          return;
        }

        // Tab Navigation Containment Trap
        if (e.key === "Tab") {
          const focusables = getFocusableElements();
          if (focusables.length === 0) {
            e.preventDefault();
            return;
          }

          const firstEl = focusables[0];
          const lastEl = focusables[focusables.length - 1];

          if (e.shiftKey) {
            // Shift + Tab: wrap from first element to last
            if (document.activeElement === firstEl || !mobileDrawer.contains(document.activeElement)) {
              e.preventDefault();
              lastEl.focus();
            }
          } else {
            // Tab: wrap from last element to first
            if (document.activeElement === lastEl || !mobileDrawer.contains(document.activeElement)) {
              e.preventDefault();
              firstEl.focus();
            }
          }
        }
      });

      // Close without focus stealing if window is resized beyond mobile breakpoint
      window.addEventListener("resize", () => {
        if (window.innerWidth > 1280 && mobileDrawer.classList.contains("open")) {
          closeMobileMenu(false);
        }
      }, { passive: true });
    }

    // Smooth navbar squeeze & glassy effect on scroll
    if (navbar) {
      const handleNavbarScroll = (scrollPos) => {
        if (scrollPos > 30) {
          navbar.classList.add("scrolled");
        } else {
          navbar.classList.remove("scrolled");
        }
      };

      window.addEventListener("scroll", () => {
        handleNavbarScroll(window.scrollY);
      }, { passive: true });

      // Support scroll containers (e.g. docs-content-pane in docs.html dual-pane viewport)
      const docsPane = document.getElementById("docs-content-pane");
      if (docsPane) {
        docsPane.addEventListener("scroll", () => {
          handleNavbarScroll(docsPane.scrollTop);
        }, { passive: true });
      }
    }

    // Smart Scroll Button Engine: Down arrow while scrolling down -> Up arrow at footer
    const backToTopBtn = document.getElementById("back-to-top-btn");
    if (backToTopBtn) {
      const docsContentEl = document.querySelector(".docs-content");
      const docsScrollContainer =
        docsContentEl && docsContentEl.scrollHeight - docsContentEl.clientHeight > 60
          ? docsContentEl
          : document.querySelector(".docs-content-pane") || docsContentEl;
      const footerEl = document.querySelector("footer.footer, footer, .footer");

      const isReducedScrollMotion = () => {
        try {
          return (
            document.documentElement.classList.contains("a11y-reduced-motion") ||
            (typeof window.matchMedia === "function" &&
              window.matchMedia("(prefers-reduced-motion: reduce)").matches)
          );
        } catch (_) {
          return false;
        }
      };

      let isUpMode = false;
      let hasScrolledDown = false;

      const syncScrollArrowState = () => {
        const winY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
        const paneY = docsScrollContainer ? docsScrollContainer.scrollTop || 0 : 0;
        const usePane =
          Boolean(docsScrollContainer) &&
          docsScrollContainer.scrollHeight - docsScrollContainer.clientHeight > 60 &&
          winY <= 120;

        const currentPos = usePane && docsScrollContainer ? paneY : winY;
        const maxScroll =
          usePane && docsScrollContainer
            ? Math.max(0, docsScrollContainer.scrollHeight - docsScrollContainer.clientHeight)
            : Math.max(
                0,
                Math.max(
                  document.documentElement.scrollHeight || 0,
                  document.body ? document.body.scrollHeight : 0
                ) - window.innerHeight
              );

        if (maxScroll <= 80) {
          isUpMode = false;
          hasScrolledDown = false;
          backToTopBtn.classList.remove("visible", "is-scroll-down");
          backToTopBtn.style.display = "";
          backToTopBtn.setAttribute("aria-label", "Back to top");
          backToTopBtn.setAttribute("title", "Back to top");
          return;
        }

        const topNavbarThreshold = 36;
        const atNavbar = currentPos <= topNavbarThreshold;
        if (currentPos > 80) {
          hasScrolledDown = true;
        }

        let atFooter = false;
        if (usePane && docsScrollContainer) {
          atFooter =
            docsScrollContainer.scrollTop + docsScrollContainer.clientHeight >=
            docsScrollContainer.scrollHeight - 140;
        } else {
          const docHeight = Math.max(
            document.documentElement.scrollHeight || 0,
            document.body ? document.body.scrollHeight : 0
          );
          const nearBottom = winY + window.innerHeight >= docHeight - 140;
          const footerVisible = footerEl
            ? footerEl.getBoundingClientRect().top <= window.innerHeight - 80
            : false;
          atFooter = nearBottom || footerVisible;
        }

        if (atFooter) {
          isUpMode = true;
        } else if (atNavbar) {
          isUpMode = false;
        }

        if (!hasScrolledDown && !isUpMode) {
          backToTopBtn.classList.remove("visible", "is-scroll-down");
          backToTopBtn.style.display = "";
          backToTopBtn.setAttribute("aria-label", "Scroll down");
          backToTopBtn.setAttribute("title", "Scroll to footer");
          return;
        }

        backToTopBtn.classList.add("visible");
        if (docsContentEl) backToTopBtn.style.display = "flex";

        if (isUpMode) {
          backToTopBtn.classList.remove("is-scroll-down");
          backToTopBtn.setAttribute("aria-label", "Back to top");
          backToTopBtn.setAttribute("title", "Back to top");
        } else {
          backToTopBtn.classList.add("is-scroll-down");
          backToTopBtn.setAttribute("aria-label", "Scroll to bottom");
          backToTopBtn.setAttribute("title", "Scroll to footer");
        }
      };

      window.addEventListener("scroll", syncScrollArrowState, { passive: true });
      window.addEventListener("resize", syncScrollArrowState, { passive: true });
      if (docsScrollContainer) {
        docsScrollContainer.addEventListener("scroll", syncScrollArrowState, { passive: true });
      }
      if (docsContentEl && docsContentEl !== docsScrollContainer) {
        docsContentEl.addEventListener("scroll", syncScrollArrowState, { passive: true });
      }

      backToTopBtn.addEventListener("click", () => {
        const behavior = isReducedScrollMotion() ? "auto" : "smooth";
        const winY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
        const usePane =
          Boolean(docsScrollContainer) &&
          docsScrollContainer.scrollHeight - docsScrollContainer.clientHeight > 60 &&
          winY <= 120;

        if (backToTopBtn.classList.contains("is-scroll-down")) {
          if (usePane && docsScrollContainer) {
            docsScrollContainer.scrollTo({
              top: Math.max(0, docsScrollContainer.scrollHeight - docsScrollContainer.clientHeight),
              behavior
            });
          } else if (footerEl) {
            const footerBottom = footerEl.getBoundingClientRect().bottom + winY;
            window.scrollTo({
              top: Math.max(0, footerBottom - window.innerHeight),
              behavior
            });
          } else {
            const docHeight = Math.max(
              document.documentElement.scrollHeight || 0,
              document.body ? document.body.scrollHeight : 0
            );
            window.scrollTo({
              top: Math.max(0, docHeight - window.innerHeight),
              behavior
            });
          }
        } else {
          if (docsScrollContainer && docsScrollContainer.scrollTop > 0) {
            docsScrollContainer.scrollTo({ top: 0, behavior });
          }
          if (docsContentEl && docsContentEl !== docsScrollContainer && docsContentEl.scrollTop > 0) {
            docsContentEl.scrollTo({ top: 0, behavior });
          }
          if (winY > 0) {
            window.scrollTo({ top: 0, behavior });
          }
        }
      });

      backToTopBtn.__avSyncScrollArrow = syncScrollArrowState;
      syncScrollArrowState();
    }

    // Back navigation button on non-home subpages (supports standalone PWA & multi-page navigation)
    (function injectSubpageBackButton() {
      const pathFile = ((window.location.pathname || "").split("/").pop() || "index.html").toLowerCase();
      if (pathFile === "index.html" || pathFile === "") return;
      if (document.getElementById("av-page-back-btn")) return;

      const host =
        document.querySelector(".docs-hero-panel") ||
        document.querySelector("#main-content .page-hero") ||
        document.querySelector(".page-container > .section-header") ||
        document.getElementById("main-content") ||
        document.querySelector("main");
      if (!host) return;

      const wrap = document.createElement("div");
      wrap.className = "av-back-nav-wrap";

      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.id = "av-page-back-btn";
      backBtn.className = "av-page-back-btn";
      backBtn.setAttribute("aria-label", "Go back to previous page");
      backBtn.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Back</span>';

      backBtn.addEventListener("click", () => {
        try {
          if (window.history.length > 1 && document.referrer && new URL(document.referrer).origin === window.location.origin) {
            window.history.back();
            return;
          }
        } catch (_) {}
        window.location.href = "index.html";
      });

      wrap.appendChild(backBtn);
      host.insertBefore(wrap, host.firstChild);
    })();

    // Persistent Top-Left Theme Quick Switcher when Christmas bar is inactive (never crowds bottom navbar)
    (function initTopLeftThemeSwitcher() {
      if (document.getElementById("av-top-theme-pill")) return;
      const pill = document.createElement("div");
      pill.id = "av-top-theme-pill";
      pill.className = "av-top-theme-pill";
      pill.setAttribute("role", "region");
      pill.setAttribute("aria-label", "Quick Theme Switcher");

      const sel = document.createElement("select");
      sel.id = "av-top-theme-select";
      sel.className = "av-top-theme-select";
      sel.setAttribute("aria-label", "Switch Theme");
      [
        ["default_dark", "Theme: Dark"],
        ["daylight_accessible", "Light Theme"],
        ["christmas_special", "Christmas Special"],
        ["synthwave_outrun", "Synthwave Outrun"],
        ["amber_terminal", "Amber Terminal"],
        ["vector_green", "Vector Green"],
        ["gameboy_dmg", "Game Boy DMG"],
        ["solarized_cyber_dark", "Solarized Dark"],
        ["solarized_cyber_light", "Solarized Light"],
        ["open_studio", "Theme Studio..."]
      ].forEach((entry) => {
        const opt = document.createElement("option");
        opt.value = entry[0];
        opt.textContent = entry[1];
        sel.appendChild(opt);
      });

      const xmasBtn = document.createElement("button");
      xmasBtn.type = "button";
      xmasBtn.className = "av-top-theme-xmas-btn";
      xmasBtn.textContent = "Christmas";
      xmasBtn.title = "Turn on Christmas Special Theme & Carols";

      function syncPillVisibility() {
        const isXmas = document.documentElement.getAttribute("data-seasonal") === "christmas";
        const hasModal =
          document.documentElement.classList.contains("av-xmas-modal-open") ||
          document.body.classList.contains("modal-open") ||
          document.body.classList.contains("theme-studio-open");
        pill.style.display = isXmas || hasModal ? "none" : "inline-flex";
        document.documentElement.classList.toggle("av-top-bar-active", !isXmas && !hasModal);

        const dt = document.documentElement.getAttribute("data-theme") || "dark";
        if (dt === "light") sel.value = "daylight_accessible";
        else if (dt === "synthwave-outrun") sel.value = "synthwave_outrun";
        else if (dt === "amber-terminal") sel.value = "amber_terminal";
        else if (dt === "vector-green") sel.value = "vector_green";
        else if (dt === "gameboy-dmg") sel.value = "gameboy_dmg";
        else if (dt === "solarized-light") sel.value = "solarized_cyber_light";
        else if (dt === "solarized-dark") sel.value = "solarized_cyber_dark";
        else sel.value = "default_dark";
      }

      sel.addEventListener("change", () => {
        const val = sel.value;
        if (val === "open_studio") {
          syncPillVisibility();
          if (window.ArcadeThemeStudio && typeof window.ArcadeThemeStudio.openModal === "function") {
            window.ArcadeThemeStudio.openModal();
          }
          return;
        }
        if (val === "christmas_special") {
          xmasBtn.click();
          return;
        }
        if (window.ArcadeThemeStudio && typeof window.ArcadeThemeStudio.applyThemeById === "function") {
          window.ArcadeThemeStudio.applyThemeById(val);
        } else {
          applyThemeMode(val === "daylight_accessible" ? "light" : "dark", true);
        }
        syncPillVisibility();
      });

      xmasBtn.addEventListener("click", () => {
        if (window.ArcadeChristmas && typeof window.ArcadeChristmas.activate === "function") {
          window.ArcadeChristmas.activate(true);
          window.ArcadeChristmas.playBellChime(true);
          syncPillVisibility();
          return;
        }
        document.documentElement.setAttribute("data-seasonal", "christmas");
        document.documentElement.classList.add("theme-christmas-special");
        loadChristmasSpecialAssets();
        const tryActivate = setInterval(() => {
          if (window.ArcadeChristmas && typeof window.ArcadeChristmas.activate === "function") {
            clearInterval(tryActivate);
            window.ArcadeChristmas.activate(true);
            syncPillVisibility();
          }
        }, 80);
        setTimeout(() => clearInterval(tryActivate), 4000);
        syncPillVisibility();
      });

      pill.append(sel, xmasBtn);
      document.body.appendChild(pill);
      window.addEventListener("arcadeverse:christmas-changed", syncPillVisibility);
      window.addEventListener("arcadeverse:theme-mode-changed", syncPillVisibility);
      window.addEventListener("arcadeverse:theme-customized", syncPillVisibility);
      syncPillVisibility();
    })();

    // Ensure active navbar pill matches the current active page
    const normalizePageToken = (p) => {
      const cleaned = String(p || "").toLowerCase().split("#")[0].split("?")[0].replace(/^\.\//, "").replace(/^\/+/, "");
      const seg = cleaned.split("/").pop() || "index.html";
      return seg.includes(".") ? seg : seg + ".html";
    };
    const pageName = normalizePageToken(window.location.pathname || "index.html");

    document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((link) => {
      const href = (link.getAttribute("href") || "").toLowerCase();
      if (!href || href.startsWith("http") || href.startsWith("#")) return;
      const targetPage = normalizePageToken(href);

      const knownPages = new Set([
        "index.html", "leaderboard.html", "docs.html", "faqs.html",
        "contributing.html", "code-of-conduct.html", "terms.html", "privacy.html"
      ]);
      const isActive = knownPages.has(pageName) && pageName === targetPage;

      if (isActive) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });

    // Footer action buttons: Synth Studio & Storage cross-page bridge
    const footerSynthBtn = document.getElementById("footer-synth-studio-btn");
    if (footerSynthBtn) {
      footerSynthBtn.addEventListener("click", (e) => {
        if (window.ArcadeOtomataGridSynth && typeof window.ArcadeOtomataGridSynth.openModal === "function") {
          e.preventDefault();
          e.stopPropagation();
          window.ArcadeOtomataGridSynth.openModal();
          return;
        }
        const otmTrigger = document.getElementById("otm-trigger-btn");
        if (otmTrigger) {
          e.preventDefault();
          e.stopPropagation();
          otmTrigger.click();
          return;
        }
        // Fallback from subpages: redirect cleanly to index.html?open=synth-studio
        if (pageName !== "index.html") {
          e.preventDefault();
          window.location.assign("index.html?open=synth-studio");
        }
      });
    }

    const footerStorageBtn = document.getElementById("footer-storage-manager-btn");
    if (footerStorageBtn) {
      footerStorageBtn.addEventListener("click", (e) => {
        setTimeout(() => {
          const modal = document.getElementById("storage-manager-modal");
          if (!modal && pageName !== "index.html") {
            window.location.assign("index.html?open=storage-manager");
          }
        }, 40);
      });
    }

    if (pageName === "index.html") {
      try {
        const params = new URLSearchParams(window.location.search || "");
        const openParam = params.get("open");
        const pollOpen = (fn, attempts = 12) => {
          if (fn() || attempts <= 0) return;
          setTimeout(() => pollOpen(fn, attempts - 1), 120);
        };
        if (openParam === "synth-studio") {
          const tryOpenSynth = () => {
            if (window.ArcadeOtomataGridSynth && typeof window.ArcadeOtomataGridSynth.openModal === "function") {
              window.ArcadeOtomataGridSynth.openModal();
              return true;
            }
            const t = document.getElementById("otm-trigger-btn");
            if (t) { t.click(); return true; }
            return false;
          };
          pollOpen(tryOpenSynth);
          if (window.history && window.history.replaceState) {
            params.delete("open");
            const qs = params.toString();
            window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
          }
        } else if (openParam === "storage-manager") {
          const tryOpenStorage = () => {
            const btn = document.getElementById("footer-storage-manager-btn");
            const modal = document.getElementById("storage-manager-modal");
            if (btn && modal) {
              btn.click();
              return !modal.classList.contains("hidden");
            }
            return false;
          };
          pollOpen(tryOpenStorage);
          if (window.history && window.history.replaceState) {
            params.delete("open");
            const qs = params.toString();
            window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
          }
        }
      } catch (_) {}
    }

    // The homepage uses native fragment navigation with a live fixed-header offset.
    const root = document.documentElement;
    if (root.classList.contains("arcade-home")) {
      if (navbar) {
        const updateAnchorOffset = () => {
          root.style.setProperty("--arcade-nav-offset", `${navbar.offsetHeight + 16}px`);
        };
        updateAnchorOffset();
        if (typeof ResizeObserver === "function") {
          new ResizeObserver(updateAnchorOffset).observe(navbar, { box: "border-box" });
        } else {
          window.addEventListener("resize", updateAnchorOffset, { passive: true });
        }
      }
      return;
    }

    // Smooth in-page anchor scrolling on secondary pages.
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const hash = anchor.getAttribute('href');
        if (!hash || hash === '#' || hash === '#!') return;
        const targetEl = document.querySelector(hash);
        if (targetEl) {
          e.preventDefault();
          const navEl = document.getElementById('navbar');
          const navH = navEl ? navEl.offsetHeight : 70;
          const pos = targetEl.getBoundingClientRect().top + window.pageYOffset - navH - 18;
          window.scrollTo({
            top: Math.max(0, pos),
            behavior: 'smooth'
          });
          if (history.pushState) {
            history.pushState(null, null, hash);
          }
        }
      });
    });
  });

  // Page Transition Circular Loader Engine
  function bindPageTransitionLoader() {
    const loader = document.getElementById('page-transition-loader');
    if (!loader) return;

    // Smooth hide on page load & back-forward navigation cache restore
    const hideLoader = () => loader.classList.remove('active');
    hideLoader();
    window.addEventListener('pageshow', hideLoader);
    window.addEventListener('pagehide', hideLoader);

    // Global helper to trigger page transition programmatically
    window.triggerPageTransition = function (url) {
      if (!url) return;
      loader.classList.add('active');
      setTimeout(hideLoader, 1500);
      setTimeout(() => {
        window.location.assign(url);
      }, 140);
    };

    const normalizeTarget = (raw) => {
      const seg = String(raw || '').split('#')[0].split('?')[0].replace(/^\.\//, '').replace(/^\/+/, '').split('/').pop() || 'index.html';
      return seg.includes('.') ? seg : seg + '.html';
    };

    // Intercept clicks on links specifically moving from ONE PAGE TO ANOTHER
    document.querySelectorAll('a[href]').forEach((link) => {
      const href = link.getAttribute('href');
      if (!href) return;
      if (link.target === '_blank' || link.id === 'footer-synth-studio-btn') return;

      // Never show loader for in-page anchors / subsections
      if (href.startsWith('#') || /^(?:https?:|mailto:|tel:|javascript:)/i.test(href)) return;

      const currentFile = normalizeTarget(window.location.pathname || 'index.html');
      const targetFile = normalizeTarget(href);

      const platformPages = [
        'index.html', 'leaderboard.html', 'docs.html', 'faqs.html',
        'contributing.html', 'code-of-conduct.html', 'terms.html', 'privacy.html', '404.html'
      ];

      // Only trigger loader when genuinely navigating to a DIFFERENT platform page
      if (platformPages.includes(targetFile) && targetFile !== currentFile) {
        link.addEventListener('click', (e) => {
          if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          window.triggerPageTransition(href);
        });
      }
    });
  }

  // Compact Navbar Overflow & Studios/Tools Organizer
  function initNavActionsOrganizer() {
    const navContainer = document.querySelector('#navbar .nav-container') || document.querySelector('.nav-container');
    const navActions = document.querySelector('#navbar .nav-actions') || document.querySelector('.nav-actions');
    if (!navContainer || !navActions) return;

    const CORE_ALWAYS_VISIBLE = new Set([
      'sound-toggle-btn',
      'theme-toggle-btn',
      'mobile-menu-btn',
      'hamburger-btn',
      'av-labs-menu-wrap',
      'av-labs-menu-btn'
    ]);

    const CORE_DESKTOP_IDS = [
      'a11y-trigger-btn',
      'backup-restore-trigger-btn',
      'shortcuts-trigger-btn',
      'hardware-bridge-trigger-btn'
    ];
    const CORE_DESKTOP_SET = new Set(CORE_DESKTOP_IDS);

    let wrap = document.getElementById('av-labs-menu-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'av-labs-menu-wrap';
      wrap.className = 'av-labs-menu-wrap';

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.id = 'av-labs-menu-btn';
      menuBtn.className = 'av-labs-menu-btn';
      menuBtn.setAttribute('aria-haspopup', 'true');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.setAttribute('aria-controls', 'av-labs-popover');
      menuBtn.setAttribute('aria-label', 'Open Studios, Labs and Tools menu');
      menuBtn.title = 'Studios & Tools';
      menuBtn.innerHTML = [
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
        '<rect x="3" y="3" width="7" height="7" rx="1"></rect>',
        '<rect x="14" y="3" width="7" height="7" rx="1"></rect>',
        '<rect x="14" y="14" width="7" height="7" rx="1"></rect>',
        '<rect x="3" y="14" width="7" height="7" rx="1"></rect>',
        '</svg>',
        '<span class="av-labs-label">Tools</span>',
        '<span class="av-labs-badge" id="av-labs-badge">0</span>'
      ].join('');

      const popover = document.createElement('div');
      popover.id = 'av-labs-popover';
      popover.className = 'av-labs-popover';
      popover.setAttribute('role', 'dialog');
      popover.setAttribute('aria-label', 'Studios, Labs and Tools');
      popover.hidden = true;
      popover.innerHTML = [
        '<div class="av-labs-popover-header">',
        '  <span class="av-labs-popover-title">Studios &amp; Tools</span>',
        '  <button type="button" id="av-labs-close-btn" class="av-labs-close-btn" aria-label="Close Studios &amp; Tools">&times;</button>',
        '</div>',
        '<div class="av-labs-grid" id="av-labs-grid"></div>'
      ].join('');

      wrap.appendChild(menuBtn);
      wrap.appendChild(popover);

      const themeBtn = document.getElementById('theme-toggle-btn');
      if (themeBtn && themeBtn.parentElement === navActions) {
        navActions.insertBefore(wrap, themeBtn);
      } else {
        navActions.appendChild(wrap);
      }

      const setOpen = (open) => {
        popover.hidden = !open;
        menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          const mobileDrawer = document.getElementById('mobile-nav-drawer');
          const mobBtn = document.getElementById('mobile-menu-btn') || document.getElementById('hamburger-btn');
          if (mobileDrawer && mobileDrawer.classList.contains('open')) {
            mobileDrawer.classList.remove('open');
            mobileDrawer.setAttribute('aria-hidden', 'true');
            if (mobBtn) {
              mobBtn.classList.remove('active');
              mobBtn.setAttribute('aria-expanded', 'false');
            }
          }
        }
      };

      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setOpen(popover.hidden);
      });

      const closeBtn = document.getElementById('av-labs-close-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          setOpen(false);
          menuBtn.focus();
        });
      }

      document.addEventListener('click', (e) => {
        if (!popover.hidden && !wrap.contains(e.target)) {
          setOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !popover.hidden) {
          setOpen(false);
          menuBtn.focus();
        }
      });
    }

    const grid = document.getElementById('av-labs-grid');
    const badge = document.getElementById('av-labs-badge');
    if (!grid) return;

    let isRelocating = false;
    let rafPending = false;

    const getShortLabel = (el) => {
      const raw = (el.getAttribute('data-av-label') || el.getAttribute('title') || el.getAttribute('aria-label') || el.id || 'Tool')
        .replace(/\(.*?\)/g, '')
        .replace(/^Open\s+/i, '')
        .replace(/^View\s+/i, '')
        .replace(/^Toggle\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      return raw.length > 24 ? raw.slice(0, 22) + '...' : raw;
    };

    const moveToGrid = (el) => {
      if (!el || el.parentElement === grid) return;
      if (!el.getAttribute('data-av-label') && (el.textContent || '').trim() === '') {
        el.setAttribute('data-av-label', getShortLabel(el));
      }
      grid.appendChild(el);
    };

    const restoreToActions = (el) => {
      if (!el || el.parentElement === navActions) return;
      if (wrap.parentElement === navActions) {
        navActions.insertBefore(el, wrap);
      } else {
        navActions.appendChild(el);
      }
    };

    const relocate = () => {
      if (isRelocating) return;
      isRelocating = true;
      try {
        const vw = window.innerWidth || 1280;
        const directChildren = Array.from(navActions.children);

        // 1. Move dynamically injected studios/labs and secondary utilities into Tools popover
        for (const child of directChildren) {
          if (child === wrap) continue;
          const cid = child.id || '';
          const isGithubLink = child.tagName === 'A' && child.classList.contains('btn');
          if (CORE_ALWAYS_VISIBLE.has(cid) || CORE_DESKTOP_SET.has(cid) || isGithubLink) continue;
          moveToGrid(child);
        }

        // 2. Restore core desktop utilities when viewport has room, or move to popover on compact viewports
        for (const id of CORE_DESKTOP_IDS) {
          const el = document.getElementById(id);
          if (!el) continue;
          if (vw <= 960) {
            moveToGrid(el);
          } else {
            restoreToActions(el);
          }
        }

        // 3. Measure real horizontal fit and move overflowing desktop utilities if navbar still exceeds container
        const demoteOrder = ['hardware-bridge-trigger-btn', 'shortcuts-trigger-btn', 'backup-restore-trigger-btn', 'a11y-trigger-btn', 'sound-toggle-btn'];
        const maxAllowedRight = Math.min(vw - 8, navContainer.getBoundingClientRect().right - 12);
        for (const id of demoteOrder) {
          const actionsChildren = Array.from(navActions.children);
          const childOverflows = actionsChildren.some((c) => {
            if (c.hidden || c.offsetParent === null) return false;
            return c.getBoundingClientRect().right > maxAllowedRight;
          });
          const navOverflow =
            navContainer.scrollWidth > navContainer.clientWidth + 1 ||
            navActions.scrollWidth > navActions.clientWidth + 1 ||
            navActions.getBoundingClientRect().right > maxAllowedRight ||
            childOverflows;
          if (!navOverflow) break;
          const el = document.getElementById(id);
          if (el && el.parentElement === navActions) {
            moveToGrid(el);
          }
        }

        const count = grid.children.length;
        if (badge) badge.textContent = String(count);
        wrap.hidden = count === 0;
      } finally {
        isRelocating = false;
      }
    };

    const scheduleRelocate = () => {
      if (isRelocating || rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        relocate();
      });
    };

    const observer = new MutationObserver(() => {
      if (!isRelocating) scheduleRelocate();
    });
    observer.observe(navActions, { childList: true });

    window.addEventListener('resize', scheduleRelocate, { passive: true });
    window.addEventListener('load', scheduleRelocate);
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(scheduleRelocate);
    }
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(scheduleRelocate).observe(navContainer);
    }
    relocate();
  }

  document.addEventListener('DOMContentLoaded', bindPageTransitionLoader);
  document.addEventListener('DOMContentLoaded', initNavActionsOrganizer);

  // Non-intrusive Service Worker Registration for PWA & Offline Shell Support
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      const isLocalhost = Boolean(
        window.location.hostname === 'localhost' ||
        window.location.hostname === '[::1]' ||
        window.location.hostname.match(/^127(?:\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)){3}$/)
      );
      if (window.location.protocol === 'https:' || isLocalhost || window.location.protocol === 'http:') {
        navigator.serviceWorker
          .register('./sw.js', { scope: './' })
          .catch(() => {
            // Graceful fallback: non-intrusive if restricted or offline
          });
      }
    });
  }

})();


/* Docs Inner-Pane Back-to-Top Scroll Visibility (#4431) */
(function () {
  "use strict";
  const btn = document.getElementById("back-to-top-btn");
  const pane = document.querySelector(".docs-content");
  if (!btn || !pane) return;
  function syncVisibility() {
    if (typeof btn.__avSyncScrollArrow === "function") {
      btn.__avSyncScrollArrow();
    }
  }
  if (typeof pane.scrollTop === "number") syncVisibility();
})();

/* Issue #4534: Polish Navbar Active Page Indicator & Focus Ring */
(function initUxGuard_4534() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avUxGuard_4534 = {
      issue: 4534,
      ready: true,
      supportsReducedMotion: function () {
        return typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : false;
      },
    };
  }
})();

/* Issue #4979: Idempotent Init State Machine, Listener/Timer Registry & Teardown */
(function initNavbarLifecycle_4979(root) {
  "use strict";

  function createNavbarLifecycle() {
    var state = "IDLE";
    var controller = null;
    var listeners = [];
    var timers = [];
    var observers = [];

    function trackListener(target, type, handler, options) {
      if (!target || typeof target.addEventListener !== "function") return;
      var opts = options && typeof options === "object" ? Object.assign({}, options) : {};
      if (controller && controller.signal) {
        opts.signal = controller.signal;
      }
      target.addEventListener(type, handler, opts);
      listeners.push({ target: target, type: type, handler: handler, options: opts });
    }

    function trackTimer(id, kind) {
      timers.push({ id: id, kind: kind || "timeout" });
      return id;
    }

    function trackObserver(obs) {
      if (obs && typeof obs.disconnect === "function") {
        observers.push(obs);
      }
      return obs;
    }

    function init(setupFn) {
      if (state === "INITIALIZED") {
        return { state: state, alreadyInitialized: true };
      }
      controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      state = "INITIALIZED";
      if (typeof setupFn === "function") {
        setupFn({
          trackListener: trackListener,
          trackTimer: trackTimer,
          trackObserver: trackObserver,
          signal: controller ? controller.signal : undefined
        });
      }
      return { state: state, alreadyInitialized: false };
    }

    function destroy() {
      if (state !== "INITIALIZED") {
        return { state: state, cleaned: 0 };
      }
      var cleaned = listeners.length + timers.length + observers.length;
      if (controller) {
        controller.abort();
        controller = null;
      }
      for (var i = 0; i < listeners.length; i++) {
        var l = listeners[i];
        if (l.target && typeof l.target.removeEventListener === "function") {
          try {
            l.target.removeEventListener(l.type, l.handler, l.options);
          } catch (_) {}
        }
      }
      listeners = [];

      for (var j = 0; j < timers.length; j++) {
        var t = timers[j];
        if (t.kind === "interval") clearInterval(t.id);
        else if (t.kind === "raf" && typeof cancelAnimationFrame === "function") cancelAnimationFrame(t.id);
        else clearTimeout(t.id);
      }
      timers = [];

      for (var k = 0; k < observers.length; k++) {
        try {
          observers[k].disconnect();
        } catch (_) {}
      }
      observers = [];

      state = "DESTROYED";
      return { state: state, cleaned: cleaned };
    }

    function getCounts() {
      return {
        state: state,
        listeners: listeners.length,
        timers: timers.length,
        observers: observers.length
      };
    }

    return {
      init: init,
      destroy: destroy,
      trackListener: trackListener,
      trackTimer: trackTimer,
      trackObserver: trackObserver,
      getCounts: getCounts
    };
  }

  var api = { createNavbarLifecycle: createNavbarLifecycle };
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ArcadeNavbarLifecycle = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
