"use strict";

const INSPIRATION_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const SWATCHES = [
  { name: "Petróleo", value: "#073b3e" },
  { name: "Esmeralda", value: "#176b58" },
  { name: "Oliva", value: "#78835c" },
  { name: "Salvia", value: "#a7b09a" },
  { name: "Azul noche", value: "#182b49" },
  { name: "Azul cobalto", value: "#315f9e" },
  { name: "Vino", value: "#783b51" },
  { name: "Cereza", value: "#a83f4d" },
  { name: "Terracota", value: "#c56c55" },
  { name: "Coral", value: "#df8d73" },
  { name: "Rosa antiguo", value: "#c4798c" },
  { name: "Malva", value: "#9b7895" },
  { name: "Nude rosa", value: "#cba397" },
  { name: "Arena", value: "#c5ad8b" },
  { name: "Marfil", value: "#f4eadb" },
  { name: "Nácar", value: "#e5dbe0" },
  { name: "Oro champagne", value: "#c5a36d" },
  { name: "Plata suave", value: "#aeb7bd" },
  { name: "Negro tinta", value: "#171d1d" },
  { name: "Transparente", value: "#e8d9cf" }
];

const FINISHES = [
  { id: "brillante", label: "Brillante" },
  { id: "mate", label: "Mate" },
  { id: "perla", label: "Nácar" },
  { id: "cromado", label: "Espejo" },
  { id: "cat-eye", label: "Cat eye" },
  { id: "glitter", label: "Destellos" },
  { id: "terciopelo", label: "Terciopelo" }
];

const DECORATIONS = [
  { id: "trazos", label: "Líneas finas" },
  { id: "puntos", label: "Puntos" },
  { id: "botanico", label: "Botánico" },
  { id: "perlas", label: "Perlas" },
  { id: "cristales", label: "Gemas" },
  { id: "relieve", label: "Relieve" },
  { id: "destellos", label: "Destellos" }
];

const FORM_NAMES = {
  almendra: "Almendra",
  cuadrada: "Cuadrada",
  coffin: "Coffin",
  stiletto: "Stiletto",
  ovalada: "Ovalada",
  bailarina: "Bailarina",
  squoval: "Cuadrada suave"
};

const LENGTH_NAMES = {
  "muy-corta": "Muy corta",
  corta: "Corta",
  mediana: "Mediana",
  larga: "Larga",
  xl: "XL",
  "muy-larga": "Muy larga"
};

const FRENCH_NAMES = {
  "": "Sin francés",
  "frances-clasico": "Francés clásico",
  "micro-frances": "Micro francés",
  "frances-color": "Francés de color",
  "frances-doble": "Francés doble",
  "frances-inverso": "Francés inverso"
};

const DECORATION_LEVEL_NAMES = {
  "sin-definir": "Por definir",
  sencillo: "Sencillo",
  detallado: "Con detalles",
  especial: "Muy elaborado"
};

const SVG_NS = "http://www.w3.org/2000/svg";
const NAIL_NAMES = ["Pulgar", "Índice", "Medio", "Anular", "Meñique"];

const DESIGN_PRESETS = {
  perla: {
    shape: "ovalada",
    length: "mediana",
    colors: ["#e5dbe0", "#f4eadb"],
    finish: "perla",
    french: "micro-frances",
    decorations: ["perlas"]
  },
  petroleo: {
    shape: "almendra",
    length: "larga",
    colors: ["#073b3e", "#c5a36d"],
    finish: "brillante",
    french: "",
    decorations: ["trazos"]
  },
  jardin: {
    shape: "almendra",
    length: "mediana",
    colors: ["#a7b09a", "#f4eadb"],
    finish: "brillante",
    french: "",
    decorations: ["botanico", "puntos"]
  },
  luz: {
    shape: "bailarina",
    length: "larga",
    colors: ["#aeb7bd", "#f4eadb"],
    finish: "cromado",
    french: "frances-doble",
    decorations: ["destellos"]
  },
  bruma: {
    shape: "squoval",
    length: "corta",
    colors: ["#c4798c", "#cba397"],
    finish: "perla",
    french: "micro-frances",
    decorations: ["puntos"]
  },
  noche: {
    shape: "stiletto",
    length: "xl",
    colors: ["#182b49", "#783b51"],
    finish: "cat-eye",
    french: "",
    decorations: ["cristales"]
  }
};

const state = {
  config: null,
  services: [],
  gallery: [],
  galleryFilters: {},
  galleryPage: 0,
  galleryPageSize: 8,
  design: {
    shape: "almendra",
    length: "mediana",
    colors: ["#c56c55"],
    finish: "brillante",
    french: "",
    decorations: [],
    notes: "",
    selectedNail: "all",
    nailStyles: Array.from({ length: 5 }, () => ({}))
  },
  booking: {
    serviceIds: new Set(),
    people: 1,
    file: null,
    fileUrl: "",
    galleryReference: null,
    partyInquiry: null
  },
  activeGalleryItem: null,
  step: 1
};

const byId = (id) => document.getElementById(id);
const makeElement = (tag, className = "", text = "") => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};

function setStatus(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("is-error", isError);
}

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`No se pudo cargar ${path} (${response.status}).`);
  }
  return response.json();
}

function reportLoadError(error) {
  console.error("No se pudieron preparar los datos de Flori Nails.", error);
  const serviceGrid = byId("service-list");
  const galleryGrid = byId("gallery-track");
  const galleryCount = byId("gallery-count");
  if (serviceGrid) {
    serviceGrid.replaceChildren(makeElement("p", "empty-note", "No se pudo cargar el catálogo. Comprueba los archivos de data/ y vuelve a cargar la página."));
  }
  if (galleryGrid) {
    galleryGrid.replaceChildren(makeElement("p", "empty-note", "No se pudieron cargar las fotografías. Comprueba los archivos de data/ y vuelve a cargar la página."));
  }
  if (galleryCount) galleryCount.textContent = "Galería no disponible";
}

function safeExternalUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("es");
}

function formatPrice(amount) {
  const currency = state.config?.pricing?.currency;
  if (!Number.isFinite(amount) || !currency) return "Precio a consultar";
  try {
    return new Intl.NumberFormat("es", {
      style: "currency",
      currency
    }).format(amount);
  } catch (error) {
    console.error("La moneda configurada no es válida.", error);
    return "Precio a consultar";
  }
}

function initializePage({ config, services, gallery }) {
  state.config = config;
  state.services = services.services;
  state.gallery = gallery.items;
  state.galleryData = gallery;

  renderServiceTabs();
  renderServices();
  renderBookingServices();
  renderGalleryFilters();
  renderShapeGuidePhotos();
  renderGallery();
  renderDesignerControls();
  configureBooking();
  configureCoverage();
  configureBeautyParty();
  configurePressOn();
  configurePolicies();
  configureSocialLinks();
  configureMetadata();
  connectNavigation();
  connectBooking();
  connectGallery();
  connectDesignPresets();
  connectDesigner();
  connectShapeGuide();
  connectCoverage();
  connectParty();
  byId("current-year").textContent = String(new Date().getFullYear());
}

