const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { nativeImage } = require("electron");

const player = 'document.querySelector("ruffle-player")?.ruffle()';
const snapshot = `${player}?.callExternalInterface("vnrevivalTextSnapshot")`;

async function waitFor(read, predicate, timeout = 15000, transition = "the Flash scene") {
  const end = Date.now() + timeout;
  do {
    const value = await read();
    if (predicate(value)) return value;
    await delay(100);
  } while (Date.now() < end);
  throw new Error(`Timed out waiting for ${transition}.`);
}

async function run(contents) {
  const execute = source => contents.executeJavaScript(source);
  const initial = await waitFor(() => execute(snapshot), fields => fields?.length === 2, 15000, "the initial fixture fields");
  const story = initial.find(field => field.kind === "story");
  const button = initial.find(field => field.kind === "control");
  assert.equal(story.text, "First scene");
  assert.equal(button.text, "Continue");
  assert.equal(await execute('window.__vnRevivalTranslator.gameId'), "coc1");

  const labelSelector = '[data-flash-kind="control"]';
  await waitFor(() => execute(`document.querySelector(${JSON.stringify(labelSelector)})?.firstChild?.nodeValue`),
    text => text === "Continue", 15000, "the fixture button in the translator");
  await execute(`(() => {
    const label = document.querySelector(${JSON.stringify(labelSelector)});
    label.dataset.vnrevivalLanguage = "ru";
    label.firstChild.nodeValue = "Далее";
  })()`);
  const labelText = () => execute('document.querySelector("#translated-text [data-kind=control]")?.textContent');
  await waitFor(labelText, text => text === "Далее", 15000, "the translated fixture button");
  await waitFor(() => execute(snapshot), fields => fields?.some(field => field.id === button.id && field.hidden));

  const target = await execute(`(() => {
    const rect = document.querySelector("ruffle-player").getBoundingClientRect();
    const scale = Math.min(rect.width / 640, rect.height / 480);
    return { x: Math.round((rect.width - 640 * scale) / 2 + 50 * scale),
      y: Math.round((rect.height - 480 * scale) / 2 + 120 * scale) };
  })()`);
  contents.debugger.attach();
  try {
    const move = position => contents.debugger.sendCommand(
      "Input.dispatchMouseEvent", { type: "mouseMoved", ...position });
    const tooltipInMirror = () => execute(`!!document.querySelector('[data-flash-kind="tooltip"]')`);
    const translatedButton = labelText;
    await move(target);
    await waitFor(tooltipInMirror, value => value === true, 4000, "the hover tooltip to appear");
    await waitFor(() => execute('document.getElementById("translated-scene").style.clipPath'),
      value => value.startsWith("path"), 4000, "the tooltip background mask");
    assert.equal(await translatedButton(), "Далее", "Showing a tooltip must keep the translated button");
    await move({ x: target.x + 350, y: target.y });
    await waitFor(tooltipInMirror, value => value === false, 4000, "the hover tooltip to disappear");
    assert.equal(await execute('document.getElementById("translated-scene").style.clipPath'), "");
    assert.equal(await translatedButton(), "Далее", "Hiding a tooltip must keep the translated button");
    await move(target);
    await contents.debugger.sendCommand("Input.dispatchMouseEvent",
      { type: "mousePressed", button: "left", clickCount: 1, ...target });
    await contents.debugger.sendCommand("Input.dispatchMouseEvent",
      { type: "mouseReleased", button: "left", clickCount: 1, ...target });
  } finally {
    contents.debugger.detach();
  }
  await waitFor(() => execute(snapshot), fields => fields?.some(field => field.text === "Second scene"));

  const stale = { id: story.id, expected: story.text, expected_html: story.html,
    replacement: "Old", replacement_html: "<b>Old</b>", device_font: true };
  const applied = await execute(`${player}.callExternalInterface("vnrevivalTextWrite", ${JSON.stringify(stale)})`);
  assert.equal(applied, false);
  console.log("Synthetic AVM2 scene, translation bridge, button action, and stale write passed");
}

