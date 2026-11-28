/* Theme switch */
(() => {
  "use strict";

  const page = document.documentElement;
  const storageKey = "portfolio-theme";
  const motionKey = "portfolio-scenery-motion-start";
  const systemTheme = window.matchMedia("(prefers-color-scheme: light)");
  let savedTheme = null;
  let transitionTimer = 0;
  let activeTransition = null;
  let requestedTheme = null;
  let requestNumber = 0;
  const imageFolder = new URL("../images/", document.currentScript.src);
  const sceneryLoads = new Map();
  const sceneryImages = new Map();
  // At these sizes the smaller cloud, sun and tree exports already cover DPR 2.
  const compactPaintings = window.matchMedia("(max-width: 600px) and (max-resolution: 2dppx)");
  const phonePaintings = window.matchMedia("(max-width: 600px)");
  let moonLoad = null;
  const sceneryScriptsReady = document.readyState === "complete" ? Promise.resolve()
    : new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
  const paintings = [
    // The river renderer loads its own sources at its chosen canvas density.
    "watercolor-sun", "watercolor-mountains-defined-ridge", "watercolor-cherry-tree-solid",
    "watercolor-ink-splatter", "watercolor-ink-splatter-02", "watercolor-ink-stroke", "watercolor-cloud",
    "watercolor-cloud-02", "watercolor-cloud-03", "watercolor-cloud-04",
    "watercolor-cloud-05", "watercolor-cloud-06", "watercolor-cloud-07",
    "watercolor-sun-mist", "watercolor-sun-mist-lower", "watercolor-ink-wash",
  ];

  function prepareDarkScenery() {
    if (!moonLoad) {
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "high";
      moonLoad = new Promise(resolve => {
        const source = new URL("moon-surface.jpg", imageFolder).href;
        if (image.decode) {
          image.src = source;
          image.decode().then(resolve, resolve);
        } else {
          image.onload = image.onerror = resolve;
          image.src = source;
        }
      });
    }
    return moonLoad;
  }

  function loadLightPaintings(priority = "low") {
    const density = window.devicePixelRatio > 1 ? "@2x" : "";
    const files = paintings.map(name => {
      const smallEnough = compactPaintings.matches && (name.startsWith("watercolor-cloud")
        || name === "watercolor-sun" || name === "watercolor-cherry-tree-solid");
      const phoneEffect = phonePaintings.matches && (name.startsWith("watercolor-sun-mist")
        || name === "watercolor-ink-wash");
      return `optimized/${name}${phoneEffect ? "-phone" : ""}${smallEnough ? "" : density}.webp`;
    });
    files.push("distant-birds.svg");
    const loading = files.map(file => {
      // Reuse individual files across viewport/density changes and intent warming.
      if (sceneryLoads.has(file)) {
        if (priority === "high") sceneryImages.get(file).fetchPriority = priority;
        return sceneryLoads.get(file);
      }
      const ready = (() => {
        const image = new Image();
        sceneryImages.set(file, image);
        image.decoding = "async";
        image.fetchPriority = priority;
        image.src = new URL(file, imageFolder).href;
        if (image.decode) return image.decode();
        return image.complete ? Promise.resolve() : new Promise(resolve => {
          image.onload = image.onerror = resolve;
        });
      })();
      sceneryLoads.set(file, ready);
      return ready;
    });
    // One missing decorative image must not prevent switching themes.
    return Promise.allSettled(loading);
  }

  function prepareLightScenery(priority = "high") {
    // Fetch the canvas sources alongside the sky, without preparing either on
    // an ordinary dark visit. Deferred scripts must exist before painting.
    const riverReady = sceneryScriptsReady.then(async () => {
      if (requestedTheme !== "light") return;
      try {
        await document.querySelector("canvas.watercolor-river")?.prepareScenery?.();
      } catch {
        // Missing decorative artwork must not prevent switching themes.
      }
    });
    return Promise.all([loadLightPaintings(priority), riverReady]).then(() => {
      if (requestedTheme !== "light") return;
      page.dataset.sceneryReady = "true";
      updateButton();
    });
  }

  function isTheme(value) {
    return value === "light" || value === "dark";
  }

  function preferredTheme() {
    return systemTheme.matches ? "light" : "dark";
  }

  function syncSceneryMotion() {
    const now = Date.now();
    let start = now;
    try {
      const saved = Number(window.sessionStorage.getItem(motionKey));
      if (saved > 0 && saved <= now) start = saved;
      else window.sessionStorage.setItem(motionKey, String(start));
    } catch {
      // Animate normally when storage is unavailable.
    }
    page.style.setProperty("--scenery-motion-delay", `${start - now}ms`);
  }

  function updateButton() {
    const button = document.querySelector(".theme-toggle");
    if (!button) return;

    const nextTheme = page.dataset.theme === "light" ? "dark" : "light";
    const waiting = requestedTheme === "light" && page.dataset.theme !== "light";
    const label = waiting ? "Loading light mode; click to cancel" : `Switch to ${nextTheme} mode`;

    button.setAttribute("aria-label", label);
    button.setAttribute("aria-busy", String(waiting));
    button.title = label;
  }

  async function applyTheme(theme) {
    const changed = page.dataset.theme !== theme;
    const number = ++requestNumber;
    requestedTheme = theme;
    window.clearTimeout(transitionTimer);
    if (activeTransition) activeTransition.skipTransition();
    activeTransition = null;
    page.classList.remove("theme-changing", "theme-snapshot");
    updateButton();

    const update = () => {
      if (number !== requestNumber) return;
      const actuallyChanged = page.dataset.theme !== theme;
      if (actuallyChanged && theme === "light") syncSceneryMotion();
      page.dataset.theme = theme;
      updateButton();
      if (actuallyChanged) document.dispatchEvent(new Event("portfolio-theme-change"));
    };

    if (!changed) {
      update();
      if (theme === "light") prepareLightScenery("high");
      else prepareDarkScenery();
      return;
    }

    // Keep the current theme visible until the next snapshot has all its artwork.
    if (theme === "light") await prepareLightScenery("high");
    else await prepareDarkScenery();
    if (number !== requestNumber) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      update();
      return;
    }

    page.classList.add("theme-changing");

    if (typeof document.startViewTransition === "function") {
      page.classList.add("theme-snapshot");
      const transition = document.startViewTransition(update);
      activeTransition = transition;
      // A quick second toggle can cancel the first snapshot.
      transition.ready.catch(() => {});
      const finish = () => {
        if (activeTransition !== transition) return;
        activeTransition = null;
        page.classList.remove("theme-changing", "theme-snapshot");
      };
      transition.finished.then(finish, finish);
    } else {
      update();
      transitionTimer = window.setTimeout(() => {
        page.classList.remove("theme-changing");
      }, 260);
    }
  }

  try {
    const stored = window.localStorage.getItem(storageKey);
    if (isTheme(stored)) savedTheme = stored;
  } catch {
    // Storage may be blocked by the browser.
  }

  // The page head already selected the first-paint colours.
  requestedTheme = savedTheme || preferredTheme();
  page.dataset.theme = requestedTheme;
  if (requestedTheme === "light") {
    syncSceneryMotion();
    prepareLightScenery();
  } else {
    prepareDarkScenery();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector(".theme-toggle");
    if (!button) return;

    // Only warm images when the user approaches the toggle. Leave the forest
    // unbuilt until light mode is requested, and avoid speculation on costly links.
    const warmLightPaintings = () => {
      const connection = navigator.connection;
      if (page.dataset.theme === "light" || connection?.saveData
        || /(^|-)2g$/.test(connection?.effectiveType || "")) return;
      loadLightPaintings();
    };
    button.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") warmLightPaintings();
    });
    button.addEventListener("focus", warmLightPaintings);

    button.addEventListener("click", () => {
      // A quick second click may arrive before the first crossfade updates the page.
      const nextTheme = (requestedTheme || page.dataset.theme) === "light" ? "dark" : "light";

      savedTheme = nextTheme;
      applyTheme(nextTheme);

      try {
        window.localStorage.setItem(storageKey, nextTheme);
      } catch {
        // Storage may be blocked by the browser.
      }
    });

    updateButton();
    button.hidden = false;
  });

  // Use the system setting unless a theme was chosen.
  systemTheme.addEventListener("change", () => {
    if (!savedTheme) applyTheme(preferredTheme());
  });

  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    try {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
    } catch {
      return;
    }

    savedTheme = isTheme(event.newValue) ? event.newValue : null;
    applyTheme(savedTheme || preferredTheme());
  });
})();