function renderServiceTabs() {
  const tabs = byId("service-tabs");
  if (!tabs) return;
  const groups = [...new Set(state.services.map((service) => service.group).filter(Boolean))];
  tabs.replaceChildren();
  ["Todos", ...groups].forEach((group) => {
    const button = makeElement("button", "chip", group);
    button.type = "button";
    button.dataset.group = group;
    button.setAttribute("aria-pressed", String((state.serviceGroup || "Todos") === group));
    button.addEventListener("click", () => {
      state.serviceGroup = group;
      tabs.querySelectorAll(".chip").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      renderServices();
    });
    tabs.append(button);
  });
}

function renderServices() {
  const list = byId("service-list");
  list.replaceChildren();
  const group = state.serviceGroup || "Todos";
  const visible = state.services.filter((service) => group === "Todos" || service.group === group);

  visible.forEach((service, index) => {
    const row = makeElement("li", "service-row");
    row.dataset.photo = service.photo;
    row.dataset.name = service.name;
    row.style.setProperty("--i", String(index));
    const thumb = makeElement("img", "service-row__thumb");
    thumb.src = service.photo;
    thumb.alt = "";
    thumb.loading = "lazy";
    thumb.decoding = "async";
    const number = makeElement("span", "service-row__index", String(index + 1).padStart(2, "0"));
    const text = makeElement("div", "service-row__text");
    text.append(makeElement("h3", "", service.name), makeElement("p", "", service.description || ""));
    const meta = makeElement("div", "service-row__meta");
    meta.append(makeElement("span", "service-row__group", service.group || "Servicio"));
    const duration = service.active && Number.isFinite(service.duration) && service.duration > 0 ? ` · ${service.duration} min` : "";
    meta.append(makeElement("span", "service-row__price", `${formatPrice(service.active ? service.price : null)}${duration}`));
    const button = makeElement("button", "service-row__button");
    button.type = "button";
    button.dataset.bookingOpen = "";
    button.dataset.serviceId = service.id;
    button.setAttribute("aria-label", `Consultar ${service.name}`);
    button.append(makeElement("span", "", "Consultar"));
    const arrow = makeElement("span", "service-row__arrow", "→");
    arrow.setAttribute("aria-hidden", "true");
    button.append(arrow);
    row.append(number, thumb, text, meta, button);
    list.append(row);
  });
  document.dispatchEvent(new CustomEvent("flori:services-rendered"));
}

function renderBookingServices() {
  const container = byId("booking-service-options");
  container.replaceChildren();

  state.services
    .filter((service) => service.active || service.inquiryEnabled)
    .forEach((service) => {
      const wrapper = makeElement("div", "booking-service-option");
      const input = makeElement("input");
      input.type = "checkbox";
      input.id = `service-${service.id}`;
      input.name = "services";
      input.value = service.id;
      input.checked = state.booking.serviceIds.has(service.id);
      input.addEventListener("change", () => {
        if (input.checked) state.booking.serviceIds.add(service.id);
        else state.booking.serviceIds.delete(service.id);
        setStatus(byId("booking-service-error"), "");
      });

      const label = makeElement("label");
      label.htmlFor = input.id;
      label.append(
        makeElement("strong", "", service.name),
        makeElement("small", "", service.group || "Servicio")
      );
      wrapper.append(input, label);
      container.append(wrapper);
    });

  if (!container.childElementCount) {
    container.append(makeElement("p", "empty-note", "Escríbenos qué te gustaría hacerte y lo revisamos contigo."));
  }
}

function renderGalleryFilters() {
  const container = byId("gallery-filters");
  container.replaceChildren();

  state.galleryData.filters.forEach((filter) => {
    const values = [...new Set(
      state.gallery.flatMap((item) => Array.isArray(item.tags?.[filter.id]) ? item.tags[filter.id] : [])
    )].sort((a, b) => a.localeCompare(b, "es"));
    if (values.length < 2) return;
    const select = makeElement("select", "gallery-filter");
    select.id = `filter-${filter.id}`;
    select.setAttribute("aria-label", `Filtrar por ${filter.label.toLocaleLowerCase("es")}`);
    const placeholder = makeElement("option", "", `${filter.label}: todas`);
    placeholder.value = "";
    select.append(placeholder);
    values.forEach((value) => {
      const option = makeElement("option", "", value);
      option.value = value;
      select.append(option);
    });
    select.addEventListener("change", () => {
      state.galleryFilters[filter.id] = select.value;
      select.classList.toggle("is-active", Boolean(select.value));
      renderGallery();
    });
    container.append(select);
  });
}

function renderGallery() {
  const track = byId("gallery-track");
  const count = byId("gallery-count");
  const filtered = state.gallery.filter((item) =>
    Object.entries(state.galleryFilters).every(([key, value]) => {
      if (!value) return true;
      return Array.isArray(item.tags?.[key]) && item.tags[key].includes(value);
    })
  );
  track.replaceChildren();
  count.textContent = `${filtered.length} ${filtered.length === 1 ? "trabajo" : "trabajos"}`;
  if (!filtered.length) {
    track.append(makeElement("p", "empty-note", "No hay trabajos con esa combinación. Prueba con otros filtros."));
  }
  filtered.forEach((item, index) => {
    const figure = makeElement("figure", "reel-card");
    figure.style.setProperty("--i", String(index));
    const button = makeElement("button", "reel-card__button");
    button.type = "button";
    button.dataset.galleryId = item.id;
    button.setAttribute("aria-label", `Ver en grande: ${item.title}`);
    const image = makeElement("img");
    image.src = item.image;
    image.alt = item.alt;
    image.loading = index < 6 ? "eager" : "lazy";
    image.decoding = "async";
    image.draggable = false;
    const shine = makeElement("span", "reel-card__shine");
    shine.setAttribute("aria-hidden", "true");
    button.append(image, shine);
    const caption = makeElement("figcaption");
    caption.append(makeElement("span", "reel-card__number", String(index + 1).padStart(2, "0")));
    caption.append(makeElement("strong", "", item.title));
    const tag = item.tags?.style?.[0] || item.tags?.shape?.[0];
    if (tag) caption.append(makeElement("span", "reel-card__tag", tag));
    figure.append(button, caption);
    track.append(figure);
  });
  track.scrollTo({ left: 0 });
  document.dispatchEvent(new CustomEvent("flori:gallery-rendered"));
}

function renderShapeGuidePhotos() {
  // Siluetas dibujadas como respaldo; la vista 3D las sustituye por renders.
  document.querySelectorAll("[data-shape-select]").forEach((button) => {
    const frame = button.querySelector(".shape-guide-photo");
    if (!frame || frame.childElementCount) return;
    const svg = svgElement("svg", { viewBox: "-70 -10 140 230", "aria-hidden": "true" });
    svg.append(svgElement("path", { d: nailOutlinePath(button.dataset.shapeSelect), class: "shape-outline" }));
    frame.append(svg);
  });
}

