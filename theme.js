(() => {
  const storageKey = "studyPlayTheme";
  const root = document.documentElement;
  const motionStorageKey = "studyPlayMotion";

  function applyTheme(theme) {
    const isDark = theme === "dark";
    root.dataset.theme = isDark ? "dark" : "light";
    document.querySelectorAll("#darkModeToggle").forEach(button => {
      button.setAttribute("aria-pressed", String(isDark));
      button.textContent = isDark ? "☀️ Activar modo claro" : "🌙 Activar modo oscuro";
    });
  }

  function syncToggle() {
    applyTheme(root.dataset.theme);
  }

  function addSkipLink() {
    const main = document.querySelector("main");
    if (!main) return;
    if (!main.id) main.id = "main-content";
    main.tabIndex = -1;

    const link = document.createElement("a");
    link.className = "skip-link";
    link.href = `#${main.id}`;
    link.textContent = "Saltar al contenido principal";
    link.addEventListener("click", () => main.focus());
    document.body.prepend(link);
  }

  function addMotionToggle() {
    const button = document.createElement("button");
    button.className = "motion-toggle";
    button.type = "button";
    const updateMotionToggle = paused => {
      root.dataset.motion = paused ? "paused" : "running";
      button.textContent = paused ? "▶ Reanudar animaciones" : "⏸ Pausar animaciones";
      button.setAttribute("aria-label", paused ? "Reanudar animaciones" : "Pausar animaciones");
    };
    updateMotionToggle(root.dataset.motion === "paused");
    button.addEventListener("click", () => {
      const paused = root.dataset.motion !== "paused";
      updateMotionToggle(paused);
      try {
        localStorage.setItem(motionStorageKey, paused ? "paused" : "running");
      } catch (error) {
        console.error("No se pudo guardar la preferencia de movimiento:", error);
      }
    });
    const skipLink = document.querySelector(".skip-link");
    if (skipLink) skipLink.insertAdjacentElement("afterend", button);
    else document.body.prepend(button);
  }

  let savedTheme = "light";
  let savedMotionPaused = false;
  try {
    savedTheme = localStorage.getItem(storageKey) === "dark" ? "dark" : "light";
    savedMotionPaused = localStorage.getItem(motionStorageKey) === "paused";
  } catch (error) {
    console.error("No se pudieron leer las preferencias visuales guardadas:", error);
  }
  root.dataset.motion = savedMotionPaused ? "paused" : "running";
  applyTheme(savedTheme);
  document.addEventListener("DOMContentLoaded", () => {
    syncToggle();
    addSkipLink();
    addMotionToggle();
  }, { once: true });

  document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("#darkModeToggle");
    if (!button) return;

    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch (error) {
      console.error("No se pudo guardar el tema visual:", error);
    }
  });

  window.addEventListener("storage", event => {
    if (event.key === storageKey) applyTheme(event.newValue === "dark" ? "dark" : "light");
  });

  document.addEventListener("error", event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.dataset.fallback) return;
    const fallback = document.createTextNode(image.dataset.fallback);
    image.replaceWith(fallback);
  }, true);
})();
