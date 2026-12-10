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
    assert.equal(options.redirect, "error");
    return Promise.resolve(new Response(bytes));
  }, expected), bytes);
  await assert.rejects(movie.fetchGame(() => new Response("different"), expected), /version changed/);
  await assert.rejects(movie.fetchGame(() => new Response("too large by far"), expected), /version changed/);
});