function nailHalfWidth(shape, y, total) {
  let width = 0.42 * (1 + 0.05 * Math.min(y, 1));
  if (y < 0.24) {
    const t = 1 - y / 0.24;
    width *= Math.sqrt(Math.max(0, 1 - t * t)) * 0.86 + 0.14 * (1 - t);
  }
  const rounded = (radius) => {
    const start = total - radius;
    if (y <= start) return 1;
    const t = (y - start) / radius;
    return Math.sqrt(Math.max(0, 1 - t * t));
  };
  const taper = (from) => Math.min(Math.max((y - from) / (total - from), 0), 1);
  switch (shape) {
    case "cuadrada": return width * (0.18 + 0.82 * rounded(0.05));
    case "squoval": return width * (0.32 + 0.68 * rounded(0.22));
    case "ovalada": return width * rounded(Math.min(0.52, total * 0.42));
    case "stiletto": { const t = taper(0.55); return width * (1 - t) * (1 + 0.55 * t); }
    case "coffin": { const t = taper(0.82); return width * (1 - 0.42 * t) * (0.35 + 0.65 * rounded(0.035)); }
    case "bailarina": { const t = taper(0.9); return width * (1 - 0.5 * Math.pow(t, 1.35)) * (0.35 + 0.65 * rounded(0.035)); }
    default: { const t = taper(0.72); return width * Math.pow(Math.max(0, 1 - t * t), 0.62); }
  }
}

