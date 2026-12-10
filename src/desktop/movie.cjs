const { createHash, randomUUID } = require("node:crypto");
const { mkdir, open, rename, unlink, writeFile } = require("node:fs/promises");
const path = require("node:path");

const game = Object.freeze({
  url: "https://www.fenoxo.com/play/latest_coc.php",
  size: 8453940,
  sha256: "7f020888c4f566bb1ad7db7a6ee183ab7fc379261e430bc48a7f096b62b17879"
});

function gameCachePath(dataDirectory) {
  return path.join(dataDirectory, "game-cache", `${game.sha256}.swf`);
}

function isVerified(bytes, expected) {
  return bytes.length === expected.size && createHash("sha256").update(bytes).digest("hex") === expected.sha256;
}

async function readCachedGame(file, expected) {
  let handle;
  try {
    handle = await open(file, "r");
    if ((await handle.stat()).size !== expected.size) return null;
    const bytes = await handle.readFile();
    return isVerified(bytes, expected) ? bytes : null;
  } catch {
    return null;
  } finally {
    await handle?.close();
  }
}

async function saveCachedGame(file, bytes, expected = game) {
  if (!isVerified(bytes, expected)) throw new Error("The game file did not match the verified Fenoxo version.");
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: "wx" });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

async function loadGame(file, download = fetchGame, expected = game) {
  const cached = await readCachedGame(file, expected);
  if (cached) return cached;
  const bytes = await download();
  try {
    await saveCachedGame(file, bytes, expected);
  } catch (error) {
    if (!isVerified(bytes, expected)) throw error;
    console.warn("The verified game could not be saved for the next launch:", error.code || error.name);
  }
  return bytes;
}

async function fetchGame(fetchMovie = fetch, expected = game) {
  const signal = AbortSignal.timeout(90000);
  let response;
  try {
    // Fenoxo can terminate the encoded response before the complete SWF arrives.
    response = await fetchMovie(expected.url, {
      headers: { "Accept-Encoding": "identity" },
      redirect: "error",
      signal
    });
  } catch (cause) {
    throw downloadError(signal, cause);
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Fenoxo could not serve the game (HTTP ${response.status}).`);
  }
  const reader = response.body.getReader();
  const chunks = [];
  const hash = createHash("sha256");
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read().catch(cause => { throw downloadError(signal, cause); });
      if (done) break;
      length += value.length;
      if (length > expected.size) throw new Error("The online game version changed.");
      chunks.push(value);
      hash.update(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (length !== expected.size || hash.digest("hex") !== expected.sha256) {
    throw new Error("The online game version changed.");
  }
  return Buffer.concat(chunks, length);
}

function downloadError(signal, cause) {
  return new Error(signal.aborted
    ? "Fenoxo took too long to send the game file."
    : "The connection to Fenoxo was interrupted while downloading the game.", { cause });
}

module.exports = { fetchGame, gameCachePath, loadGame, saveCachedGame };
