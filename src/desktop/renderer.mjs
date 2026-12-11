import { TextSession } from "./text-session.mjs";

const status = document.getElementById("status");
const statusMessage = document.getElementById("status-message");
const retry = document.getElementById("retry-load");
const canvasRetry = "coc1-retry-with-canvas";
const useCanvas = sessionStorage.getItem(canvasRetry) === "true";
let retryWithCanvas = false;
let startupTimer;
retry.addEventListener("click", () => {
  if (retryWithCanvas) sessionStorage.setItem(canvasRetry, "true");
  location.reload();
});
const mirror = document.getElementById("text-fields");
const translationLayer = document.getElementById("translated-text");
const sceneLayer = document.getElementById("translated-scene");
const mirroredFields = new Map();
let generation = 0;
let ready = false;

function showStartupError(message, rendererError = false) {
  clearTimeout(startupTimer);
  statusMessage.textContent = message;
  retryWithCanvas = rendererError && !useCanvas;
  retry.textContent = retryWithCanvas ? "Retry with compatibility renderer" : "Retry";
  retry.hidden = false;
}

// Use Flash markup for restoration. New text is escaped before passing it to Flash.
function encodeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/\r\n|\r|\n/g, "<br>");
}

function mirrorField(field) {
  const element = document.createElement("div");
  element.dataset.flashKind = field.kind;
  element.source = field;

  if (field.html != null) {
    const template = document.createElement("template");
    template.innerHTML = field.html;
    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
    const htmlNodes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) htmlNodes.push(node);
    // Match SWF text semantics before reusing the original markup structure.
    if (htmlNodes.map(node => node.data).join("") === field.text) {
      const mirrorNodes = htmlNodes.map(node => document.createTextNode(node.data));
      element.append(...mirrorNodes);
      element.rebuildHtml = () => {
        for (const [index, node] of htmlNodes.entries()) node.data = mirrorNodes[index].data;
        return template.innerHTML;
      };
      return element;
    }
  }

  element.textContent = field.text;
  return element;
}

function updateMirror(scene) {
  if (generation !== scene.generation) {
    generation = scene.generation;
    mirroredFields.clear();
    mirror.replaceChildren();
  }
  const currentIds = new Set(scene.fields.map(field => field.id));
  for (const [id, element] of mirroredFields) {
    if (!currentIds.has(id)) {
      element.remove();
      mirroredFields.delete(id);
    }
  }
  for (const field of scene.fields) {
    const previous = mirroredFields.get(field.id);
    if (previous?.source === field) continue;
    const element = mirrorField(field);
    if (previous) previous.replaceWith(element);
    else mirror.append(element);
    mirroredFields.set(field.id, element);
  }
}