function nailOutlinePath(shape) {
  const total = 1.7;
  const scale = 120;
  const points = [];
  for (let step = 0; step <= 60; step += 1) {
    const y = (step / 60) * total;
    points.push([nailHalfWidth(shape, y, total) * scale, (total - y) * scale]);
  }
  const right = points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`);
  const left = points.slice().reverse().map(([x, y]) => `${(-x).toFixed(1)} ${y.toFixed(1)}`);
  return `M ${right.join(" L ")} L ${left.join(" L ")} Z`;
}

function renderDesignerControls() {
  const palette = byId("color-palette");
  const finishOptions = byId("finish-options");
  const decorationOptions = byId("decoration-options");
  const nailSelection = byId("nail-selection");
  palette.replaceChildren();
  finishOptions.replaceChildren();
  decorationOptions.replaceChildren();
  nailSelection.replaceChildren();

  const allNails = makeElement("button", "nail-selection__button", "Todas");
  allNails.type = "button";
  allNails.dataset.nail = "all";
  allNails.setAttribute("aria-pressed", String(state.design.selectedNail === "all"));
  allNails.addEventListener("click", () => selectNail("all"));
  nailSelection.append(allNails);
  NAIL_NAMES.forEach((name, index) => {
    const button = makeElement("button", "nail-selection__button", name);
    button.type = "button";
    button.dataset.nail = String(index);
    button.setAttribute("aria-pressed", String(state.design.selectedNail === index));
    button.addEventListener("click", () => selectNail(index));
    nailSelection.append(button);
  });

  SWATCHES.forEach((swatch) => {
    const button = makeElement("button", "color-swatch");
    button.type = "button";
    button.style.setProperty("--swatch", swatch.value);
    button.dataset.color = swatch.value;
    button.setAttribute("aria-label", swatch.name);
    const selectedColor = state.design.selectedNail === "all"
      ? state.design.colors.includes(swatch.value)
      : getNailDesign(state.design.selectedNail).color === swatch.value;
    button.setAttribute("aria-pressed", String(selectedColor));
    button.addEventListener("click", () => toggleDesignColor(swatch.value));
    palette.append(button);
  });

  FINISHES.forEach((finish) => {
    const button = makeElement("button", "finish-choice", finish.label);
    button.type = "button";
    button.dataset.finish = finish.id;
    button.setAttribute("aria-pressed", String(getCurrentDesignValue("finish") === finish.id));
    button.addEventListener("click", () => {
      setCurrentDesignValue("finish", finish.id);
      updateDesigner();
    });
    finishOptions.append(button);
  });

  DECORATIONS.forEach((decoration) => {
    const label = makeElement("label", "decoration-choice");
    const input = makeElement("input");
    input.type = "checkbox";
    input.value = decoration.id;
    input.checked = getCurrentDesignValue("decorations").includes(decoration.id);
    input.addEventListener("change", () => {
      const selected = [...decorationOptions.querySelectorAll("input:checked")].map((item) => item.value);
      setCurrentDesignValue("decorations", selected);
      updateDesigner();
    });
    label.append(input, document.createTextNode(decoration.label));
    decorationOptions.append(label);
  });
}

function getNailDesign(index) {
  const overrides = state.design.nailStyles[index] || {};
  return {
    shape: overrides.shape || state.design.shape,
    length: overrides.length || state.design.length,
    color: overrides.color || state.design.colors[index % state.design.colors.length],
    finish: overrides.finish || state.design.finish,
    french: Object.hasOwn(overrides, "french") ? overrides.french : state.design.french,
    decorations: Array.isArray(overrides.decorations) ? overrides.decorations : state.design.decorations
  };
}

function getCurrentDesignValue(key) {
  return state.design.selectedNail === "all"
    ? state.design[key]
    : getNailDesign(state.design.selectedNail)[key];
}

function setCurrentDesignValue(key, value) {
  if (state.design.selectedNail === "all") {
    state.design[key] = value;
  } else {
    state.design.nailStyles[state.design.selectedNail][key] = value;
  }
}

function selectNail(nail) {
  state.design.selectedNail = nail;
  const design = nail === "all" ? state.design : getNailDesign(nail);
  byId("design-shape").value = design.shape;
  byId("design-length").value = design.length;
  byId("french-style").value = design.french;
  renderDesignerControls();
  updateDesigner();
}

function applyDesignPreset(preset) {
  state.design = {
    ...state.design,
    ...preset,
    colors: [...preset.colors],
    decorations: [...preset.decorations],
    selectedNail: "all",
    nailStyles: Array.from({ length: 5 }, () => ({}))
  };
  byId("design-shape").value = state.design.shape;
  byId("design-length").value = state.design.length;
  byId("french-style").value = state.design.french;
  renderDesignerControls();
  updateDesigner();
}

function syncPresetChips() {
  const current = byId("design-preset").value;
  document.querySelectorAll("[data-preset]").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(chip.dataset.preset === current && current !== ""));
  });
}

function connectDesignPresets() {
  byId("design-preset").addEventListener("change", (event) => {
    const preset = DESIGN_PRESETS[event.target.value];
    syncPresetChips();
    if (preset) applyDesignPreset(preset);
  });
  document.querySelectorAll("[data-preset]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const select = byId("design-preset");
      select.value = chip.dataset.preset;
      select.dispatchEvent(new Event("change"));
    });
  });
}

function connectDesigner() {
  byId("design-shape").addEventListener("change", (event) => {
    setCurrentDesignValue("shape", event.target.value);
    updateDesigner();
  });
  byId("design-length").addEventListener("change", (event) => {
    setCurrentDesignValue("length", event.target.value);
    updateDesigner();
  });
  byId("french-style").addEventListener("change", (event) => {
    setCurrentDesignValue("french", event.target.value);
    updateDesigner();
  });
  byId("design-notes").addEventListener("input", (event) => {
    state.design.notes = event.target.value.trim();
    updateBookingDesignSummary();
  });

  byId("booking-shape").addEventListener("change", (event) => {
    state.design.shape = event.target.value;
    state.design.selectedNail = "all";
    byId("design-shape").value = state.design.shape;
    renderDesignerControls();
    updateDesigner();
  });
  byId("booking-length").addEventListener("change", (event) => {
    state.design.length = event.target.value;
    state.design.selectedNail = "all";
    byId("design-length").value = state.design.length;
    renderDesignerControls();
    updateDesigner();
  });

  byId("design-surprise")?.addEventListener("click", surpriseDesign);
  updateDesigner();
}

function connectShapeGuide() {
  document.querySelectorAll("[data-shape-select]").forEach((button) => {
    button.addEventListener("click", () => {
      state.design.shape = button.dataset.shapeSelect;
      state.design.selectedNail = "all";
      byId("design-shape").value = state.design.shape;
      byId("booking-shape").value = state.design.shape;
      renderDesignerControls();
      updateDesigner();
      setStatus(byId("shape-guide-status"), `${FORM_NAMES[state.design.shape]} seleccionada.`);
    });
  });
}

function toggleDesignColor(color) {
  if (state.design.selectedNail !== "all") {
    state.design.nailStyles[state.design.selectedNail].color = color;
  } else {
    const selected = state.design.colors;
    if (selected.includes(color)) {
      if (selected.length === 1) return;
      state.design.colors = selected.filter((item) => item !== color);
    } else if (selected.length < 5) {
      state.design.colors = [...selected, color];
    } else {
      setStatus(byId("design-color-status"), "Puedes combinar hasta cinco tonos.");
      return;
    }
  }
  setStatus(byId("design-color-status"), "");
  renderDesignerControls();
  updateDesigner();
}

function updateDesigner() {
  updatePreviewLabels();
  updateBookingDesignSummary();
  publishDesign();
}

// Comparte el diseño con la vista 3D (js/atelier3d.js).
function getDesignSnapshot() {
  return {
    nails: NAIL_NAMES.map((_, index) => ({ ...getNailDesign(index), decorations: [...getNailDesign(index).decorations] })),
    selected: state.design.selectedNail
  };
}

function publishDesign() {
  document.dispatchEvent(new CustomEvent("flori:design", { detail: getDesignSnapshot() }));
}

window.FloriDesigner = {
  getState: getDesignSnapshot,
  selectNail: (nail) => selectNail(nail),
  // Aplica un estilo completo (por ejemplo, desde la colección de la portada).
  applyDesign: (design) => {
    byId("design-preset").value = "";
    syncPresetChips();
    // Cada color se ajusta al tono más cercano de la paleta para que tenga nombre.
    const nearest = (hex) => {
      const rgb = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
      const [r, g, b] = rgb(hex);
      return SWATCHES.reduce((best, swatch) => {
        const [sr, sg, sb] = rgb(swatch.value);
        const distance = (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2;
        return distance < best.distance ? { value: swatch.value, distance } : best;
      }, { value: hex, distance: Infinity }).value;
    };
    applyDesignPreset({
      shape: design.shape,
      length: design.length,
      colors: (design.colors || [design.color]).map(nearest),
      finish: design.finish,
      french: design.french || "",
      decorations: design.decorations || []
    });
  }
};

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function surpriseDesign() {
  const palette = [...SWATCHES].sort(() => Math.random() - 0.5);
  const colorCount = 1 + Math.floor(Math.random() * 3);
  const decorations = [...DECORATIONS].sort(() => Math.random() - 0.5)
    .slice(0, Math.floor(Math.random() * 3))
    .map((item) => item.id);
  state.design = {
    ...state.design,
    shape: pickRandom(Object.keys(FORM_NAMES)),
    length: pickRandom(["corta", "mediana", "larga", "xl"]),
    colors: palette.slice(0, colorCount).map((item) => item.value),
    finish: pickRandom(FINISHES).id,
    french: Math.random() > 0.6 ? pickRandom(Object.keys(FRENCH_NAMES).filter(Boolean)) : "",
    decorations,
    selectedNail: "all",
    nailStyles: Array.from({ length: 5 }, () => ({}))
  };
  // Un acento: a veces el anular lleva un tono y detalle propios.
  if (Math.random() > 0.45) {
    state.design.nailStyles[3] = {
      color: pickRandom(SWATCHES).value,
      decorations: [pickRandom(["cristales", "perlas", "destellos", "botanico"])]
    };
  }
  byId("design-preset").value = "";
  syncPresetChips();
  byId("design-shape").value = state.design.shape;
  byId("design-length").value = state.design.length;
  byId("french-style").value = state.design.french;
  renderDesignerControls();
  updateDesigner();
  setStatus(byId("design-color-status"), "Combinación sorpresa lista: ajústala a tu gusto.");
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  return element;
}

function shadeHex(hex, factor) {
  const value = /^#[\da-f]{6}$/i.test(hex) ? hex.slice(1) : "c56c55";
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16);
    return Math.max(0, Math.min(255, Math.round(factor >= 1
      ? channel + (255 - channel) * (factor - 1)
      : channel * factor
    )));
  });
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function updatePreviewLabels() {
  const selectedNail = state.design.selectedNail;
  const design = selectedNail === "all" ? state.design : getNailDesign(selectedNail);
  const prefix = selectedNail === "all" ? "Todas" : NAIL_NAMES[selectedNail];
  const colors = (selectedNail === "all" ? state.design.colors : [design.color])
    .map((value) => SWATCHES.find((swatch) => swatch.value === value)?.name || value)
    .join(", ");
  const finish = FINISHES.find((option) => option.id === design.finish)?.label || "Brillante";
  const french = FRENCH_NAMES[design.french] || "";
  const decorations = (design.decorations || [])
    .map((id) => DECORATIONS.find((decoration) => decoration.id === id)?.label)
    .filter(Boolean)
    .join(", ");
  const details = [french, decorations].filter(Boolean).join(" · ");
  const nailVariations = selectedNail === "all" ? getNailVariationLines() : [];
  const variationSummary = nailVariations.length ? ` · Ajustes por uña: ${nailVariations.join("; ")}` : "";
  byId("design-proposal").textContent =
    `${prefix} · ${FORM_NAMES[design.shape]} · ${LENGTH_NAMES[design.length]} · ${colors} · ${finish}${details ? ` · ${details}` : ""}${variationSummary}`;
  document.querySelectorAll(".color-swatch").forEach((button) => {
    const selected = selectedNail === "all"
      ? state.design.colors.includes(button.dataset.color)
      : getNailDesign(selectedNail).color === button.dataset.color;
    button.setAttribute("aria-pressed", String(selected));
  });
  document.querySelectorAll(".finish-choice").forEach((button) => {
    button.setAttribute("aria-pressed", String(design.finish === button.dataset.finish));
  });
  document.querySelectorAll(".nail-selection__button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.nail === String(selectedNail)));
  });
}

function updateBookingDesignSummary() {
  const summary = byId("booking-design-summary");
  if (!summary) return;
  const selectedDecorations = DECORATIONS
    .filter((decoration) => state.design.decorations.includes(decoration.id))
    .map((decoration) => decoration.label);
  const colors = getDesignColors()
    .map((value) => SWATCHES.find((swatch) => swatch.value === value)?.name || value)
    .join(", ");
  const parts = [
    `${FORM_NAMES[state.design.shape]} · ${LENGTH_NAMES[state.design.length].toLocaleLowerCase("es")}`,
    `Tonos: ${colors}`,
    `Acabado: ${FINISHES.find((finish) => finish.id === state.design.finish)?.label || "Brillante"}`,
    `Francés: ${FRENCH_NAMES[state.design.french] || "Sin definir"}`,
    `Detalles: ${selectedDecorations.length ? selectedDecorations.join(", ") : "por definir"}`
  ];
  const nailVariations = getNailVariationLines();
  if (nailVariations.length) parts.push(`Ajustes por uña: ${nailVariations.join("; ")}`);
  summary.textContent = `Tu idea: ${parts.join(" · ")}`;
}

function getDesignColors() {
  return [...new Set([
    ...state.design.colors,
    ...state.design.nailStyles.map((style) => style.color).filter(Boolean)
  ])];
}

function getNailVariationLines() {
  return state.design.nailStyles.flatMap((style, index) => {
    const design = getNailDesign(index);
    const parts = [];
    if (style.shape) parts.push(FORM_NAMES[design.shape]);
    if (style.length) parts.push(LENGTH_NAMES[design.length]);
    if (style.color) parts.push(SWATCHES.find((swatch) => swatch.value === design.color)?.name || design.color);
    if (style.finish) parts.push(FINISHES.find((finish) => finish.id === design.finish)?.label || design.finish);
    if (Object.hasOwn(style, "french")) parts.push(FRENCH_NAMES[design.french] || "Sin francés");
    if (Array.isArray(style.decorations)) {
      const details = DECORATIONS.filter((decoration) => design.decorations.includes(decoration.id)).map((item) => item.label);
      parts.push(details.length ? details.join(", ") : "sin detalles");
    }
    return parts.length ? [`${NAIL_NAMES[index]}: ${parts.join(" · ")}`] : [];
  });
}

function connectNavigation() {
  const toggle = byId("nav-toggle");
  const navigation = byId("primary-navigation");
  toggle.addEventListener("click", () => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!isOpen));
    navigation.classList.toggle("is-open", !isOpen);
    toggle.querySelector(".visually-hidden").textContent = isOpen ? "Abrir menú" : "Cerrar menú";
  });
  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      toggle.setAttribute("aria-expanded", "false");
      navigation.classList.remove("is-open");
      toggle.querySelector(".visually-hidden").textContent = "Abrir menú";
    }
  });

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-booking-open]");
    if (!trigger) return;
    event.preventDefault();
    const serviceId = trigger.dataset.serviceId || "";
    openBooking({ serviceId, fromDesign: trigger.hasAttribute("data-design-booking") });
  });
}

function configureBooking() {
  const phone = String(state.config.brand.whatsappNumber || "").replace(/\D/g, "");
  const whatsappButton = byId("send-whatsapp");
  const channelStatus = byId("booking-channel-status");
  whatsappButton.hidden = phone.length < 7;
  state.whatsappPhone = phone;
  channelStatus.textContent = phone.length >= 7
    ? "Se abrirá WhatsApp con tu solicitud lista. Revísala y envíala; Flori te responderá para confirmar."
    : "Copia tu solicitud y envíasela a Flori por mensaje. Ella te confirmará fecha, precio y disponibilidad.";
  byId("copy-request").classList.toggle("button-pearl", phone.length < 7);

  const timeSelect = byId("booking-time");
  timeSelect.replaceChildren();
  const placeholder = makeElement("option", "", "Selecciona un horario");
  placeholder.value = "";
  placeholder.disabled = true;
  placeholder.selected = true;
  timeSelect.append(placeholder);
  state.config.booking.preferredTimes.forEach((time) => {
    const option = makeElement("option", "", time.label);
    option.value = time.id;
    timeSelect.append(option);
  });

  byId("booking-people").max = String(state.config.booking.partySizeLimit);
  const localToday = new Date();
  localToday.setMinutes(localToday.getMinutes() - localToday.getTimezoneOffset());
  byId("booking-date").min = localToday.toISOString().slice(0, 10);

  const availability = state.config.availability;
  const availabilityNote = byId("availability-note");
  if (availability.enabled && availability.hours.length) {
    const hours = availability.hours.map((entry) => {
      if (typeof entry === "string") return entry;
      return [entry.day, entry.from && entry.to ? `${entry.from}–${entry.to}` : ""].filter(Boolean).join(": ");
    }).join(" · ");
    availabilityNote.textContent = `Horario orientativo publicado: ${hours}. La fecha y la visita requieren confirmación profesional.`;
  } else if (availability.note) {
    availabilityNote.textContent = `${availability.note} La fecha y la visita requieren confirmación profesional.`;
  }
}

function openBooking({ serviceId = "", fromDesign = false, inspiration = null } = {}) {
  const dialog = byId("solicitud");
  if (serviceId) state.booking.serviceIds.add(serviceId);
  if (inspiration) state.booking.galleryReference = inspiration;
  if (fromDesign) {
    syncDesignToBooking();
    state.booking.galleryReference = null;
  }
  renderBookingServices();
  updateBookingDesignSummary();
  byId("booking-people").value = String(state.booking.people || 1);
  setStatus(byId("booking-service-error"), "");
  if (!dialog.open) dialog.showModal();
  showBookingStep(1);
}

function syncDesignToBooking() {
  byId("booking-shape").value = state.design.shape;
  byId("booking-length").value = state.design.length;
}

function connectBooking() {
  const dialog = byId("solicitud");
  byId("booking-form").addEventListener("submit", (event) => event.preventDefault());
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => dialog.close());
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  byId("booking-back").addEventListener("click", () => showBookingStep(state.step - 1));
  byId("booking-next").addEventListener("click", () => {
    if (!validateBookingStep(state.step)) return;
    if (state.step === 5) renderBookingReview();
    showBookingStep(state.step + 1);
  });

  byId("booking-people").addEventListener("change", (event) => {
    state.booking.people = Number(event.target.value) || 1;
  });
  byId("booking-inspiration").addEventListener("change", onInspirationSelected);
  byId("send-whatsapp").addEventListener("click", sendBookingToWhatsApp);
  byId("copy-request").addEventListener("click", copyBookingSummary);
}

function showBookingStep(step) {
  const nextStep = Math.min(6, Math.max(1, step));
  state.step = nextStep;
  document.querySelectorAll(".booking-step").forEach((section) => {
    section.hidden = Number(section.dataset.step) !== nextStep;
  });
  const label = byId("booking-step-label");
  label.textContent = `Paso ${nextStep} de 6`;
  const progress = byId("booking-progress-fill");
  progress.style.transform = `scaleX(${nextStep / 6})`;
  byId("booking-progress").setAttribute("aria-valuenow", String(nextStep));

  const backButton = byId("booking-back");
  const nextButton = byId("booking-next");
  backButton.hidden = nextStep === 1;
  nextButton.hidden = nextStep === 6;
  const title = byId(`step-title-${nextStep}`);
  if (title) title.focus({ preventScroll: true });

  if (nextStep === 6) {
    setStatus(byId("booking-send-status"), "");
    byId("request-copy-text").hidden = true;
    byId("copy-request").hidden = false;
  }
}

function validateBookingStep(step) {
  if (step === 1) {
    const people = Number(byId("booking-people").value);
    const hasConsultation = state.booking.serviceIds.size > 0 || state.booking.partyInquiry !== null;
    if (!hasConsultation) {
      setStatus(byId("booking-service-error"), "Elige al menos una categoría para consultar.");
      return false;
    }
    if (!Number.isInteger(people) || people < 1 || people > state.config.booking.partySizeLimit) {
      byId("booking-people").reportValidity();
      return false;
    }
    state.booking.people = people;
    setStatus(byId("booking-service-error"), "");
  }

  if (step === 3) {
    const file = byId("booking-inspiration").files[0];
    if (file && (!INSPIRATION_IMAGE_TYPES.includes(file.type) || file.size > state.config.booking.inspirationImageMaxBytes)) {
      setStatus(byId("booking-file-error"), "Elige una imagen válida de hasta 8 MB, o continúa sin adjuntarla.", true);
      return false;
    }
    setStatus(byId("booking-file-error"), "");
  }

  if (step === 4) {
    const dateInput = byId("booking-date");
    if (!dateInput.value || dateInput.value < dateInput.min) {
      setStatus(byId("booking-send-status"), "");
      dateInput.setCustomValidity("Elige hoy o una fecha posterior como preferencia.");
      dateInput.reportValidity();
      dateInput.setCustomValidity("");
      return false;
    }
    if (!byId("booking-time").value) {
      byId("booking-time").reportValidity();
      return false;
    }
    if (!byId("booking-neighborhood").value.trim()) {
      byId("booking-neighborhood").reportValidity();
      return false;
    }
  }

  if (step === 5) {
    const name = byId("booking-name");
    const phone = byId("booking-phone");
    const email = byId("booking-email");
    if (!name.value.trim()) {
      name.reportValidity();
      return false;
    }
    if (phone.value.replace(/\D/g, "").length < 7) {
      phone.setCustomValidity("Incluye al menos siete dígitos para que la profesional pueda responderte.");
      phone.reportValidity();
      phone.setCustomValidity("");
      return false;
    }
    if (email.value && !email.checkValidity()) {
      email.reportValidity();
      return false;
    }
  }

  return true;
}

function onInspirationSelected(event) {
  const file = event.target.files[0] || null;
  const preview = byId("inspiration-preview");
  preview.replaceChildren();
  state.booking.galleryReference = null;

  if (!file) {
    state.booking.file = null;
    if (state.booking.fileUrl) URL.revokeObjectURL(state.booking.fileUrl);
    state.booking.fileUrl = "";
    preview.hidden = true;
    return;
  }

  if (!INSPIRATION_IMAGE_TYPES.includes(file.type) || file.size > state.config.booking.inspirationImageMaxBytes) {
    state.booking.file = null;
    event.target.value = "";
    preview.hidden = true;
    setStatus(byId("booking-file-error"), "Elige una imagen válida de hasta 8 MB.", true);
    return;
  }

  state.booking.file = file;
  if (state.booking.fileUrl) URL.revokeObjectURL(state.booking.fileUrl);
  state.booking.fileUrl = URL.createObjectURL(file);
  const image = makeElement("img");
  image.src = state.booking.fileUrl;
  image.alt = "Vista previa local de la imagen de inspiración";
  const name = makeElement("span", "", `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`);
  preview.append(image, name);
  preview.hidden = false;
  setStatus(byId("booking-file-error"), "");
}

function getSelectedServices() {
  return state.services.filter((service) => state.booking.serviceIds.has(service.id));
}

function formatDisplayDate(value) {
  if (!value) return "Sin indicar";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("es", {
    dateStyle: "long"
  }).format(date);
}

function resolveTravelRate() {
  const rates = state.config.pricing.additionalRates.travel || {};
  const neighborhood = normalizeText(byId("booking-neighborhood").value);
  const municipality = normalizeText(byId("booking-municipality").value);
  const postalCode = normalizeText(byId("booking-postal").value);
  const areaKeys = Object.keys(rates);
  const match = areaKeys.find((key) => {
    const normalized = normalizeText(key);
    return [neighborhood, municipality, postalCode].some((value) => value && value === normalized);
  });
  if (match) return rates[match];
  if (Object.hasOwn(rates, "default")) return rates.default;
  return null;
}

function calculateEstimate() {
  const selectedServices = getSelectedServices();
  const people = Number(byId("booking-people").value) || state.booking.people || 1;
  const currency = state.config.pricing.currency;
  const rates = state.config.pricing.additionalRates;
  if (!selectedServices.length || !/^[A-Z]{3}$/.test(currency)) return null;
  if (selectedServices.some((service) => !Number.isFinite(service.price) || service.price < 0)) return null;

  const lengthRate = rates.length?.[state.design.length];
  const decoration = byId("booking-decoration-level").value || "sin-definir";
  const decorationRate = rates.decoration?.[decoration];
  const travelRate = resolveTravelRate();
  if (![lengthRate, decorationRate, travelRate].every((value) => Number.isFinite(value) && value >= 0)) return null;

  const serviceTotal = selectedServices.reduce((total, service) => total + service.price * people, 0);
  const extrasTotal = (lengthRate + decorationRate) * people + travelRate;
  return {
    amount: serviceTotal + extrasTotal,
    currency
  };
}

function renderBookingReview() {
  const review = byId("booking-review");
  review.replaceChildren();
  const selectedNames = getSelectedServices().map((service) => service.name);
  const timeLabel = state.config.booking.preferredTimes.find((time) => time.id === byId("booking-time").value)?.label || "Sin indicar";
  const colorNames = getDesignColors().map((color) => SWATCHES.find((swatch) => swatch.value === color)?.name || color);
  const decorationNames = DECORATIONS
    .filter((decoration) => state.design.decorations.includes(decoration.id))
    .map((decoration) => decoration.label);
  const fileName = state.booking.file?.name || (state.booking.galleryReference ? state.booking.galleryReference.title : "Sin imagen");
  const estimate = calculateEstimate();

  const rows = [
    ["Servicio(s)", selectedNames.length ? selectedNames.join(", ") : "Solicitud de Beauty Party"],
    ["Personas", String(Number(byId("booking-people").value) || 1)],
    ["Forma y longitud", `${FORM_NAMES[state.design.shape]} · ${LENGTH_NAMES[state.design.length]}`],
    ["Colores y acabado", `${colorNames.join(", ")} · ${FINISHES.find((finish) => finish.id === state.design.finish)?.label || "Brillante"}`],
    ["Decoración", `${DECORATION_LEVEL_NAMES[byId("booking-decoration-level").value] || "Por definir"}${decorationNames.length ? ` · ${decorationNames.join(", ")}` : ""}${state.design.french ? ` · ${FRENCH_NAMES[state.design.french]}` : ""}`],
    ["Referencia", fileName],
    ["Fecha preferida", formatDisplayDate(byId("booking-date").value)],
    ["Horario preferido", [timeLabel, byId("booking-time-note").value.trim()].filter(Boolean).join(" · ")],
    ["Zona", [byId("booking-neighborhood").value, byId("booking-municipality").value, byId("booking-postal").value].filter(Boolean).join(", ")],
    ["Contacto", `${byId("booking-name").value.trim()} · ${byId("booking-phone").value.trim()}${byId("booking-email").value.trim() ? ` · ${byId("booking-email").value.trim()}` : ""}`]
  ];
  if (state.booking.partyInquiry) {
    rows.splice(1, 0, ["Beauty Party", `${state.booking.partyInquiry.occasion} · ${state.booking.partyInquiry.people} personas`]);
  }
  const nailVariations = getNailVariationLines();
  if (nailVariations.length) rows.splice(5, 0, ["Ajustes por uña", nailVariations.join("; ")]);
  if (state.design.notes.trim()) rows.push(["Idea", state.design.notes.trim()]);
  if (byId("booking-variations").value.trim()) rows.push(["Variaciones", byId("booking-variations").value.trim()]);
  if (byId("booking-address-notes").value.trim()) rows.push(["Indicaciones", byId("booking-address-notes").value.trim()]);
  if (byId("booking-contact-note").value.trim()) rows.push(["Nota", byId("booking-contact-note").value.trim()]);
  rows.push(["Precio", estimate ? `Estimación orientativa: ${formatCurrency(estimate.amount, estimate.currency)}` : "Te lo confirma Flori al revisar tu idea"]);

  rows.forEach(([label, value]) => {
    const row = makeElement("dl", "review-row");
    row.append(makeElement("dt", "", label), makeElement("dd", "", value));
    review.append(row);
  });
  byId("request-copy-text").value = buildRequestMessage();
}

function formatCurrency(amount, currency) {
  try {
    return new Intl.NumberFormat("es", { style: "currency", currency }).format(amount);
  } catch (error) {
    console.error("No se pudo formatear el importe configurado.", error);
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function buildRequestMessage() {
  const selectedNames = getSelectedServices().map((service) => service.name);
  const timeLabel = state.config.booking.preferredTimes.find((time) => time.id === byId("booking-time").value)?.label || "Sin indicar";
  const colorNames = getDesignColors().map((color) => SWATCHES.find((swatch) => swatch.value === color)?.name || color);
  const decorationNames = DECORATIONS
    .filter((decoration) => state.design.decorations.includes(decoration.id))
    .map((decoration) => decoration.label);
  const estimate = calculateEstimate();
  const reference = state.booking.file
    ? `${state.booking.file.name} (la adjuntaré manualmente)`
    : state.booking.galleryReference
      ? `${state.booking.galleryReference.title} (referencia de la web; la compartiré manualmente)`
      : "No adjunta";
  const lines = [
    `Hola, soy ${byId("booking-name").value.trim()}. Quiero consultar una solicitud de Flori Nails.`,
    "",
    `Servicio(s) de interés: ${selectedNames.length ? selectedNames.join(", ") : "Beauty Party"}`,
    `Personas en el domicilio: ${byId("booking-people").value || 1}`,
    `Forma y longitud: ${FORM_NAMES[state.design.shape]} · ${LENGTH_NAMES[state.design.length]}`,
    `Colores: ${colorNames.join(", ")}`,
    `Acabado: ${FINISHES.find((finish) => finish.id === state.design.finish)?.label || "Brillante"}`,
    `Nivel de decoración: ${DECORATION_LEVEL_NAMES[byId("booking-decoration-level").value] || "Por definir"}`,
    `Detalles: ${decorationNames.join(", ") || "Por definir"}${state.design.french ? ` · ${FRENCH_NAMES[state.design.french]}` : ""}`,
    `Fecha preferida: ${formatDisplayDate(byId("booking-date").value)}`,
    `Horario preferido: ${[timeLabel, byId("booking-time-note").value.trim()].filter(Boolean).join(" · ")}`,
    `Zona: ${[byId("booking-neighborhood").value, byId("booking-municipality").value, byId("booking-postal").value].filter(Boolean).join(", ")}`,
    `Teléfono: ${byId("booking-phone").value.trim()}`,
    `Correo: ${byId("booking-email").value.trim() || "No indicado"}`,
    `Imagen de inspiración: ${reference}`,
    `Precio: ${estimate ? `estimación no vinculante ${formatCurrency(estimate.amount, estimate.currency)}` : "por cotizar"}`,
    `Notas: ${[state.design.notes, byId("booking-variations").value, byId("booking-address-notes").value, byId("booking-contact-note").value].map((value) => value.trim()).filter(Boolean).join(" | ") || "Ninguna"}`,
    "",
    "Entiendo que esta solicitud no confirma una cita; espero la respuesta de la profesional para revisar disponibilidad, cobertura y precio."
  ];
  const nailVariations = getNailVariationLines();
  if (nailVariations.length) {
    lines.splice(9, 0, `Ajustes por uña: ${nailVariations.join("; ")}`);
  }
  if (state.booking.partyInquiry) {
    lines.splice(3, 0, `Beauty Party: ${state.booking.partyInquiry.occasion} · ${state.booking.partyInquiry.people} personas`);
  }
  return lines.join("\n");
}

function sendBookingToWhatsApp() {
  if (!state.whatsappPhone || state.whatsappPhone.length < 7) {
    setStatus(byId("booking-send-status"), "Copia tu solicitud y envíasela a Flori por mensaje.");
    return;
  }
  const text = encodeURIComponent(buildRequestMessage());
  const url = `https://wa.me/${state.whatsappPhone}?text=${text}`;
  window.open(url, "_blank", "noopener,noreferrer");
  setStatus(byId("booking-send-status"), "Abriendo WhatsApp… Si no se abre, copia la solicitud y pégala en el chat.");
}