async function runOnline(contents) {
  const execute = source => contents.executeJavaScript(source);
  const probe = `(() => {
    const player = document.querySelector("ruffle-player")?.ruffle();
    return { status: document.getElementById("status")?.textContent,
      ready: player?.readyState, suspended: player?.suspended, dimensions: [player?.metadata?.width, player?.metadata?.height],
      fields: player?.callExternalInterface("vnrevivalTextSnapshot") };
  })()`;
  await waitFor(() => execute(probe), state => state?.ready === 2, 95000);
  let result;
  try {
    result = await waitFor(() => execute(probe), state => state?.fields?.some(field => field.kind === "story")
      && state.fields.some(field => field.kind === "control"), 12000);
  } catch {
    result = await execute(probe);
  }
  const initial = result.fields ?? [];
  console.log("Fenoxo player:", JSON.stringify({ ready: result.ready, dimensions: result.dimensions,
    status: result.status, suspended: result.suspended, bridgeFields: initial.length }));
  const story = initial.find(field => field.kind === "story");
  const button = initial.find(field => field.kind === "control");
  assert.ok(story, "The Fenoxo SWF must expose its main text field.");
  assert.ok(button, "The Fenoxo SWF must expose a clickable control label.");
  assert.equal(await execute('window.__vnRevivalTranslator.gameId'), "coc1");
  const counts = {};
  for (const field of initial) counts[field.kind] = (counts[field.kind] ?? 0) + 1;
  console.log("Fenoxo SWF boot capture:", JSON.stringify(counts));
  const probeText = "Проверка";
  await execute(`(() => {
    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
      const url = new URL(input, location.href);
      if (url.host !== "translate.googleapis.com") return originalFetch(input, init);
      const source = url.searchParams.get("q");
      const translation = source === ${JSON.stringify(button.text.replace(/\s+/g, " ").trim())}
        ? ${JSON.stringify(probeText)} : source?.startsWith("Corruption of Champions")
          ? ${JSON.stringify("Строка тестового перевода 123 ".repeat(90))} : source;
      return Promise.resolve(new Response(JSON.stringify([[[translation]]])));
    };
    const language = document.getElementById("vnrevival-translator-coc1").shadowRoot.querySelector(".language");
    language.value = "ru";
    language.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await waitFor(() => execute('document.querySelector("#translated-text [data-kind=control]")?.textContent'),
    text => text === probeText, 15000, "Russian display text");
  assert.ok((await execute(snapshot)).some(field => field.id === button.id && field.hidden && field.text === button.text));
  await verifyTooltipOcclusion(contents);
  await execute(`(() => {
    const language = document.getElementById("vnrevival-translator-coc1").shadowRoot.querySelector(".language");
    language.value = "en";
    language.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await waitFor(() => execute(snapshot), fields => fields?.some(field =>
    field.id === button.id && field.text === button.text && field.html === button.html
    && field.device_font === button.device_font));
  console.log("Fenoxo menu: translated Russian text displayed and original Flash text and font were restored");
  for (const [language, sample] of [["zh", "开始冒险"], ["vi", "Bắt đầu nhiệm vụ"], ["he", "שלום 123 (Data)"], ["ar", "مرحبا 123 (Data)"]]) {
    await execute(`(() => {
      window.fetch = input => {
        const url = new URL(input, location.href);
        if (url.host !== "translate.googleapis.com") throw new Error("Unexpected network request");
        const source = url.searchParams.get("q");
        const translated = source === ${JSON.stringify(button.text.replace(/\s+/g, " ").trim())}
          ? ${JSON.stringify(sample)} : source?.startsWith("Corruption of Champions")
            ? ${JSON.stringify(Array(24).fill(sample).join("\n"))} : source;
        return Promise.resolve(new Response(JSON.stringify([[[translated]]])));
      };
      const language = document.getElementById("vnrevival-translator-coc1").shadowRoot.querySelector(".language");
      language.value = ${JSON.stringify(language)};
      language.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    const visual = await waitFor(() => execute(`(() => {
      const item = [...document.querySelectorAll("#translated-text .translated-field")].find(
        node => node.textContent === ${JSON.stringify(sample)});
      if (!item) return null;
      const bounds = item.getBoundingClientRect();
      const range = document.createRange();
      range.setStart(item.firstChild, 0);
      range.setEnd(item.firstChild, 1);
      const first = range.getBoundingClientRect().left;
      range.setStart(item.firstChild, 1);
      range.setEnd(item.firstChild, 2);
      return { direction: getComputedStyle(item).direction, first,
        second: range.getBoundingClientRect().left,
        x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
    })()`), Boolean, 15000, `${language} display text`);
    const rtl = language === "he" || language === "ar";
    assert.equal(visual.direction, rtl ? "rtl" : "ltr");
    assert.ok(rtl ? visual.first > visual.second : visual.first < visual.second,
      "The first two letters must advance in the selected writing direction.");
    assert.ok(visual.width > 0 && visual.height > 0);
    const flash = (await execute(snapshot)).find(field => field.id === button.id);
    assert.equal(flash.text, button.text);
    assert.equal(flash.hidden, true);
    const storyOverlay = 'document.querySelector(\'#translated-text [data-kind="story"]\')';
    const storyBounds = await waitFor(() => execute(`(() => {
      const node = ${storyOverlay};
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { overflows: node.scrollHeight > node.clientHeight,
        x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
    })()`), value => value?.overflows, 15000, `${language} wrapping and scrolling`);
    contents.debugger.attach();
    try {
      await contents.debugger.sendCommand("Input.dispatchMouseEvent", {
        type: "mouseWheel", x: storyBounds.x, y: storyBounds.y, deltaX: 0, deltaY: 240
      });
      await waitFor(() => execute(`${storyOverlay}?.scrollTop`), value => value > 0,
        4000, `${language} story scrolling`);
    } finally {
      contents.debugger.detach();
    }
    if (process.env.COC1_RTL_EVIDENCE) {
      const file = require("node:path").join(process.env.COC1_RTL_EVIDENCE, `fenoxo-fixed-${language}.png`);
      const screenshot = await contents.capturePage();
      require("node:fs").writeFileSync(file, screenshot.toPNG());
      console.log("RTL bounds:", language, visual);
    }
  }
  await execute(`(() => {
    const language = document.getElementById("vnrevival-translator-coc1").shadowRoot.querySelector(".language");
    language.value = "en";
    language.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await waitFor(() => execute(snapshot), fields => fields?.some(field =>
    field.id === button.id && field.text === button.text && !field.hidden));
  assert.equal(await execute('document.querySelectorAll("#translated-text .translated-field").length'), 0);
  console.log("Fenoxo menu: Chinese, Vietnamese, Hebrew, Arabic, and English restoration passed");
}

async function verifyTooltipOcclusion(contents) {
  const execute = source => contents.executeJavaScript(source);
  await waitFor(() => execute('!!document.querySelector("#translated-scene [data-kind=story]")'),
    Boolean, 15000, "Russian story text for tooltip occlusion");
  const viewport = await execute("({width:innerWidth,height:innerHeight})");
  const scale = Math.min(viewport.width / 1000, viewport.height / 800);
  const button = {
    x: Math.round((viewport.width - 1000 * scale) / 2 + 914 * scale),
    y: Math.round((viewport.height - 800 * scale) / 2 + 687 * scale)
  };
  const clip = 'document.getElementById("translated-scene").style.clipPath';
  contents.debugger.attach();
  try {
    await contents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", ...button });
    const fields = await waitFor(() => execute(snapshot),
      values => values?.some(field => field.kind === "tooltip" && field.occlusion), 4000,
      "the real Instructions tooltip and its Flash background");
    const [left, top, width, height] = fields.find(field => field.kind === "tooltip").occlusion;
    const x = Math.ceil(left * viewport.width) + 8;
    const y = Math.ceil(top * viewport.height) + 8;
    const region = {
      x, y,
      width: Math.floor(Math.min(left + width, 1) * viewport.width) - x - 8,
      height: Math.floor(Math.min(top + height, 1) * viewport.height) - y - 8
    };
    const mask = await waitFor(() => execute(clip), value => value.startsWith("path"),
      4000, "the native tooltip occlusion mask");
    const pixels = async () => {
      let previous;
      return waitFor(async () => {
        await execute("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
        const capture = await contents.capturePage();
        const scaleFactor = Math.max(...capture.getScaleFactors());
        const image = nativeImage.createFromBuffer(capture.toPNG({ scaleFactor }));
        const size = image.getSize();
        const scaleX = size.width / viewport.width;
        const scaleY = size.height / viewport.height;
        const current = image.crop({
          x: Math.round(region.x * scaleX),
          y: Math.round(region.y * scaleY),
          width: Math.round(region.width * scaleX),
          height: Math.round(region.height * scaleY)
        }).toBitmap();
        const stable = previous?.equals(current);
        previous = current;
        return stable ? current : null;
      }, Boolean, 4000, "a stable tooltip frame");
    };
    const clipped = await pixels();
    const textColor = color => execute(`document.querySelectorAll("#translated-scene .translated-field")
      .forEach(field => { field.style.color = ${JSON.stringify(color)}; })`);
    // Preserve compositing and layout when making the translated glyphs invisible.
    await textColor("transparent");
    try {
      assert.ok(clipped.equals(await pixels()), "The popup interior must match the view with transparent translated glyphs.");
    } finally {
      await textColor("");
    }
    await execute(`${clip} = "none"`);
    try {
      const unclipped = await pixels();
      assert.ok(!clipped.equals(unclipped), "The story must overlap the popup in the unmasked control.");
    } finally {
      await execute(`${clip} = ${JSON.stringify(mask)}`);
    }
    await contents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 180, y: 200 });
    await waitFor(() => execute(clip), value => value === "", 4000, "the popup mask to clear");
  } finally {
    contents.debugger.detach();
  }
  console.log("Fenoxo Instructions tooltip: background masks the story and hover exit clears the mask");
}

async function retryDownload(contents) {
  const execute = source => contents.executeJavaScript(source);
  await waitFor(() => execute(`(() => ({
    error: document.getElementById("status-message")?.textContent,
    retry: document.getElementById("retry-load")?.hidden === false
  }))()`), state => state?.retry && state.error.includes("interrupted"), 15000, "the download error and retry button");
  const reloaded = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Retry did not reload the player.")), 5000);
    contents.once("did-finish-load", () => {
      clearTimeout(timeout);
      resolve();
    });
  });
  await execute('document.getElementById("retry-load").click()');
  await reloaded;
}

async function runUpdate(contents, readWorking, downloads, archived) {
  await waitFor(readWorking, working => archived.equals(working ?? Buffer.alloc(0)), 95000,
    "the original Fenoxo SWF to be promoted only after its menu rendered");
  await contents.loadURL("coc1://player/");
  const read = () => contents.executeJavaScript(`(() => {
    const status = document.getElementById("status");
    return { ready: status?.hidden, message: document.getElementById("status-message")?.textContent };
  })()`);
  try {
    await waitFor(read, state => downloads() === 2 && state.ready === true,
      75000, "the original menu after rollback");
  } catch (error) {
    throw new Error(`${error.message} Downloads: ${downloads()}. Player: ${JSON.stringify(await read())}`);
  }
  await runOnline(contents);
  assert.equal(downloads(), 2, "one bad update must be followed by a cached load");
  assert.deepEqual(await readWorking(), archived, "a rejected update must preserve the accepted original");
  console.log("Failed SWF update rolled back automatically to the original Fenoxo build");
}

module.exports = { run, runOnline, runUpdate, retryDownload };