async function start() {
  const ruffle = window.RufflePlayer?.newest();
  if (!ruffle) throw new Error("The desktop build is missing its Ruffle player.");
  const player = ruffle.createPlayer();
  document.getElementById("player").append(player);
  const api = player.ruffle();
  const snapshot = () => api.callExternalInterface("vnrevivalTextSnapshot");
  const present = (field, hidden) => api.callExternalInterface("vnrevivalTextPresentation", field.id, field.text, hidden);
  const overlays = new Map();
  const overlayLayouts = new WeakMap();
  let sceneClip = "";
  const bridge = new TextSession({
    snapshot,
    write: payload => api.callExternalInterface("vnrevivalTextWrite", payload)
  });

  player.addEventListener("wheel", event => {
    for (const overlay of overlays.values()) {
      if (overlay.dataset.kind !== "story") continue;
      const rect = overlay.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) continue;
      overlay.scrollBy(0, event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1));
      event.preventDefault();
      event.stopPropagation();
      break;
    }
  }, { capture: true, passive: false });

  function removeOverlay(id) {
    overlays.get(id)?.remove();
    overlays.delete(id);
  }

  function clipBehindTooltip(fields) {
    const bounds = fields.find(field => field.kind === "tooltip" && field.occlusion)?.occlusion;
    let clip = "";
    if (bounds) {
      const [x, y, width, height] = bounds;
      const { width: sceneWidth, height: sceneHeight } = sceneLayer.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const left = Math.floor(Math.max(0, x) * sceneWidth * scale) / scale;
      const top = Math.floor(Math.max(0, y) * sceneHeight * scale) / scale;
      const right = Math.ceil(Math.min(1, x + width) * sceneWidth * scale) / scale;
      const bottom = Math.ceil(Math.min(1, y + height) * sceneHeight * scale) / scale;
      if (right > left && bottom > top) {
        // Separate contours avoid a shared diagonal edge when cutting out the popup.
        const outside = `M 0 0 H ${sceneWidth} V ${sceneHeight} H 0 Z`;
        const popup = `M ${left} ${top} H ${right} V ${bottom} H ${left} Z`;
        clip = `path(evenodd, "${outside} ${popup}")`;
      }
    }
    if (sceneClip !== clip) {
      sceneLayer.style.clipPath = clip;
      sceneClip = clip;
    }
  }

  function placeOverlay(element, [left, top, width, height, fontSize]) {
    const pixels = Math.max(1, fontSize * translationLayer.clientHeight);
    const layout = [left, top, width, height, pixels, translationLayer.clientWidth, element.lang].join(",");
    if (overlayLayouts.get(element) === layout) return;
    overlayLayouts.set(element, layout);
    element.style.left = `${left * 100}%`;
    element.style.top = `${top * 100}%`;
    element.style.width = `${width * 100}%`;
    element.style.height = `${height * 100}%`;
    element.style.fontSize = `${pixels}px`;
    if (element.dataset.kind !== "story") {
      const fit = Math.min(1, element.clientWidth / Math.max(1, element.scrollWidth),
        element.clientHeight / Math.max(1, element.scrollHeight));
      if (fit < 1) element.style.fontSize = `${Math.max(1, pixels * fit)}px`;
    }
  }

  new MutationObserver(records => {
    const elements = new Set(records.filter(record => record.type === "characterData")
      .map(record => record.target.parentElement));
    for (const element of elements) {
      const original = element?.source;
      if (!original || element.parentElement !== mirror) continue;
      const text = element.textContent;
      const language = element.dataset.vnrevivalLanguage;
      const core = window.VNRevivalTranslationCore;
      if (text !== original.text && language && language !== "en") {
        const field = bridge.currentField(generation, original.id);
        if (!field?.geometry || !present(field, true)) continue;
        let overlay = overlays.get(field.id);
        if (!overlay) {
          overlay = document.createElement("div");
          overlay.className = "translated-field";
          overlay.dataset.kind = field.kind;
          (field.kind === "tooltip" ? translationLayer : sceneLayer).append(overlay);
          overlays.set(field.id, overlay);
        }
        if (overlay.lang !== language) {
          overlay.lang = language;
          overlay.dir = core.isRtlLanguage(language) ? "rtl" : "ltr";
          overlay.style.fontFamily = core.fontFallbacks(language).map(font =>
            font === "sans-serif" ? font : JSON.stringify(font)).join(", ");
          overlay.style.lineHeight = core.isTallScriptLanguage(language) ? "1.35" : "1.25";
          overlayLayouts.delete(overlay);
        }
        if (overlay.textContent !== text) {
          overlay.textContent = text;
          overlayLayouts.delete(overlay);
        }
        placeOverlay(overlay, field.geometry);
        continue;
      }
      if (overlays.has(original.id)) {
        const field = bridge.currentField(generation, original.id);
        if (field) present(field, false);
        removeOverlay(original.id);
      }
      const html = text === original.text ? original.html
        : original.html == null ? null : (element.rebuildHtml?.() ?? encodeText(text));
      const device_font = original.device_font || (text !== original.text && /[^\x00-\x7f]/.test(text));
      bridge.apply(generation, original.id, { ...original, text, html, device_font });
    }
  }).observe(mirror, { subtree: true, characterData: true });

  const movie = await fetch("/movie.swf", { signal: AbortSignal.timeout(105_000) });
  if (!movie.ok) throw new Error(await movie.text() || "Could not load the game from Fenoxo.");
  const candidate = movie.headers.get("X-CoC1-Candidate");
  const canRollBack = movie.headers.has("X-CoC1-Can-Roll-Back");
  let failed = false;
  function failStartup(message) {
    if (ready || failed) return;
    failed = true;
    if (canRollBack) {
      statusMessage.textContent = "Restoring the last working game…";
      window.__coc1Movie.rollBack(candidate);
    } else {
      showStartupError(message, true);
    }
  }
  let data;
  try {
    data = new Uint8Array(await movie.arrayBuffer());
  } catch (error) {
    failStartup(error.message || "Could not read the game file.");
    return;
  }
  statusMessage.textContent = useCanvas ? "Starting the compatibility renderer…" : "Starting Ruffle…";
  startupTimer = setTimeout(() => failStartup("The game renderer is taking too long to start."), 45_000);
  try {
    await api.load({
      data,
      swfFileName: "movie.swf",
      autoplay: "on",
      allowScriptAccess: false,
      allowNetworking: "internal",
      splashScreen: false,
      ...(useCanvas && { preferredRenderer: "canvas" })
    });
  } catch (error) {
    failStartup(error.message || "The game renderer failed to start.");
    return;
  }
  if (failed) return;
  clearTimeout(startupTimer);
  if (retry.hidden) statusMessage.textContent = "Waiting for the game menu…";
  startupTimer = setTimeout(() => failStartup("The game did not expose its story text and controls."), 15_000);
  const timer = setInterval(() => {
    if (failed || !player.isConnected) {
      clearInterval(timer);
      return;
    }
    let fields;
    let scene;
    try {
      fields = snapshot();
      scene = bridge.poll(fields);
    } catch (error) {
      if (ready) throw error;
      failStartup(error.message || "The game did not expose any supported text fields.");
      return;
    }
    if (!ready && (!scene?.fields.some(field => field.kind === "story" && field.text.trim())
      || !scene.fields.some(field => field.kind === "control" && field.text.trim()))) return;
    if (Array.isArray(fields)) {
      clipBehindTooltip(fields);
      if (scene && scene.generation !== generation) {
        for (const id of overlays.keys()) removeOverlay(id);
      }
      const visibleIds = new Set();
      for (const field of fields) {
        visibleIds.add(field.id);
        const overlay = overlays.get(field.id);
        if (overlay && field.hidden) placeOverlay(overlay, field.geometry);
        else if (overlay) removeOverlay(field.id);
        else if (field.hidden) present(field, false);
      }
      for (const id of overlays.keys()) {
        if (!visibleIds.has(id)) removeOverlay(id);
      }
    }
    if (scene) updateMirror(scene);
    if (!ready) {
      clearTimeout(startupTimer);
      ready = true;
      status.hidden = true;
      if (candidate) window.__coc1Movie.confirm(candidate).catch(console.error);
    }
  }, 100);
}

start().catch(error => {
  showStartupError(error.name === "TimeoutError" ? "Getting the game data took too long."
    : error.message || "The game failed to start.");
});