async function copyBookingSummary() {
  const text = buildRequestMessage();
  const fallback = byId("request-copy-text");
  try {
    if (!navigator.clipboard?.writeText) throw new Error("El navegador no ofrece acceso al portapapeles.");
    await navigator.clipboard.writeText(text);
    setStatus(byId("booking-send-status"), "Solicitud copiada. Pégala en tu chat con Flori Nails.");
  } catch (error) {
    console.error("No se pudo copiar automáticamente el resumen.", error);
    fallback.value = text;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    setStatus(byId("booking-send-status"), "Tu solicitud está seleccionada abajo para que la copies.");
  }
}

function configureCoverage() {
  if (!state.config.coverage?.enabled) {
    byId("coverage-form").hidden = true;
    return;
  }
  const areaInput = byId("coverage-area");
  const kindSelect = byId("coverage-kind");
  const updateAreaHint = () => {
    const type = kindSelect.value;
    const hints = {
      neighborhood: ["Escribe tu colonia", "address-level3", "text"],
      municipality: ["Escribe tu municipio", "address-level2", "text"],
      postalCode: ["Escribe tu código postal", "postal-code", "numeric"]
    };
    const [placeholder, autocomplete, inputmode] = hints[type] || hints.neighborhood;
    areaInput.placeholder = placeholder;
    areaInput.autocomplete = autocomplete;
    areaInput.inputMode = inputmode;
  };
  updateAreaHint();
  kindSelect.addEventListener("change", updateAreaHint);
}

