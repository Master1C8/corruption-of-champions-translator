import { TextSession } from "./text-session.mjs";

const status = document.getElementById("status");
const statusMessage = document.getElementById("status-message");
const retry = document.getElementById("retry-load");
retry.addEventListener("click", () => location.reload());
const mirror = document.getElementById("text-fields");
const mirroredFields = new Map();
let generation = 0;
let ready = false;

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
  const bridge = new TextSession({
    snapshot: () => api.callExternalInterface("vnrevivalTextSnapshot"),
    write: payload => api.callExternalInterface("vnrevivalTextWrite", payload)
  });

  new MutationObserver(records => {
    const elements = new Set(records.filter(record => record.type === "characterData")
      .map(record => record.target.parentElement));
    for (const element of elements) {
      const original = element?.source;
      if (!original || element.parentElement !== mirror) continue;
      const text = element.textContent;
      const html = text === original.text ? original.html
        : original.html == null ? null : (element.rebuildHtml?.() ?? encodeText(text));
      const device_font = original.device_font || (text !== original.text && /[^\x00-\x7f]/.test(text));
      bridge.apply(generation, original.id, { ...original, text, html, device_font });
    }
  }).observe(mirror, { subtree: true, characterData: true });

  const movie = await fetch("/movie.swf");
  if (!movie.ok) throw new Error(await movie.text() || "Could not load the verified game from Fenoxo.");
  await api.load({
    data: new Uint8Array(await movie.arrayBuffer()),
    swfFileName: "movie.swf",
    autoplay: "on",
    allowScriptAccess: false,
    allowNetworking: "internal",
    splashScreen: false
  });
  const timer = setInterval(() => {
    if (!player.isConnected) {
      clearInterval(timer);
      return;
    }
    const scene = bridge.poll();
    if (!scene?.fields.length && !ready) return;
    if (scene) updateMirror(scene);
    ready = true;
    status.hidden = true;
  }, 100);
  setTimeout(() => {
    if (!ready) {
      statusMessage.textContent = "The game did not expose any supported text fields.";
      retry.hidden = false;
    }
  }, 15000);
}

start().catch(error => {
  statusMessage.textContent = error.message || "The game failed to start.";
  retry.hidden = false;
});
