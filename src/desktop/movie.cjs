const { createHash, randomUUID } = require("node:crypto");
const { mkdir, open, rename, unlink, writeFile } = require("node:fs/promises");
const path = require("node:path");

const publisherURL = "https://www.fenoxo.com/play/latest_coc.php";
const maxBytes = 64 * 1024 * 1024;
const legacyHash = "7f020888c4f566bb1ad7db7a6ee183ab7fc379261e430bc48a7f096b62b17879";

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function isSWF(bytes) {
  if (bytes.length < 9 || bytes.length > maxBytes) return false;
  const signature = bytes.toString("ascii", 0, 3);
  const size = bytes.readUInt32LE(4);
  if (size < 9 || size > maxBytes) return false;
  return signature === "FWS" ? size === bytes.length : signature === "CWS" || signature === "ZWS";
}

async function readBounded(file, overhead = 0) {
  let handle;
  try {
    handle = await open(file, "r");
    if ((await handle.stat()).size > maxBytes + overhead) return null;
    return await handle.readFile();
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  } finally {
    await handle?.close();
  }
}

class MovieCache {
  constructor(dataDirectory, download = fetchGame) {
    this.directory = path.join(dataDirectory, "game-cache");
    this.working = path.join(this.directory, "working.swf-record");
    this.download = download;
    this.pending = null;
    this.sequence = 0;
  }

  async readWorking() {
    const record = await readBounded(this.working, 64);
    if (record) {
      const bytes = record.subarray(64);
      if (isSWF(bytes) && digest(bytes) === record.toString("ascii", 0, 64)) return bytes;
    }
    // Keep the verified cache created by 0.1.7 usable on the first updated launch.
    const legacy = await readBounded(path.join(this.directory, `${legacyHash}.swf`));
    return legacy && isSWF(legacy) && digest(legacy) === legacyHash ? legacy : null;
  }

  async open({ fallback = false } = {}) {
    const request = ++this.sequence;
    this.pending = null;
    const working = await this.readWorking();
    if (fallback) {
      if (!working) throw new Error("No working copy of the game is available.");
      return { bytes: working };
    }
    let bytes;
    try {
      bytes = await this.download(working ? 15000 : 90000);
      if (!isSWF(bytes)) throw new Error("Fenoxo did not return a complete, supported Flash file.");
    } catch (error) {
      if (working) return { bytes: working };
      throw error;
    }
    const hash = digest(bytes);
    if (working && digest(working) === hash) return { bytes: working };
    const token = randomUUID();
    const canRollBack = Boolean(working);
    if (this.sequence === request) this.pending = { token, hash, bytes, request, canRollBack };
    return { bytes, token, canRollBack };
  }

  async confirm(token) {
    const candidate = this.pending;
    if (!candidate || candidate.token !== token) return false;
    this.pending = null;
    await mkdir(this.directory, { recursive: true });
    const temporary = path.join(this.directory, `${token}.tmp`);
    try {
      await writeFile(temporary, Buffer.concat([Buffer.from(candidate.hash), candidate.bytes]), { flag: "wx" });
      if (this.sequence !== candidate.request) return false;
      await rename(temporary, this.working);
      return true;
    } finally {
      await unlink(temporary).catch(error => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
}

async function fetchGame(timeout = 90000, fetchMovie = fetch, url = publisherURL) {
  const signal = AbortSignal.timeout(timeout);
  let response;
  try {
    // Request the raw SWF without a compressed transport wrapper.
    response = await fetchMovie(url, {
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
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read().catch(cause => { throw downloadError(signal, cause); });
      if (done) break;
      length += value.length;
      if (length > maxBytes) throw new Error("The Flash file exceeds the download limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = Buffer.concat(chunks, length);
  if (!isSWF(bytes)) throw new Error("Fenoxo did not return a complete, supported Flash file.");
  return bytes;
}

function downloadError(signal, cause) {
  if (signal.aborted) return new Error("Fenoxo took too long to send the game file.", { cause });
  return new Error("The connection to Fenoxo was interrupted while downloading the game.", { cause });
}

module.exports = { fetchGame, MovieCache };