function connectCoverage() {
  byId("coverage-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const area = byId("coverage-area").value.trim();
    if (!area) {
      byId("coverage-area").reportValidity();
      return;
    }

    const result = byId("coverage-result");
    const coverage = state.config.coverage;
    const kind = byId("coverage-kind").value;
    const kindLabels = {
      neighborhood: "colonia",
      municipality: "municipio",
      postalCode: "código postal"
    };
    const kindLabel = kindLabels[kind] || "zona";
    if (!coverage.enabled) {
      result.textContent = `Indica ${area} en tu solicitud y Flori te confirmará la visita.`;
      return;
    }

    const match = coverage.areas.find((entry) =>
      entry.kind === kind && normalizeText(entry.value) === normalizeText(area)
    );
    if (match?.covered === true) {
      result.textContent = `El ${kindLabel} ${area} aparece en la lista de zonas de consulta. La visita debe ser confirmada por la profesional.`;
    } else if (match?.covered === false) {
      result.textContent = `El ${kindLabel} ${area} figura como zona no cubierta en la lista actual. Consulta con Flori Nails si tienes dudas.`;
    } else if (coverage.isExhaustive) {
      result.textContent = `El ${kindLabel} ${area} no aparece como zona cubierta en la lista publicada. Contacta a Flori Nails antes de continuar.`;
    } else {
      result.textContent = `El ${kindLabel} ${area} aún no aparece en la lista publicada. La profesional deberá revisar la cobertura.`;
    }
  });
}

