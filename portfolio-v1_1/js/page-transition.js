/* Replace page content without restarting the navbar or background. */
(() => {
  "use strict";

  const page = document.documentElement;
  const folder = new URL("./", window.location.href);
  const files = ["index.html", "projects.html", "cv.html", "about-me.html",
    "portfolio-website.html", "exam-training.html", "exam-test.html"];
  const savedPages = new Map();
  const canLoadPages = ["http:", "https:"].includes(window.location.protocol);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reloadScrollKey = "portfolio-reload-scroll";
  let shownUrl = new URL(window.location.href);
  let pageRequest;
  let pageNumber = 0;
  let changingPage = false;
  let animations = [];
  let scrollTimer = 0;

  // A folder address and index.html both mean Home.
  function pagePath(url) {
    return url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
  }

  function pageKey(url) {
    return pagePath(url) + url.search;
  }

  function navigationHeading(url) {
    const file = pagePath(url).split("/").pop();
    return ["index.html", "cv.html", "about-me.html"].includes(file) ? file : "projects.html";
  }

  // Leave downloads, other websites, and files outside this portfolio alone.
  function isPortfolioPage(url) {
    return url.origin === folder.origin
      && files.some(file => pagePath(url) === folder.pathname + file);
  }

  function contentParts() {
    return [document.querySelector("main"), document.querySelector("footer")];
  }

  function stopFade() {
    for (const animation of animations) animation.cancel();
    animations = [];
    for (const part of contentParts()) part.inert = false;
  }

  // Stop an unfinished page change when the visitor returns to the visible page.
  function cancelPageChange() {
    ++pageNumber;
    if (pageRequest) pageRequest.abort();
    changingPage = false;
    stopFade();
    document.querySelector("main").removeAttribute("aria-busy");
  }

  // Only fade visible page containers. Keep the scenery and navbar in place.
  // This avoids scanning and animating every word, badge and border on long pages.
  async function fadeContentIn() {
    if (reducedMotion.matches || !Element.prototype.animate) return;
    const targets = contentParts().filter(part => {
      const bounds = part.getBoundingClientRect();
      return bounds.bottom > 0 && bounds.top < window.innerHeight;
    });
    const currentAnimations = targets.map(part => part.animate(
      [{ opacity: 0.7 }, { opacity: 1 }],
      { duration: 240, easing: "ease-out", fill: "both" }
    ));
    animations.push(...currentAnimations);
    await Promise.all(currentAnimations.map(animation => animation.finished.catch(() => {})));
  }

  // Keep a scroll position with each address for the Back and Forward buttons.
  function rememberScroll() {
    if (changingPage || shownUrl.href !== window.location.href) return;
    try {
      window.history.replaceState({ ...window.history.state,
        portfolioScroll: { x: window.scrollX, y: window.scrollY }
      }, "", window.location.href);
    } catch {
      // Some browsers limit how often history can be updated.
    }
  }

  function scheduleScrollSave() {
    if (scrollTimer) return;
    scrollTimer = window.setTimeout(() => {
      scrollTimer = 0;
      rememberScroll();
    }, 200);
  }

  function rememberReloadScroll() {
    if (shownUrl.href !== window.location.href) return;
    rememberScroll();
    // A reload can copy the history entry before the pagehide handler runs.
    try {
      const tree = page.dataset.theme === "light" && document.querySelector(".watercolor-cherry-tree");
      window.sessionStorage.setItem(reloadScrollKey, JSON.stringify({
        url: shownUrl.href, x: window.scrollX, y: window.scrollY,
        viewport: window.innerWidth,
        treeTransform: tree ? getComputedStyle(tree).transform : null,
      }));
    } catch {
      // Fall back to the last position saved in history.
    }
  }

  function reloadScrollPosition() {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(reloadScrollKey));
      if (saved?.url === shownUrl.href && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        return saved;
      }
    } catch {
      // Storage may be unavailable.
    }
    return window.history.state?.portfolioScroll;
  }

  function hashTarget(url) {
    try {
      return url.hash ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
    } catch {
      return null;
    }
  }

  function moveToContent(url, position) {
    if (position) {
      window.scrollTo(position.x, position.y);
      return;
    }
    const target = hashTarget(url);
    if (target) {
      target.scrollIntoView({ block: "start", behavior: "instant" });
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    } else window.scrollTo(0, 0);
  }

  // Change the navbar links in place, without replacing the actual bar.
  function updateNavbar(nextPage, url) {
    page.classList.toggle("same-nav-page", navigationHeading(shownUrl) === navigationHeading(url));
    const currentLinks = document.querySelectorAll(".top-navbar a");
    const nextLinks = nextPage.querySelectorAll(".top-navbar a");
    currentLinks.forEach((link, index) => {
      for (const name of ["href", "aria-current"]) {
        const value = nextLinks[index].getAttribute(name);
        if (value === null) link.removeAttribute(name);
        else link.setAttribute(name, value);
      }
    });
    try {
      window.sessionStorage.setItem("last-nav-page", navigationHeading(url));
    } catch {
      // Navigation also works if the browser does not allow session storage.
    }
  }

  // Load the HTML and check it has the page content, footer, and navbar.
  async function readPage(url, signal) {
    const key = pageKey(url);
    if (!savedPages.has(key)) {
      const response = await fetch(url.href, { signal, cache: "no-cache" });
      if (!response.ok) throw new Error("The page could not be loaded.");
      savedPages.set(key, await response.text());
    }
    const nextPage = new DOMParser().parseFromString(savedPages.get(key), "text/html");
    if (!nextPage.querySelector("main") || !nextPage.querySelector("footer")
      || nextPage.querySelectorAll(".top-navbar a").length !== document.querySelectorAll(".top-navbar a").length) {
      throw new Error("The page does not have the expected portfolio layout.");
    }
    return nextPage;
  }

  // Start loading the main pictures before showing the new page.
  async function prepareImages(nextPage, url, signal) {
    if (signal?.aborted) return;
    const pictures = [...nextPage.querySelectorAll('main img:not([loading="lazy"])')].map(img => {
      const picture = new Image();
      picture.srcset = img.getAttribute("srcset") || "";
      picture.sizes = img.getAttribute("sizes") || "";
      picture.src = new URL(img.getAttribute("src"), url).href;
      return picture.decode ? picture.decode().catch(() => {}) : Promise.resolve();
    });
    let timer;
    await Promise.race([Promise.all(pictures), new Promise(resolve => {
      timer = window.setTimeout(resolve, 800);
    })]);
    window.clearTimeout(timer);
  }

  async function openPage(url, addToHistory = true, position) {
    const number = ++pageNumber;
    if (pageRequest) pageRequest.abort();
    stopFade();
    pageRequest = new AbortController();
    const request = pageRequest;
    changingPage = true;
    document.querySelector("main").setAttribute("aria-busy", "true");
    const timeout = window.setTimeout(() => request.abort(), 10000);

    try {
      // Keep the current page visible and interactive while its replacement loads.
      const nextPage = await readPage(url, request.signal);
      await prepareImages(nextPage, url, request.signal);
      if (number !== pageNumber) return;
      if (request.signal.aborted) throw new Error("The page request timed out.");

      if (addToHistory) window.history.pushState({ portfolioScroll: null }, "", url.href);
      updateNavbar(nextPage, url);
      for (const name of ["main", "footer"]) {
        document.querySelector(name).replaceWith(document.importNode(nextPage.querySelector(name), true));
      }
      document.title = nextPage.title;
      document.documentElement.lang = nextPage.documentElement.lang;
      document.querySelector('meta[name="description"]').content = nextPage.querySelector('meta[name="description"]').content;
      shownUrl = new URL(url.href);
      stopFade();
      for (const part of contentParts()) part.inert = true;
      moveToContent(url, position);
      document.dispatchEvent(new Event("portfolio-page-change"));
      await fadeContentIn();
      if (number !== pageNumber) return;
      stopFade();
      const main = document.querySelector("main");
      main.setAttribute("tabindex", "-1");
      const focusTarget = hashTarget(url) || main;
      if (!focusTarget.hasAttribute("tabindex")) focusTarget.setAttribute("tabindex", "-1");
      focusTarget.focus({ preventScroll: true });
    } catch {
      // A failed request falls back to opening the HTML page normally.
      if (number === pageNumber) window.location.assign(url.href);
    } finally {
      window.clearTimeout(timeout);
      if (number === pageNumber) {
        changingPage = false;
        stopFade();
        document.querySelector("main").removeAttribute("aria-busy");
        rememberScroll();
      }
    }
  }

  function loadExamTraining() {
    const training = document.querySelector("[data-exam-page]");
    if (!training) return;
    const course = shownUrl.searchParams.get("course");
    import("./exam-training.mjs").then(({ initializeExamTraining }) => {
      if (training.isConnected) initializeExamTraining(training, course);
    }).catch(() => {
      training.querySelector(".exam-status").textContent = "Practice test couldn’t load. Refresh to try again.";
    });
  }

  // The HTML and layout are ready here, even if later deferred scripts are loading.
  if (canLoadPages) {
    window.history.scrollRestoration = "manual";
    if (page.hasAttribute("data-scenery-reload")) {
      const savedPosition = reloadScrollPosition();
      if (savedPosition) moveToContent(shownUrl, savedPosition);
    }
  }

  document.addEventListener("portfolio-page-change", loadExamTraining);
  document.addEventListener("DOMContentLoaded", () => {
    const heading = navigationHeading(shownUrl);
    try {
      page.classList.toggle("same-nav-page", window.sessionStorage.getItem("last-nav-page") === heading);
      window.sessionStorage.setItem("last-nav-page", heading);
    } catch {
      // The site still works without remembering the previous heading.
    }
    savedPages.set(pageKey(shownUrl), document.documentElement.outerHTML);
    loadExamTraining();
    if (canLoadPages) rememberScroll();

    document.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
        || event.shiftKey || event.altKey) return;
      const link = event.target.closest("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href);
      if (!isPortfolioPage(url)) return;

      if (pageKey(url) === pageKey(shownUrl)) {
        if (changingPage) cancelPageChange();
        if (!url.hash) {
          event.preventDefault();
          return;
        }
        if (!canLoadPages) return;
        event.preventDefault();
        rememberScroll();
        if (url.href !== window.location.href) window.history.pushState({ portfolioScroll: null }, "", url.href);
        shownUrl = url;
        moveToContent(url);
        rememberScroll();
        return;
      }
      if (!canLoadPages) return;
      event.preventDefault();
      rememberScroll();
      openPage(url);
    });

    if (!canLoadPages) return;
    window.addEventListener("scroll", scheduleScrollSave, { passive: true });
    window.addEventListener("pagehide", rememberReloadScroll);
    window.addEventListener("popstate", event => {
      const url = new URL(window.location.href);
      if (pageKey(url) === pageKey(shownUrl)) {
        cancelPageChange();
        shownUrl = url;
        moveToContent(url, event.state?.portfolioScroll);
        rememberScroll();
      } else {
        openPage(url, false, event.state?.portfolioScroll);
      }
    });
    window.addEventListener("pageshow", () => {
      window.history.scrollRestoration = "manual";
      rememberScroll();
    });
  });
})();
