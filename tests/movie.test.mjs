import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import movie from "../src/desktop/movie.cjs";

test("downloads only the recognized SWF bytes", async () => {
  const bytes = Buffer.from("synthetic");
  const expected = { url: "https://example.invalid/movie.swf", size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex") };
  assert.deepEqual(await movie.fetchGame((url, options) => {
    assert.equal(url, expected.url);
    assert.equal(options.headers["Accept-Encoding"], "identity");
    assert.equal(options.redirect, "error");
    return Promise.resolve(new Response(bytes));
  }, expected), bytes);
  await assert.rejects(movie.fetchGame(() => new Response("different"), expected), /version changed/);
  await assert.rejects(movie.fetchGame(() => new Response("too large by far"), expected), /version changed/);
});

test("keeps verified downloads usable when Fenoxo is unreachable and replaces corrupt copies", async () => {
  const { mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const temporary = await mkdtemp(join(tmpdir(), "coc1-movie-test-"));
  const cache = join(temporary, "game-cache", "game.swf");
  const bytes = Buffer.from("synthetic");
  const expected = { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  const networkDown = async () => { throw new Error("Network unavailable"); };
  try {
    await assert.rejects(movie.loadGame(cache, networkDown, expected), /Network unavailable/);
    await assert.rejects(readFile(cache), { code: "ENOENT" });
    assert.deepEqual(await movie.loadGame(cache, async () => bytes, expected), bytes);
    assert.deepEqual(await movie.loadGame(cache, networkDown, expected), bytes);
    await writeFile(cache, "corrupted");
    await assert.rejects(movie.loadGame(cache, networkDown, expected), /Network unavailable/);
    assert.deepEqual(await movie.loadGame(cache, async () => bytes, expected), bytes);
    assert.deepEqual(await readFile(cache), bytes);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