function configureBeautyParty() {
  const party = state.config.beautyParty;
  const section = byId("beauty-party");
  if (!party.enabled) return;
  section.hidden = false;
  const occasionSelect = byId("party-occasion");
  occasionSelect.replaceChildren();
  party.occasions.forEach((occasion) => {
    const option = makeElement("option", "", occasion);
    option.value = occasion;
    occasionSelect.append(option);
  });
  const peopleInput = byId("party-people");
  if (Number.isInteger(party.maximumPeople) && party.maximumPeople >= 2) {
    peopleInput.max = String(party.maximumPeople);
  }
}

function configurePressOn() {
  const pressOn = state.config.pressOn;
  const catalog = byId("press-on-catalog");
  catalog.replaceChildren();

  if (!pressOn.enabled) {
    byId("press-on").hidden = true;
    return;
  }

  const items = pressOn.catalog.filter((item) => item.active);
  if (!items.length) {
    catalog.append(makeElement("p", "press-on-status", "Pregunta por los modelos disponibles."));
  } else {
    const list = makeElement("div", "press-on-product-list");
    items.forEach((item) => {
      const card = makeElement("article", "press-on-product");
      if (item.image) {
        const image = makeElement("img");
        image.src = item.image;
        image.alt = item.alt || `Diseño press-on: ${item.name}`;
        image.loading = "lazy";
        card.append(image);
      }
      const details = makeElement("div");
      details.append(
        makeElement("h3", "", item.name),
        makeElement("p", "", item.description || "Consulta los detalles con Flori Nails.")
      );
      if (Array.isArray(item.sizes) && item.sizes.length) {
        details.append(makeElement("p", "press-on-product-sizes", `Medidas: ${item.sizes.join(", ")}`));
      }
      details.append(makeElement("span", "press-on-product-price", formatPrice(item.price)));
      card.append(details);
      list.append(card);
    });
    catalog.append(list);
  }

  if (Array.isArray(pressOn.sizes) && pressOn.sizes.length) {
    catalog.append(makeElement("p", "press-on-status", `Medidas disponibles: ${pressOn.sizes.join(", ")}`));
  } else {
    catalog.append(makeElement("p", "press-on-status", "Te ayudamos a encontrar tu medida."));
  }
}

