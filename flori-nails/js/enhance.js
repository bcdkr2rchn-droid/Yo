"use strict";

// Flori Nails · capa de interacción: menú fijo, progreso de lectura,
// apariciones al desplazarse, relieve 3D con brillo y nácar que sigue al cursor.
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const root = document.documentElement;
  root.classList.add("has-luxe");

  // Barra de progreso dorada + cabecera de cristal al desplazarse.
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
    header?.classList.toggle("is-floating", window.scrollY > 140);
  };
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  onScroll();

  // Apariciones suaves.
  const revealSelector = [
    ".intro-copy", ".intro-text", ".intro-mark",
    ".section-heading", ".design-intro", ".service-card",
    ".shape-guide-item", ".length-guide", ".home-service-copy", ".home-service-visual",
    ".press-on-image", ".press-on-copy", ".care-heading", ".care-column",
    ".about-copy", ".faq-heading", ".faq-list details", ".footer-main > *"
  ].join(",");
  let revealObserver = null;
  if (!reduceMotion && "IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  }
  const scanReveal = () => {
    if (!revealObserver) return;
    const groups = new Map();
    document.querySelectorAll(revealSelector).forEach((element) => {
      if (element.dataset.reveal) return;
      element.dataset.reveal = "1";
      const parent = element.parentElement;
      const order = groups.get(parent) || 0;
      groups.set(parent, order + 1);
      element.style.setProperty("--reveal-delay", `${Math.min(order, 6) * 70}ms`);
      element.classList.add("reveal");
      revealObserver.observe(element);
    });
  };
  scanReveal();
  const serviceGrid = document.getElementById("service-grid");
  if (serviceGrid) new MutationObserver(scanReveal).observe(serviceGrid, { childList: true });

  // Relieve 3D con reflejo de luz en fotos y tarjetas.
  const tiltSelector = ".hero-photo-frame, .gallery-card__button, .service-card__ornament, .home-service-visual, .press-on-image, .about-photo, .shape-guide-item";
  if (finePointer && !reduceMotion) {
    let active = null;
    const reset = (element) => {
      element.style.removeProperty("--tilt-x");
      element.style.removeProperty("--tilt-y");
      element.classList.remove("is-tilting");
    };
    document.addEventListener("pointermove", (event) => {
      const element = event.target.closest?.(tiltSelector);
      if (active && active !== element) {
        reset(active);
        active = null;
      }
      if (!element) return;
      active = element;
      if (!element.querySelector(":scope > .luxe-glare")) {
        const glare = document.createElement("span");
        glare.className = "luxe-glare";
        glare.setAttribute("aria-hidden", "true");
        element.append(glare);
      }
      const rect = element.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      const strength = element.matches(".hero-photo-frame, .about-photo, .home-service-visual") ? 5 : 9;
      element.classList.add("is-tilting");
      element.style.setProperty("--tilt-x", `${((0.5 - y) * strength).toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${((x - 0.5) * strength).toFixed(2)}deg`);
      element.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
      element.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
    }, { passive: true });
    document.addEventListener("pointerleave", () => {
      if (active) reset(active);
      active = null;
    });
  }

  // Nácar vivo: el reflejo de los botones perla sigue al cursor.
  if (finePointer) {
    document.addEventListener("pointermove", (event) => {
      const button = event.target.closest?.(".button-pearl, .header-cta, .stage-chip, .gallery-filter");
      if (!button) return;
      const rect = button.getBoundingClientRect();
      button.style.setProperty("--pearl-x", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      button.style.setProperty("--pearl-y", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    }, { passive: true });
  }

  // Botones magnéticos en las acciones principales.
  if (finePointer && !reduceMotion) {
    document.querySelectorAll(".hero-actions .button-pearl, .header-cta").forEach((button) => {
      button.addEventListener("pointermove", (event) => {
        const rect = button.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        button.style.translate = `${(dx * 0.12).toFixed(1)}px ${(dy * 0.18).toFixed(1)}px`;
      });
      button.addEventListener("pointerleave", () => {
        button.style.translate = "";
      });
    });
  }

  // Titular de portada: las letras aparecen con un destello.
  const heroTitle = document.getElementById("hero-title");
  if (heroTitle && !reduceMotion) heroTitle.classList.add("is-shimmering");
})();
