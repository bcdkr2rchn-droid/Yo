"use strict";

// Flori Nails · interacción sutil: cabecera de cristal, progreso de lectura,
// apariciones al desplazarse y reflejo nacarado que sigue al cursor.
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const progress = document.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.prepend(progress);
  const header = document.querySelector(".site-header");
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    header?.classList.toggle("is-floating", window.scrollY > 40);
  };
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onScroll);
  }, { passive: true });
  onScroll();

  // Apariciones suaves de los bloques principales.
  if (!reduceMotion && "IntersectionObserver" in window) {
    const selector = [
      ".section-head", ".gallery-toolbar", ".shape-card", ".steps li",
      ".home-section__media", ".about-section__media", ".about-section__copy > *",
      ".faq-list details", ".design-controls", ".atelier__preview"
    ].join(",");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
    const groups = new Map();
    document.querySelectorAll(selector).forEach((element) => {
      const parent = element.parentElement;
      const order = groups.get(parent) || 0;
      groups.set(parent, order + 1);
      element.style.setProperty("--reveal-delay", `${Math.min(order, 6) * 70}ms`);
      element.classList.add("reveal");
      observer.observe(element);
    });
  }

  // Reflejo nacarado en los botones perla.
  if (finePointer) {
    document.addEventListener("pointermove", (event) => {
      const button = event.target.closest?.(".button--pearl");
      if (!button) return;
      const rect = button.getBoundingClientRect();
      button.style.setProperty("--pearl-x", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      button.style.setProperty("--pearl-y", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    }, { passive: true });
  }

  // La guía de formas marca la forma elegida y lleva al atelier.
  document.querySelectorAll("[data-shape-select]").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll("[data-shape-select]").forEach((item) => item.setAttribute("aria-pressed", String(item === card)));
      const status = document.getElementById("shape-guide-status");
      if (!status) return;
      requestAnimationFrame(() => {
        status.replaceChildren(
          document.createTextNode(`${card.querySelector("strong").textContent} elegida. `),
          Object.assign(document.createElement("a"), { href: "#disena", textContent: "Verla en mi set 3D ↑" })
        );
      });
    });
  });
})();
