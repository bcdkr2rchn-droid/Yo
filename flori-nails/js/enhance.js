"use strict";

// Flori Nails · interacción: cabecera de cristal, progreso, apariciones,
// carrusel 3D de trabajos, vista previa de servicios, cursor dorado y nácar vivo.
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // ---------- Cabecera y progreso ----------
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

  // ---------- Apariciones ----------
  let revealObserver = null;
  if (!reduceMotion && "IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
  }
  const revealSelector = [
    ".section-head", ".reel-toolbar", ".shape-card", ".steps li", ".service-row", ".chip-row",
    ".home-section__media", ".about-section__media", ".about-section__copy > *",
    ".faq-list details", ".design-controls", ".atelier__preview", ".ritual__head", ".footer-cta > *"
  ].join(",");
  const scanReveal = () => {
    if (!revealObserver) return;
    const groups = new Map();
    document.querySelectorAll(revealSelector).forEach((element) => {
      if (element.dataset.reveal) return;
      element.dataset.reveal = "1";
      const parent = element.parentElement;
      const order = groups.get(parent) || 0;
      groups.set(parent, order + 1);
      element.style.setProperty("--reveal-delay", `${Math.min(order, 6) * 60}ms`);
      element.classList.add("reveal");
      revealObserver.observe(element);
    });
  };
  scanReveal();
  document.addEventListener("flori:services-rendered", () => requestAnimationFrame(scanReveal));

  // ---------- Carrusel 3D de trabajos ----------
  const reel = document.getElementById("gallery-reel");
  const track = document.getElementById("gallery-track");
  const reelProgress = document.getElementById("reel-progress");
  if (reel && track) {
    let frame = 0;
    const layout = () => {
      frame = 0;
      const rect = reel.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      track.querySelectorAll(".reel-card").forEach((card) => {
        const box = card.getBoundingClientRect();
        const offset = (box.left + box.width / 2 - center) / (rect.width / 2);
        const d = Math.max(-1.6, Math.min(1.6, offset));
        if (reduceMotion) {
          card.style.transform = "";
          return;
        }
        const abs = Math.abs(d);
        card.style.transform = `perspective(1400px) translateZ(${(-abs * 120).toFixed(1)}px) rotateY(${(-d * 24).toFixed(2)}deg) scale(${(1 - abs * 0.06).toFixed(3)})`;
        card.style.setProperty("--dim", (Math.min(abs, 1) * 0.35).toFixed(3));
        card.style.zIndex = String(100 - Math.round(abs * 10));
      });
      const max = track.scrollWidth - track.clientWidth;
      if (reelProgress) reelProgress.style.transform = `scaleX(${max > 0 ? Math.max(0.04, track.scrollLeft / max) : 1})`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(layout);
    };
    track.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("flori:gallery-rendered", () => {
      schedule();
      track.querySelectorAll("img").forEach((image) => image.addEventListener("load", schedule, { once: true }));
    });

    const step = (direction) => {
      const card = track.querySelector(".reel-card");
      const width = card ? card.getBoundingClientRect().width + 28 : 320;
      track.scrollBy({ left: direction * width, behavior: reduceMotion ? "auto" : "smooth" });
    };
    document.getElementById("reel-prev")?.addEventListener("click", () => step(-1));
    document.getElementById("reel-next")?.addEventListener("click", () => step(1));
    track.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    });

    // Arrastre con ratón e inercia; un arrastre no abre la foto.
    if (finePointer) {
      let dragging = false;
      let moved = 0;
      let startX = 0;
      let startScroll = 0;
      let velocity = 0;
      let lastX = 0;
      let lastTime = 0;
      track.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        dragging = true;
        moved = 0;
        startX = lastX = event.clientX;
        lastTime = performance.now();
        startScroll = track.scrollLeft;
        track.classList.add("is-dragging");
      });
      window.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        const now = performance.now();
        moved = Math.max(moved, Math.abs(event.clientX - startX));
        velocity = (event.clientX - lastX) / Math.max(1, now - lastTime);
        lastX = event.clientX;
        lastTime = now;
        track.scrollLeft = startScroll - (event.clientX - startX);
      });
      window.addEventListener("pointerup", () => {
        if (!dragging) return;
        dragging = false;
        track.classList.remove("is-dragging");
        if (!reduceMotion && Math.abs(velocity) > 0.2) {
          track.scrollBy({ left: -velocity * 380, behavior: "smooth" });
        }
      });
      track.addEventListener("click", (event) => {
        if (moved > 6) {
          event.preventDefault();
          event.stopPropagation();
          moved = 0;
        }
      }, true);
    }
  }

  // ---------- Vista previa de servicios ----------
  const preview = document.getElementById("service-preview");
  const previewImage = document.getElementById("service-preview-image");
  const previewName = document.getElementById("service-preview-name");
  const list = document.getElementById("service-list");
  if (preview && list && previewImage) {
    let current = "";
    const show = (row) => {
      if (!row || row.dataset.photo === current) return;
      current = row.dataset.photo;
      list.querySelectorAll(".service-row").forEach((item) => item.classList.toggle("is-current", item === row));
      preview.classList.remove("is-swapping");
      void preview.offsetWidth;
      preview.classList.add("is-swapping");
      previewImage.src = row.dataset.photo;
      if (previewName) previewName.textContent = row.dataset.name || "";
    };
    list.addEventListener("pointerover", (event) => show(event.target.closest(".service-row")));
    list.addEventListener("focusin", (event) => show(event.target.closest(".service-row")));
    document.addEventListener("flori:services-rendered", () => {
      current = "";
      show(list.querySelector(".service-row"));
    });
    if (finePointer && !reduceMotion) {
      preview.addEventListener("pointermove", (event) => {
        const rect = preview.getBoundingClientRect();
        preview.style.setProperty("--rx", `${(((event.clientY - rect.top) / rect.height - 0.5) * -8).toFixed(2)}deg`);
        preview.style.setProperty("--ry", `${(((event.clientX - rect.left) / rect.width - 0.5) * 10).toFixed(2)}deg`);
      });
      list.addEventListener("pointermove", (event) => {
        const rect = list.getBoundingClientRect();
        preview.style.setProperty("--rx", `${(((event.clientY - rect.top) / rect.height - 0.5) * -6).toFixed(2)}deg`);
        preview.style.setProperty("--ry", `${(((event.clientX - rect.left) / rect.width - 0.5) * 6).toFixed(2)}deg`);
      });
    }
  }

  // ---------- Nácar vivo en los botones perla ----------
  if (finePointer) {
    document.addEventListener("pointermove", (event) => {
      const button = event.target.closest?.(".button--pearl");
      if (!button) return;
      const rect = button.getBoundingClientRect();
      button.style.setProperty("--pearl-x", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      button.style.setProperty("--pearl-y", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    }, { passive: true });
  }

  // ---------- Cursor dorado ----------
  if (finePointer && !reduceMotion) {
    const dot = document.createElement("div");
    const ring = document.createElement("div");
    dot.className = "cursor-dot";
    ring.className = "cursor-ring";
    dot.setAttribute("aria-hidden", "true");
    ring.setAttribute("aria-hidden", "true");
    document.body.append(dot, ring);
    document.documentElement.classList.add("has-cursor");
    let x = -100;
    let y = -100;
    let rx = -100;
    let ry = -100;
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      const target = event.target;
      const drag = target.closest?.(".collection-stage, .nail-stage, .reel__track");
      const interactive = target.closest?.("a, button, select, input, textarea, label, summary, [role='button']");
      ring.classList.toggle("is-drag", Boolean(drag) && !interactive);
      ring.classList.toggle("is-hover", Boolean(interactive));
      dot.classList.toggle("is-hidden", Boolean(drag) && !interactive);
    }, { passive: true });
    document.addEventListener("pointerleave", () => {
      x = y = rx = ry = -100;
    });
    const follow = () => {
      rx += (x - rx) * 0.18;
      ry += (y - ry) * 0.18;
      dot.style.transform = `translate(${x}px, ${y}px)`;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
  }

  // ---------- Profundidad de la ilustración de portada ----------
  const botanical = document.querySelector(".hero__botanical");
  if (botanical && finePointer && !reduceMotion) {
    const hero = botanical.closest(".hero");
    hero.addEventListener("pointermove", (event) => {
      const rect = hero.getBoundingClientRect();
      botanical.style.setProperty("--px", ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
      botanical.style.setProperty("--py", ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
    });
    hero.addEventListener("pointerleave", () => {
      botanical.style.setProperty("--px", "0");
      botanical.style.setProperty("--py", "0");
    });
  }

  // ---------- Guía de formas → atelier ----------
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