function configurePolicies() {
  const policyMap = {
    appointment: "appointment-policy-copy",
    cancellation: "cancellation-policy-copy",
    payment: "payment-policy-copy"
  };
  Object.entries(policyMap).forEach(([key, id]) => {
    const value = state.config.policies[key];
    if (typeof value === "string" && value.trim()) byId(id).textContent = value.trim();
  });
}

function connectParty() {
  const form = byId("party-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const people = Number(byId("party-people").value);
    const maximum = Number(state.config.beautyParty.maximumPeople);
    if (!Number.isInteger(people) || people < 2 || (maximum >= 2 && people > maximum)) {
      byId("party-people").reportValidity();
      return;
    }
    state.booking.partyInquiry = {
      occasion: byId("party-occasion").value,
      people
    };
    state.booking.people = people;
    byId("booking-people").value = String(people);
    setStatus(byId("party-message"), "Prepara tu consulta y añade los servicios que le interesan al grupo.");
    openBooking();
  });
}

function configureSocialLinks() {
  const container = byId("social-links");
  const contactContainer = byId("contact-links");
  container.replaceChildren();
  contactContainer.replaceChildren();
  const links = [
    ...state.config.brand.socialLinks,
    ...(state.config.brand.instagramUrl ? [{ label: "Instagram", url: state.config.brand.instagramUrl }] : [])
  ];
  links.forEach((link) => {
    const url = safeExternalUrl(link.url);
    if (!url) return;
    const anchor = makeElement("a", "", link.label);
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    container.append(anchor);
  });

  const phone = String(state.config.brand.whatsappNumber || "").replace(/\D/g, "");
  if (phone.length >= 7) {
    const whatsapp = makeElement("a", "", "WhatsApp");
    whatsapp.href = `https://wa.me/${phone}`;
    whatsapp.target = "_blank";
    whatsapp.rel = "noopener noreferrer";
    contactContainer.append(whatsapp);
  }
  const email = String(state.config.brand.email || "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const emailLink = makeElement("a", "", "Correo");
    emailLink.href = `mailto:${email}`;
    contactContainer.append(emailLink);
  }
  contactContainer.hidden = !contactContainer.childElementCount;
  container.hidden = !container.childElementCount;
}

function configureMetadata() {
  const url = safeExternalUrl(state.config.brand.websiteUrl);
  if (!url) return;
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = makeElement("link");
    canonical.rel = "canonical";
    document.head.append(canonical);
  }
  canonical.href = url;
  const socialImage = document.querySelector('meta[property="og:image"]');
  if (socialImage) socialImage.content = new URL(state.config.brand.cover, url).href;
}

function connectGallery() {
  const dialog = byId("gallery-dialog");
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-gallery-id]");
    if (!button) return;
    const item = state.gallery.find((galleryItem) => galleryItem.id === button.dataset.galleryId);
    if (!item) return;
    state.activeGalleryItem = item;
    openGalleryItem(item);
  });

  document.querySelectorAll("[data-close-gallery]").forEach((button) => {
    button.addEventListener("click", () => dialog.close());
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  byId("gallery-booking-button").addEventListener("click", () => {
    const reference = state.activeGalleryItem;
    dialog.close();
    openBooking({ inspiration: reference });
  });
}

function openGalleryItem(item) {
  const dialog = byId("gallery-dialog");
  const image = byId("gallery-dialog-image");
  image.src = item.image;
  image.alt = item.alt;
  byId("gallery-dialog-title").textContent = item.title;
  const angles = byId("gallery-angle-list");
  angles.replaceChildren();
  const angleNote = byId("gallery-angle-note");
  const itemAngles = Array.isArray(item.angles) ? item.angles : [];
  if (!itemAngles.length) {
    angleNote.textContent = "";
  } else {
    angleNote.textContent = "Otras vistas de este trabajo.";
    itemAngles.forEach((angle, index) => {
      const path = typeof angle === "string" ? angle : angle.image;
      const alt = typeof angle === "string" ? `${item.title}, vista ${index + 2}` : angle.alt;
      const button = makeElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `Ver otra toma de ${item.title}`);
      const thumbnail = makeElement("img");
      thumbnail.src = path;
      thumbnail.alt = alt;
      button.append(thumbnail);
      button.addEventListener("click", () => {
        image.src = path;
        image.alt = alt;
      });
      angles.append(button);
    });
  }
  if (!dialogIsOpen("gallery-dialog")) dialog.showModal();
}

function dialogIsOpen(id) {
  return byId(id).open;
}

function start() {
  Promise.all([
    loadJson("data/config.json"),
    loadJson("data/services.json"),
    loadJson("data/gallery.json")
  ])
    .then(([config, services, gallery]) => {
      initializePage({ config, services, gallery });
    })
    .catch(reportLoadError);
}

start();
